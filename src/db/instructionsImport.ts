import { db, normalizeExerciseName, type WorkoutDB } from "./index";
import type {
	Exercise,
	ExerciseInstructions,
	InstructionsEntry,
	InstructionsImportPlan,
	InstructionsImportResult,
} from "./types";

/**
 * Importing a checked instructions file (ADR-0024). It fills the text and
 * link an exercise leaves empty. It never overwrites a set field and never
 * creates or deletes an exercise. Two steps like the animation import: a plan
 * the preview shows, then one transaction that plans again and writes.
 */

const FIELDS = ["instructions", "instructionsUrl"] as const;

type Matched = { id: string; changes: Partial<Exercise> };

/** The fields `info` fills on `exercise`: those empty there and given. */
function buildFill(exercise: Exercise, info: ExerciseInstructions) {
	const changes: ExerciseInstructions = {};
	const filled: (keyof ExerciseInstructions)[] = [];
	for (const field of FIELDS) {
		const value = info[field];
		if (exercise[field] === undefined && value !== undefined) {
			changes[field] = value;
			filled.push(field);
		}
	}
	return { changes, filled };
}

/** Reads what the file does to the stored records; writes nothing. */
async function readPlan(
	entries: readonly InstructionsEntry[],
	database: WorkoutDB,
): Promise<{ plan: InstructionsImportPlan; matched: Matched[] }> {
	const exercises = new Map(
		(await database.exercises.toArray()).map((e) => [e.nameKey, e]),
	);
	const plan: InstructionsImportPlan = { matched: [], unmatched: [] };
	const matched: Matched[] = [];
	for (const entry of entries) {
		const exercise = exercises.get(normalizeExerciseName(entry.exercise));
		if (!exercise) {
			plan.unmatched.push(entry.exercise);
			continue;
		}
		const { changes, filled } = buildFill(exercise, entry.info);
		if (filled.length > 0) matched.push({ id: exercise.id, changes });
		plan.matched.push({
			exerciseId: exercise.id,
			exerciseName: exercise.name,
			archived: exercise.archivedAt !== undefined,
			filledFields: filled,
		});
	}
	return { plan, matched };
}

/** What importing `entries` would do now; writes nothing. */
export async function planInstructionsImport(
	entries: readonly InstructionsEntry[],
	database: WorkoutDB = db,
): Promise<InstructionsImportPlan> {
	return database.transaction(
		"r",
		database.exercises,
		async () => (await readPlan(entries, database)).plan,
	);
}

/**
 * Fills the empty fields in one transaction: all of it or, if anything
 * fails, none. Plans again inside the transaction, so a preview that went
 * stale cannot overwrite what changed since.
 */
export async function importInstructions(
	entries: readonly InstructionsEntry[],
	database: WorkoutDB = db,
): Promise<InstructionsImportResult> {
	return database.transaction("rw", database.exercises, async () => {
		const { plan, matched } = await readPlan(entries, database);
		for (const { id, changes } of matched) {
			await database.exercises.update(id, changes);
		}
		return { exercisesUpdated: matched.length, unmatched: plan.unmatched };
	});
}
