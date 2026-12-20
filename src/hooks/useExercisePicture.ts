import {
	type ExercisePicture,
	findExercisePicture,
} from "../lib/exercisePicture";
import { useExerciseAnimation } from "./useExerciseAnimation";

/** The exercise's animation, else its bundled photos, live. Undefined while loading or when it has neither. */
export function useExercisePicture(
	exerciseId: string,
	exerciseName: string,
): ExercisePicture | undefined {
	return findExercisePicture(exerciseName, useExerciseAnimation(exerciseId));
}
