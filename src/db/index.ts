import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_SET_MEASURE, MUSCLE_GROUPS } from "./constants";
import {
	type BodyEntry,
	type Exercise,
	type ExerciseAnimation,
	type ExerciseAttributes,
	type ExerciseInstructions,
	type MuscleGroup,
	type RestTimer,
	type SetMeasure,
	type Settings,
	type Template,
	TIMER_STATUS,
	type Workout,
	type WorkoutExercise,
	type WorkoutSet,
} from "./types";

export const DB_NAME = "workout-tracker";

/** Key of the one settings record. */
export const SETTINGS_ID = "app";

/** The settings as stored: one record, keyed SETTINGS_ID. */
export type SettingsRecord = Settings & { id: typeof SETTINGS_ID };

export const DEFAULT_SETTINGS: Settings = { weightUnit: "kg", restSeconds: 90 };

export class WorkoutDB extends Dexie {
	restTimers!: EntityTable<RestTimer, "id">;
	exercises!: EntityTable<Exercise, "id">;
	workouts!: EntityTable<Workout, "id">;
	workoutExercises!: EntityTable<WorkoutExercise, "id">;
	sets!: EntityTable<WorkoutSet, "id">;
	templates!: EntityTable<Template, "id">;
	settings!: EntityTable<SettingsRecord, "id">;
	bodyEntries!: EntityTable<BodyEntry, "id">;
	exerciseAnimations!: EntityTable<ExerciseAnimation, "exerciseId">;

	constructor(name = DB_NAME) {
		super(name);
		// Only indexed fields are listed; other fields are stored as-is.
		// A schema change means a new this.version(n) block, never editing this one:
		// phones that already ran version 1 upgrade from it.
		this.version(1).stores({
			restTimers: "id, scheduledAt, status",
		});
		// Phase-2 training records (ADR-0002). Only adds stores, so it needs no
		// upgrade step; Dexie keeps the version-1 stores as they are.
		this.version(2).stores({
			exercises: "id, &nameKey",
			workouts: "id, startedAt",
			workoutExercises: "id, workoutId, exerciseId",
			sets: "id, workoutExerciseId",
			templates: "id",
			settings: "id",
		});
		// The body log (ADR-0015). Only adds a store, so it needs no upgrade
		// step; Dexie keeps the version-2 stores and their records as they are.
		// `&date`: one entry per local day.
		this.version(3).stores({
			bodyEntries: "id, &date",
		});
		// Exercise pictogram animations (ADR-0021). Only adds a store, so it needs
		// no upgrade step; Dexie keeps the version-3 stores and their records as
		// they are. Keyed by exerciseId: one animation per exercise, no indexes.
		this.version(4).stores({
			exerciseAnimations: "exerciseId",
		});
	}
}

export const db = new WorkoutDB();

/** Returns the most recent pending timer, the one a push just arrived for. */
export async function findLatestPendingTimer(
	database: WorkoutDB = db,
): Promise<RestTimer | undefined> {
	return database.restTimers
		.where("status")
		.equals(TIMER_STATUS.pending)
		.reverse()
		.sortBy("scheduledAt")
		.then((timers) => timers[0]);
}

/** Marks the latest pending timer as received now; returns it, if any. */
export async function markTimerReceived(
	receivedAt: number,
	database: WorkoutDB = db,
): Promise<RestTimer | undefined> {
	const timer = await findLatestPendingTimer(database);
	if (!timer) return undefined;
	await database.restTimers.update(timer.id, {
		status: TIMER_STATUS.received,
		receivedAt,
	});
	return { ...timer, status: TIMER_STATUS.received, receivedAt };
}

/**
 * The form of an exercise name used to match names: lower case, trimmed,
 * runs of whitespace collapsed. Stored as Exercise.nameKey.
 */
export function normalizeExerciseName(name: string): string {
	return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Exercises shown in the library: not archived, sorted by name ignoring case. */
export async function listLibraryExercises(
	database: WorkoutDB = db,
): Promise<Exercise[]> {
	return database.exercises
		.orderBy("nameKey")
		.filter((exercise) => exercise.archivedAt === undefined)
		.toArray();
}

/** Archived exercises, sorted by name ignoring case. */
export async function listArchivedExercises(
	database: WorkoutDB = db,
): Promise<Exercise[]> {
	return database.exercises
		.orderBy("nameKey")
		.filter((exercise) => exercise.archivedAt !== undefined)
		.toArray();
}

/**
 * The outcome of creating or renaming an exercise. A duplicate carries the
 * exercise (possibly archived) that already holds the name.
 */
export type ExerciseNameResult =
	| { ok: true; exercise: Exercise }
	| { ok: false; reason: "empty" }
	| { ok: false; reason: "duplicate"; existing: Exercise }
	| { ok: false; reason: "not-found" };

/** A name as stored: trimmed, with runs of whitespace collapsed; case kept. */
export function tidyExerciseName(name: string): string {
	return name.trim().replace(/\s+/g, " ");
}

/**
 * Adds an exercise to the library. Rejects a blank name, and a name that
 * matches another exercise's (archived ones included) ignoring case and spacing.
 * A measure other than the default (weight and reps) is stored with it.
 */
export async function createExercise(
	name: string,
	database: WorkoutDB = db,
	measure: SetMeasure = DEFAULT_SET_MEASURE,
): Promise<ExerciseNameResult> {
	const tidy = tidyExerciseName(name);
	if (tidy === "") return { ok: false, reason: "empty" };
	const nameKey = normalizeExerciseName(tidy);
	return database.transaction("rw", database.exercises, async () => {
		const existing = await database.exercises.get({ nameKey });
		if (existing) return { ok: false, reason: "duplicate", existing };
		const exercise: Exercise = { id: crypto.randomUUID(), name: tidy, nameKey };
		if (measure !== DEFAULT_SET_MEASURE) exercise.measure = measure;
		await database.exercises.add(exercise);
		return { ok: true, exercise };
	});
}

/**
 * Renames an exercise. History refers to it by id, so past workouts show the
 * new name. The same duplicate rules as createExercise apply.
 */
export async function renameExercise(
	id: string,
	name: string,
	database: WorkoutDB = db,
): Promise<ExerciseNameResult> {
	const tidy = tidyExerciseName(name);
	if (tidy === "") return { ok: false, reason: "empty" };
	const nameKey = normalizeExerciseName(tidy);
	return database.transaction("rw", database.exercises, async () => {
		const current = await database.exercises.get(id);
		if (!current) return { ok: false, reason: "not-found" };
		const existing = await database.exercises.get({ nameKey });
		if (existing && existing.id !== id) {
			return { ok: false, reason: "duplicate", existing };
		}
		const exercise: Exercise = { ...current, name: tidy, nameKey };
		await database.exercises.put(exercise);
		return { ok: true, exercise };
	});
}

/** Brings an archived exercise back into the library; false if it is gone. */
export async function restoreExercise(
	id: string,
	database: WorkoutDB = db,
): Promise<boolean> {
	return database.transaction("rw", database.exercises, async () => {
		const current = await database.exercises.get(id);
		if (!current) return false;
		const { archivedAt: _archivedAt, ...restored } = current;
		await database.exercises.put(restored);
		return true;
	});
}

/**
 * Exercises that appear in at least one workout, sorted by name ignoring case.
 * Archived ones are included: their history still counts as progress.
 */
export async function listExercisesWithHistory(
	database: WorkoutDB = db,
): Promise<Exercise[]> {
	return database.transaction(
		"r",
		[database.exercises, database.workoutExercises],
		async () => {
			const ids = await database.workoutExercises
				.orderBy("exerciseId")
				.uniqueKeys();
			const exercises = await database.exercises.bulkGet(ids.map(String));
			return exercises
				.filter((exercise) => exercise !== undefined)
				.sort((a, b) => a.nameKey.localeCompare(b.nameKey));
		},
	);
}

/**
 * Removes an exercise from the library. One that a workout or template refers
 * to is archived (kept, hidden) so history still resolves, with its animation;
 * any other is deleted, and its animation with it (ADR-0021).
 */
export async function removeExercise(
	id: string,
	at: number,
	database: WorkoutDB = db,
): Promise<"deleted" | "archived"> {
	return database.transaction(
		"rw",
		[
			database.exercises,
			database.workoutExercises,
			database.templates,
			database.exerciseAnimations,
		],
		async () => {
			const inWorkout =
				(await database.workoutExercises
					.where("exerciseId")
					.equals(id)
					.count()) > 0;
			const inTemplate =
				(await database.templates
					.filter((t) => t.exercises.some((e) => e.exerciseId === id))
					.count()) > 0;
			if (inWorkout || inTemplate) {
				await database.exercises.update(id, { archivedAt: at });
				return "archived";
			}
			await database.exercises.delete(id);
			await database.exerciseAnimations.delete(id);
			return "deleted";
		},
	);
}

/**
 * Sets an exercise's own rest in seconds, or clears it (undefined) so the
 * default rest applies. Returns false when no such exercise exists.
 */
export async function setExerciseRestSeconds(
	id: string,
	restSeconds: number | undefined,
	database: WorkoutDB = db,
): Promise<boolean> {
	const updated = await database.exercises.update(id, (exercise) => {
		if (restSeconds === undefined) delete exercise.restSeconds;
		else exercise.restSeconds = restSeconds;
	});
	return updated > 0;
}

/**
 * Sets what an exercise's sets record (ADR-0012). Weight and reps, the
 * default, is stored as no measure. Sets already logged keep every value;
 * the new measure only changes which ones are shown. Returns false when no
 * such exercise exists.
 */
export async function setExerciseMeasure(
	id: string,
	measure: SetMeasure,
	database: WorkoutDB = db,
): Promise<boolean> {
	const updated = await database.exercises.update(id, (exercise) => {
		if (measure === DEFAULT_SET_MEASURE) delete exercise.measure;
		else exercise.measure = measure;
	});
	return updated > 0;
}

/**
 * Replaces an exercise's instructions (ADR-0020) with what the form saved,
 * already tidied and checked by prepareInstructions; a field left out is
 * removed. Only these two fields are written, inside one update, so an
 * attribute changed at the same time is kept. Returns false when no such
 * exercise exists.
 */
export async function setExerciseInstructions(
	id: string,
	instructions: ExerciseInstructions,
	database: WorkoutDB = db,
): Promise<boolean> {
	const updated = await database.exercises.update(id, (exercise) => {
		if (instructions.instructions !== undefined) {
			exercise.instructions = instructions.instructions;
		} else delete exercise.instructions;
		if (instructions.instructionsUrl !== undefined) {
			exercise.instructionsUrl = instructions.instructionsUrl;
		} else delete exercise.instructionsUrl;
	});
	return updated > 0;
}

/** The chosen muscles, once each and in vocabulary order, minus `exclude`. */
export function orderMuscles(
	chosen: readonly MuscleGroup[] | undefined,
	exclude: readonly MuscleGroup[] = [],
): MuscleGroup[] {
	return MUSCLE_GROUPS.filter(
		(muscle) => chosen?.includes(muscle) && !exclude.includes(muscle),
	);
}

/** A change to an exercise's attributes, made from the stored ones. */
export type ExerciseAttributesEdit = (
	current: ExerciseAttributes,
) => ExerciseAttributes;

/** The attributes an exercise record holds. */
function readAttributes(exercise: Exercise): ExerciseAttributes {
	const {
		primaryMuscles,
		secondaryMuscles,
		movementPattern,
		category,
		equipment,
	} = exercise;
	return {
		...(primaryMuscles && { primaryMuscles }),
		...(secondaryMuscles && { secondaryMuscles }),
		...(movementPattern && { movementPattern }),
		...(category && { category }),
		...(equipment && { equipment }),
	};
}

/**
 * Sets an exercise's attributes (ADR-0016): muscles, movement pattern,
 * category and equipment. Given an edit, applies it to the attributes as
 * stored, inside the write's transaction, so edits made in quick succession
 * each build on the one before instead of overwriting it; given attributes,
 * replaces them all. An attribute left out is cleared, and an empty muscle
 * list is stored as none. Muscles are kept once each, in vocabulary order,
 * and a muscle chosen as both primary and secondary stays primary only, so
 * weekly sets per muscle group never count it twice. Returns false when no
 * such exercise exists.
 */
export async function setExerciseAttributes(
	id: string,
	change: ExerciseAttributes | ExerciseAttributesEdit,
	database: WorkoutDB = db,
): Promise<boolean> {
	const updated = await database.exercises.update(id, (exercise) => {
		const attributes =
			typeof change === "function" ? change(readAttributes(exercise)) : change;
		const primary = orderMuscles(attributes.primaryMuscles);
		const secondary = orderMuscles(attributes.secondaryMuscles, primary);
		if (primary.length > 0) exercise.primaryMuscles = primary;
		else delete exercise.primaryMuscles;
		if (secondary.length > 0) exercise.secondaryMuscles = secondary;
		else delete exercise.secondaryMuscles;
		if (attributes.movementPattern !== undefined) {
			exercise.movementPattern = attributes.movementPattern;
		} else delete exercise.movementPattern;
		if (attributes.category !== undefined) {
			exercise.category = attributes.category;
		} else delete exercise.category;
		if (attributes.equipment !== undefined) {
			exercise.equipment = attributes.equipment;
		} else delete exercise.equipment;
	});
	return updated > 0;
}

/** A workout exercise with its sets, in set order. */
export interface WorkoutExerciseDetail {
	workoutExercise: WorkoutExercise;
	sets: WorkoutSet[];
}

/** A workout with its exercises and sets, each in order. */
export interface WorkoutDetail {
	workout: Workout;
	exercises: WorkoutExerciseDetail[];
}

/** Loads a workout with its exercises and sets in order; undefined if absent. */
export async function findWorkoutDetail(
	id: string,
	database: WorkoutDB = db,
): Promise<WorkoutDetail | undefined> {
	return database.transaction(
		"r",
		[database.workouts, database.workoutExercises, database.sets],
		async () => {
			const workout = await database.workouts.get(id);
			if (!workout) return undefined;
			const workoutExercises = await database.workoutExercises
				.where("workoutId")
				.equals(id)
				.sortBy("order");
			return {
				workout,
				exercises: await attachSets(workoutExercises, database),
			};
		},
	);
}

/** One appearance of an exercise in a workout, with its sets in order. */
export interface ExerciseHistoryEntry {
	workout: Workout;
	sets: WorkoutSet[];
}

/**
 * Every time an exercise was performed, oldest workout first, with its sets
 * in order. The input for progress metrics.
 */
export async function listExerciseHistory(
	exerciseId: string,
	database: WorkoutDB = db,
): Promise<ExerciseHistoryEntry[]> {
	return database.transaction(
		"r",
		[database.workouts, database.workoutExercises, database.sets],
		async () => {
			const workoutExercises = await database.workoutExercises
				.where("exerciseId")
				.equals(exerciseId)
				.toArray();
			const workouts = await database.workouts.bulkGet(
				workoutExercises.map((we) => we.workoutId),
			);
			const details = await attachSets(workoutExercises, database);
			const entries: ExerciseHistoryEntry[] = [];
			details.forEach((detail, i) => {
				const workout = workouts[i];
				if (workout) entries.push({ workout, sets: detail.sets });
			});
			return entries.sort((a, b) => a.workout.startedAt - b.workout.startedAt);
		},
	);
}

/** The workout in progress: the latest started one, if it has not ended. */
export async function findActiveWorkout(
	database: WorkoutDB = db,
): Promise<Workout | undefined> {
	const latest = await database.workouts.orderBy("startedAt").last();
	return latest?.endedAt === undefined ? latest : undefined;
}

/** The user's settings, with defaults for anything never saved. */
export async function findSettings(
	database: WorkoutDB = db,
): Promise<Settings> {
	const record = await database.settings.get(SETTINGS_ID);
	if (!record) return DEFAULT_SETTINGS;
	const { id: _id, ...settings } = record;
	return { ...DEFAULT_SETTINGS, ...settings };
}

/** Saves the given settings, keeping the others as they are. */
export async function saveSettings(
	changes: Partial<Settings>,
	database: WorkoutDB = db,
): Promise<void> {
	await database.transaction("rw", database.settings, async () => {
		const current = await findSettings(database);
		await database.settings.put({ ...current, ...changes, id: SETTINGS_ID });
	});
}

/** Pairs each workout exercise with its sets, sorted by set order. */
async function attachSets(
	workoutExercises: WorkoutExercise[],
	database: WorkoutDB,
): Promise<WorkoutExerciseDetail[]> {
	const sets = await database.sets
		.where("workoutExerciseId")
		.anyOf(workoutExercises.map((we) => we.id))
		.toArray();
	return workoutExercises.map((workoutExercise) => ({
		workoutExercise,
		sets: sets
			.filter((set) => set.workoutExerciseId === workoutExercise.id)
			.sort((a, b) => a.order - b.order),
	}));
}

/** An exercise's pictogram animation (ADR-0021), or undefined when it has none. */
export async function findExerciseAnimation(
	exerciseId: string,
	database: WorkoutDB = db,
): Promise<ExerciseAnimation | undefined> {
	return database.exerciseAnimations.get(exerciseId);
}
