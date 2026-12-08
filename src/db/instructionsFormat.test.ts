import { describe, expect, it } from "vitest";
import { parseInstructionsFile } from "./instructionsFormat";

function buildFile(exercises: unknown, fields: object = {}): string {
	return JSON.stringify({
		format: "workout-tracker-instructions",
		formatVersion: 1,
		exercises,
		...fields,
	});
}

function readErrors(text: string): string[] {
	const parsed = parseInstructionsFile(text);
	if (parsed.ok) throw new Error("expected the file to be rejected");
	return parsed.errors;
}

describe("parseInstructionsFile", () => {
	it("reads each exercise's name, text and link, tidied", () => {
		const parsed = parseInstructionsFile(
			buildFile([
				{ exercise: "  Dead   Hang ", instructions: "  Hang.\nBreathe.  " },
				{
					exercise: "Side Plank",
					instructions: "Hold.",
					instructionsUrl: " https://example.com/plank ",
				},
			]),
		);

		expect(parsed).toEqual({
			ok: true,
			entries: [
				{ exercise: "Dead Hang", info: { instructions: "Hang.\nBreathe." } },
				{
					exercise: "Side Plank",
					info: {
						instructions: "Hold.",
						instructionsUrl: "https://example.com/plank",
					},
				},
			],
		});
	});

	it("rejects text that is not JSON", () => {
		expect(readErrors("{")[0]).toMatch(/not valid JSON/);
	});

	it("rejects another format and a newer version", () => {
		expect(readErrors(buildFile([], { format: "other" }))[0]).toMatch(
			/^format:/,
		);
		expect(readErrors(buildFile([], { formatVersion: 2 }))[0]).toMatch(
			/^formatVersion:/,
		);
	});

	it("rejects an empty list and unknown fields", () => {
		expect(readErrors(buildFile([]))).toEqual([
			"exercises: must not be empty.",
		]);
		const errors = readErrors(
			buildFile([{ exercise: "A", instructions: "B", extra: 1 }], { note: 1 }),
		);
		expect(errors.map((error) => error.split(":")[0])).toEqual([
			"note",
			"exercises[0].extra",
		]);
	});

	it("reports every bad entry with its path", () => {
		const errors = readErrors(
			buildFile([
				{ exercise: " ", instructions: "Fine." },
				{ exercise: "B", instructions: "   " },
				{ exercise: "C", instructions: "x".repeat(2001) },
				{
					exercise: "D",
					instructions: "Fine.",
					instructionsUrl: "javascript:1",
				},
				{ exercise: "E" },
				"F",
			]),
		);

		expect(errors.map((error) => error.split(":")[0])).toEqual([
			"exercises[0].exercise",
			"exercises[1].instructions",
			"exercises[2].instructions",
			"exercises[3].instructionsUrl",
			"exercises[4].instructions",
			"exercises[5]",
		]);
	});

	it("rejects two names that match ignoring case and spacing", () => {
		const errors = readErrors(
			buildFile([
				{ exercise: "Dead Hang", instructions: "One." },
				{ exercise: "dead  hang", instructions: "Two." },
			]),
		);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toMatch(/^exercises\[1\]\.exercise:/);
	});
});
