import { DEFAULT_SET_MEASURE } from "./constants";
import {
	db,
	normalizeExerciseName,
	tidyExerciseName,
	type WorkoutDB,
} from "./index";
import { isMeasure, isObject, isText } from "./programFormat";
import type {
	Exercise,
	StarterExercise,
	StarterImportPlan,
	StarterImportResult,
} from "./types";

/**
 * The starter exercise list the app ships (ADR-0023). Adding it is additive
 * only: it creates the exercises the library lacks, with their measure, and
 * never renames, changes, restores or deletes one it has. Two steps like the
 * other imports: a plan the preview shows, then one transaction that plans
 * again and writes.
 */

const STARTER_FORMAT = "workout-tracker-starter-exercises";
const STARTER_FORMAT_VERSION = 1;

/**
 * Reads the shipped starter file. It is ours, not the lifter's, and a test
 * checks it, so a bad file is a bug: it throws instead of listing problems.
 */
export function parseStarterExercises(text: string): StarterExercise[] {
	const raw: unknown = JSON.parse(text);
	if (
		!isObject(raw) ||
		raw.format !== STARTER_FORMAT ||
		raw.formatVersion !== STARTER_FORMAT_VERSION ||
		!Array.isArray(raw.exercises)
	) {
		throw new Error(`Not a ${STARTER_FORMAT} file, version 1.`);
	}
	const seen = new Set<string>();
	return raw.exercises.map((entry: unknown, index) => {
		if (!isObject(entry) || !isText(entry.name) || !isMeasure(entry.measure)) {
			throw new Error(`exercises[${index}] needs a name and a known measure.`);
		}
		const key = normalizeExerciseName(entry.name);
		if (seen.has(key)) {
			throw new Error(`exercises[${index}]: “${entry.name}” is listed twice.`);
		}
		seen.add(key);
		return { name: entry.name, measure: entry.measure };
	});
}

/** Splits the starters by whether the library has them; writes nothing. */
async function readPlan(
	starters: readonly StarterExercise[],
	database: WorkoutDB,
): Promise<StarterImportPlan> {
	// Archived exercises count: their name is taken (ADR-0005).
	const library = new Map(
		(await database.exercises.toArray()).map((e) => [e.nameKey, e.name]),
	);
	const plan: StarterImportPlan = { toAdd: [], alreadyInLibrary: [] };
	for (const starter of starters) {
		const existing = library.get(normalizeExerciseName(starter.name));
		if (existing === undefined) plan.toAdd.push(starter);
		else plan.alreadyInLibrary.push(existing);
	}
	return plan;
}

/** What adding `starters` would do now; writes nothing. */
export async function planStarterImport(
	starters: readonly StarterExercise[],
	database: WorkoutDB = db,
): Promise<StarterImportPlan> {
	return database.transaction("r", database.exercises, () =>
		readPlan(starters, database),
	);
}

/**
 * Creates the starters the library lacks, in one transaction: all of them or,
 * if anything fails, none. Plans again inside it, so an exercise added since
 * the preview is left alone instead of duplicated.
 */
export async function addStarterExercises(
	starters: readonly StarterExercise[],
	database: WorkoutDB = db,
): Promise<StarterImportResult> {
	return database.transaction("rw", database.exercises, async () => {
		const plan = await readPlan(starters, database);
		const exercises = plan.toAdd.map((starter): Exercise => {
			const name = tidyExerciseName(starter.name);
			const exercise: Exercise = {
				id: crypto.randomUUID(),
				name,
				nameKey: normalizeExerciseName(name),
			};
			// The default measure is stored as no field, as createExercise does.
			if (starter.measure !== DEFAULT_SET_MEASURE) {
				exercise.measure = starter.measure;
			}
			return exercise;
		});
		await database.exercises.bulkAdd(exercises);
		return {
			added: exercises.length,
			alreadyInLibrary: plan.alreadyInLibrary.length,
		};
	});
}
