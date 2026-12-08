import { describe, expect, it } from "vitest";
import { ANIMATION_JOINTS } from "../db/constants";
import type { ExerciseAnimation } from "../db/types";
import { findExercisePicture } from "./exercisePicture";

const animation: ExerciseAnimation = {
	exerciseId: "x",
	durationMs: 2000,
	box: [0.8, 1],
	ground: 0.9,
	joints: [...ANIMATION_JOINTS],
	farSide: "r",
	frames: [],
	props: [],
};
const NAME_WITH_PHOTOS = "Bench Press (Barbell)";

describe("findExercisePicture", () => {
	it("shows the stored animation even when there are photos", () => {
		expect(findExercisePicture(NAME_WITH_PHOTOS, animation)).toEqual({
			kind: "animation",
			animation,
		});
	});

	it("shows the photos when there is no animation", () => {
		expect(findExercisePicture(NAME_WITH_PHOTOS, null)).toEqual({
			kind: "photos",
			paths: [
				"/exercise-photos/Barbell_Bench_Press_-_Medium_Grip/0.jpg",
				"/exercise-photos/Barbell_Bench_Press_-_Medium_Grip/1.jpg",
			],
		});
	});

	it("shows nothing when there is neither", () => {
		expect(findExercisePicture("Wall Slide", null)).toBeUndefined();
	});

	it("shows nothing while the animation is still loading", () => {
		expect(findExercisePicture(NAME_WITH_PHOTOS, undefined)).toBeUndefined();
	});
});
