import { useLiveQuery } from "dexie-react-hooks";
import { findExerciseAnimation } from "../db";
import type { ExerciseAnimation } from "../db/types";

/** The exercise's pictogram animation, live. Undefined while loading or when it has none. */
export function useExerciseAnimation(
	exerciseId: string,
): ExerciseAnimation | undefined {
	return useLiveQuery(() => findExerciseAnimation(exerciseId), [exerciseId]);
}
