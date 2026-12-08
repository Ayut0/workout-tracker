import { describe, expect, it } from "vitest";
import { describeStarterPlan } from "./StarterImport";

describe("describeStarterPlan", () => {
	it("says how many are added and how many the library has", () => {
		const lines = describeStarterPlan({
			toAdd: [
				{ name: "Inverted Row", measure: "reps" },
				{ name: "Suitcase March", measure: "seconds" },
			],
			alreadyInLibrary: ["Squat (Barbell)"],
		});

		expect(lines).toEqual({
			summary: "Adds 2 exercises; 1 already in your library.",
			toAdd: ["Inverted Row", "Suitcase March"],
		});
	});

	it("uses the singular for one exercise", () => {
		const lines = describeStarterPlan({
			toAdd: [{ name: "Inverted Row", measure: "reps" }],
			alreadyInLibrary: [],
		});

		expect(lines.summary).toBe("Adds 1 exercise; 0 already in your library.");
	});

	it("adds nothing when the library has them all", () => {
		const lines = describeStarterPlan({
			toAdd: [],
			alreadyInLibrary: ["Inverted Row", "Suitcase March"],
		});

		expect(lines).toEqual({
			summary: "Adds 0 exercises; 2 already in your library.",
			toAdd: [],
		});
	});
});
