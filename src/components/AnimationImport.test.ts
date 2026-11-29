import { describe, expect, it } from "vitest";
import { describeAnimationPlan } from "./AnimationImport";

describe("describeAnimationPlan", () => {
	it("words the matched count and the replaced ones", () => {
		const lines = describeAnimationPlan({
			matched: [
				{
					exerciseId: "a",
					exerciseName: "Squat",
					archived: false,
					replacesAnimation: true,
					filledFields: ["primaryMuscles", "secondaryMuscles", "instructions"],
				},
				{
					exerciseId: "b",
					exerciseName: "Row",
					archived: true,
					replacesAnimation: false,
					filledFields: [],
				},
			],
			unmatched: ["Zercher Squat"],
		});
		expect(lines.summary).toBe(
			"2 exercises matched (1 already has an animation, which is replaced)",
		);
		expect(lines.matched).toEqual([
			{ key: "a", text: "Squat — adds: muscles, instructions" },
			{ key: "b", text: "Row (archived)" },
		]);
		expect(lines.unmatched).toBe(
			"Not in your library (skipped): Zercher Squat",
		);
	});

	it("leaves out the replaced part when none is replaced", () => {
		const lines = describeAnimationPlan({
			matched: [
				{
					exerciseId: "a",
					exerciseName: "Squat",
					archived: false,
					replacesAnimation: false,
					filledFields: [],
				},
			],
			unmatched: [],
		});
		expect(lines.summary).toBe("1 exercise matched");
		expect(lines.unmatched).toBeUndefined();
	});
});
