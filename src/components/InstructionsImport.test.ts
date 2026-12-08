import { describe, expect, it } from "vitest";
import { describeInstructionsPlan } from "./InstructionsImport";

function buildMatch(
	exerciseId: string,
	exerciseName: string,
	filledFields: "instructions"[],
	archived = false,
) {
	return { exerciseId, exerciseName, archived, filledFields };
}

describe("describeInstructionsPlan", () => {
	it("lists who gains instructions and counts who keeps theirs", () => {
		const lines = describeInstructionsPlan({
			matched: [
				buildMatch("a", "Dead Hang", ["instructions"]),
				buildMatch("b", "Side Plank", ["instructions"], true),
				buildMatch("c", "Squat (Barbell)", []),
			],
			unmatched: ["Pogo Jump", "Broad Jump"],
		});

		expect(lines).toEqual({
			gaining: [
				{ key: "a", text: "Dead Hang" },
				{ key: "b", text: "Side Plank (archived)" },
			],
			summary: "2 exercises gain instructions. 1 already has them and is kept.",
			unmatched: "Not in your library (skipped): Pogo Jump, Broad Jump",
		});
	});

	it("says so when there is nothing to add", () => {
		const lines = describeInstructionsPlan({
			matched: [buildMatch("a", "Squat", []), buildMatch("b", "Row", [])],
			unmatched: [],
		});

		expect(lines.summary).toBe(
			"Nothing to add. 2 already have instructions and are kept.",
		);
		expect(lines.unmatched).toBeUndefined();
	});
});
