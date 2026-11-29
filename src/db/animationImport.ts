import { MUSCLE_GROUPS } from "./constants";
import { db, normalizeExerciseName, type WorkoutDB } from "./index";
import type {
	AnimationEntry,
	AnimationImportPlan,
	AnimationImportResult,
	AnimationInfo,
	Exercise,
	MuscleGroup,
} from "./types";

/**
 * Importing a checked animation file (ADR-0021). It saves each matched
 * exercise's animation, replacing the old one, and fills the info fields the
 * exercise leaves empty. It never overwrites a set field and never creates or
 * deletes an exercise. Two steps like the program import: a plan the preview
 * shows, then one transaction that plans again and writes.
 */

/** The muscles of `chosen` in vocabulary order, without those in `exclude`. */
function orderMuscles(
	chosen: readonly MuscleGroup[] | undefined,
	exclude: readonly MuscleGroup[] = [],
): MuscleGroup[] {
	return MUSCLE_GROUPS.filter(
		(muscle) => chosen?.includes(muscle) && !exclude.includes(muscle),
	);
}

/**
 * The info fields `info` fills on `exercise`: those empty there and given
 * and non-empty in the file. Muscles are two fields, and a muscle that ends
 * up in both is dropped from the secondary list.
 */
function buildFill(exercise: Exercise, info: AnimationInfo | undefined) {
	const changes: Partial<Exercise> = {};
	const filled: (keyof AnimationInfo)[] = [];
	if (!info) return { changes, filled };

	const primary =
		exercise.primaryMuscles === undefined
			? orderMuscles(info.primaryMuscles, exercise.secondaryMuscles)
			: [];
	if (primary.length > 0) {
		changes.primaryMuscles = primary;
		filled.push("primaryMuscles");
	}
	if (exercise.secondaryMuscles === undefined) {
		const secondary = orderMuscles(
			info.secondaryMuscles,
			changes.primaryMuscles ?? exercise.primaryMuscles,
		);
		if (secondary.length > 0) {
			changes.secondaryMuscles = secondary;
			filled.push("secondaryMuscles");
		}
	}
	if (exercise.movementPattern === undefined && info.movementPattern) {
		changes.movementPattern = info.movementPattern;
		filled.push("movementPattern");
	}
	if (exercise.category === undefined && info.category) {
		changes.category = info.category;
		filled.push("category");
	}
	if (exercise.equipment === undefined && info.equipment) {
		changes.equipment = info.equipment;
		filled.push("equipment");
	}
	if (exercise.instructions === undefined && info.instructions) {
		changes.instructions = info.instructions;
		filled.push("instructions");
	}
	if (exercise.instructionsUrl === undefined && info.instructionsUrl) {
		changes.instructionsUrl = info.instructionsUrl;
		filled.push("instructionsUrl");
	}
	return { changes, filled };
}

type Matched = {
	entry: AnimationEntry;
	exercise: Exercise;
	changes: Partial<Exercise>;
};

/** Reads what the file does to the stored records; writes nothing. */
async function readPlan(
	entries: readonly AnimationEntry[],
	database: WorkoutDB,
): Promise<{ plan: AnimationImportPlan; matched: Matched[] }> {
	const exercises = new Map(
		(await database.exercises.toArray()).map((e) => [e.nameKey, e]),
	);
	const stored = new Set(
		await database.exerciseAnimations.toCollection().primaryKeys(),
	);
	const plan: AnimationImportPlan = { matched: [], unmatched: [] };
	const matched: Matched[] = [];
	for (const entry of entries) {
		const exercise = exercises.get(normalizeExerciseName(entry.exercise));
		if (!exercise) {
			plan.unmatched.push(entry.exercise);
			continue;
		}
		const { changes, filled } = buildFill(exercise, entry.info);
		matched.push({ entry, exercise, changes });
		plan.matched.push({
			exerciseId: exercise.id,
			exerciseName: exercise.name,
			archived: exercise.archivedAt !== undefined,
			replacesAnimation: stored.has(exercise.id),
			filledFields: filled,
		});
	}
	return { plan, matched };
}

/** What importing `entries` would do now; writes nothing. */
export async function planAnimationImport(
	entries: readonly AnimationEntry[],
	database: WorkoutDB = db,
): Promise<AnimationImportPlan> {
	return database.transaction(
		"r",
		[database.exercises, database.exerciseAnimations],
		async () => (await readPlan(entries, database)).plan,
	);
}

/**
 * Saves the animations and fills the empty info fields, in one transaction:
 * all of it or, if anything fails, none. Plans again inside the transaction,
 * so a preview that went stale cannot overwrite what changed since.
 */
export async function importAnimations(
	entries: readonly AnimationEntry[],
	database: WorkoutDB = db,
): Promise<AnimationImportResult> {
	return database.transaction(
		"rw",
		[database.exercises, database.exerciseAnimations],
		async () => {
			const { plan, matched } = await readPlan(entries, database);
			let exercisesUpdated = 0;
			for (const { entry, exercise, changes } of matched) {
				await database.exerciseAnimations.put({
					...entry.animation,
					exerciseId: exercise.id,
				});
				if (Object.keys(changes).length > 0) {
					await database.exercises.update(exercise.id, changes);
					exercisesUpdated++;
				}
			}
			return {
				animationsSaved: matched.length,
				exercisesUpdated,
				unmatched: plan.unmatched,
			};
		},
	);
}
