import { useLiveQuery } from "dexie-react-hooks";
import { findExerciseAnimation } from "../db";
import type { ExerciseAnimation } from "../db/types";

/** The exercise's pictogram animation, live. Undefined while loading, null when it has none. */
export function useExerciseAnimation(
	exerciseId: string,
): ExerciseAnimation | null | undefined {
	return useLiveQuery(
		async () => (await findExerciseAnimation(exerciseId)) ?? null,
		[exerciseId],
	);
}
