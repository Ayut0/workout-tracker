import type { ExerciseAnimation } from "../db/types";
import { findExercisePhotos } from "./exercisePhotos";

export type ExercisePicture =
	| { kind: "animation"; animation: ExerciseAnimation }
	| { kind: "photos"; paths: readonly string[] };

/**
 * What to draw for an exercise: its stored animation, else the bundled photos
 * (ADR-0025). `animation` is `null` when it has none and `undefined` while that
 * is still unknown, so photos do not flash up before an animation loads.
 */
export function findExercisePicture(
	name: string,
	animation: ExerciseAnimation | null | undefined,
): ExercisePicture | undefined {
	if (animation === undefined) return undefined;
	if (animation !== null) return { kind: "animation", animation };
	const paths = findExercisePhotos(name);
	return paths && { kind: "photos", paths };
}
