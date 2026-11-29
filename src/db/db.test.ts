import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	createExercise,
	DEFAULT_SETTINGS,
	findActiveWorkout,
	findExerciseAnimation,
	findLatestPendingTimer,
	findSettings,
	findWorkoutDetail,
	listArchivedExercises,
	listExerciseHistory,
	listExercisesWithHistory,
	listLibraryExercises,
	markTimerReceived,
	normalizeExerciseName,
	removeExercise,
	renameExercise,
	restoreExercise,
	saveSettings,
	setExerciseAttributes,
	setExerciseInstructions,
	setExerciseMeasure,
	setExerciseRestSeconds,
	WorkoutDB,
} from "./index";
import type { Exercise, ExerciseAnimation, RestTimer } from "./types";
import { TIMER_STATUS } from "./types";

let database: WorkoutDB;

beforeEach(async () => {
	database = new WorkoutDB(`test-${crypto.randomUUID()}`);
	await database.open();
});

afterEach(async () => {
	await database.delete();
});

describe("rest timers", () => {
	it("marks the newest pending timer as received", async () => {
		await database.restTimers.bulkAdd([
			{
				id: "old",
				scheduledAt: 1_000,
				createdAt: 0,
				status: TIMER_STATUS.pending,
			},
			{
				id: "new",
				scheduledAt: 2_000,
				createdAt: 0,
				status: TIMER_STATUS.pending,
			},
			{
				id: "done",
				scheduledAt: 3_000,
				createdAt: 0,
				status: TIMER_STATUS.cancelled,
			},
		]);

		expect((await findLatestPendingTimer(database))?.id).toBe("new");

		const received = await markTimerReceived(2_400, database);
		expect(received?.id).toBe("new");
		expect(await database.restTimers.get("new")).toMatchObject({
			status: TIMER_STATUS.received,
			receivedAt: 2_400,
		});
	});

	it("returns undefined when nothing is pending", async () => {
		expect(await markTimerReceived(1, database)).toBeUndefined();
	});
});

describe("schema upgrade", () => {
	it("keeps version-1 rest timers when the database upgrades to the latest version", async () => {
		const name = `test-${crypto.randomUUID()}`;
		const timer: RestTimer = {
			id: "t1",
			scheduledAt: 1_000,
			createdAt: 0,
			status: TIMER_STATUS.received,
			receivedAt: 1_200,
		};
		// A phone that only ever ran version 1: same name, version-1 schema only.
		const v1 = new Dexie(name);
		v1.version(1).stores({ restTimers: "id, scheduledAt, status" });
		await v1.table("restTimers").add(timer);
		v1.close();

		const upgraded = new WorkoutDB(name);
		await upgraded.open();
		try {
			expect(upgraded.verno).toBe(4);
			expect(await upgraded.restTimers.toArray()).toEqual([timer]);
			expect(await upgraded.exercises.count()).toBe(0);
			expect(await upgraded.bodyEntries.count()).toBe(0);
		} finally {
			await upgraded.delete();
		}
	});

	it("keeps every version-2 record when the database upgrades to the latest version", async () => {
		const name = `test-${crypto.randomUUID()}`;
		// A phone that ran version 2: the version-1 and version-2 schemas as
		// shipped, written out here so a later edit to WorkoutDB cannot hide a
		// change to them.
		const v2 = new Dexie(name);
		v2.version(1).stores({ restTimers: "id, scheduledAt, status" });
		v2.version(2).stores({
			exercises: "id, &nameKey",
			workouts: "id, startedAt",
			workoutExercises: "id, workoutId, exerciseId",
			sets: "id, workoutExerciseId",
			templates: "id",
			settings: "id",
		});
		const records = {
			restTimers: [
				{
					id: "t1",
					scheduledAt: 1_000,
					createdAt: 0,
					status: TIMER_STATUS.received,
					receivedAt: 1_200,
				},
			],
			exercises: [
				{ id: "e1", name: "Squat", nameKey: "squat", restSeconds: 180 },
				{ id: "e2", name: "Row", nameKey: "row", archivedAt: 5 },
			],
			workouts: [
				{ id: "w1", name: "Legs", startedAt: 1_000, endedAt: 2_000 },
				{ id: "w2", name: "Pull", startedAt: 3_000 },
			],
			workoutExercises: [
				{ id: "we1", workoutId: "w1", exerciseId: "e1", order: 0 },
			],
			sets: [
				{
					id: "s1",
					workoutExerciseId: "we1",
					order: 0,
					weightKg: 100,
					reps: 5,
					completedAt: 1_500,
				},
			],
			templates: [
				{
					id: "tp1",
					name: "Legs",
					exercises: [{ exerciseId: "e1", sets: [{ weightKg: 100, reps: 5 }] }],
				},
			],
			settings: [{ id: "app", weightUnit: "lb", restSeconds: 120 }],
		};
		await v2.open();
		for (const [store, rows] of Object.entries(records)) {
			await v2.table(store).bulkAdd(rows);
		}
		v2.close();

		const upgraded = new WorkoutDB(name);
		await upgraded.open();
		try {
			expect(upgraded.verno).toBe(4);
			for (const [store, rows] of Object.entries(records)) {
				expect(await upgraded.table(store).toArray()).toEqual(rows);
			}
			expect(await upgraded.bodyEntries.count()).toBe(0);
			// The version-2 indexes still work after the upgrade.
			expect(await upgraded.exercises.get({ nameKey: "squat" })).toMatchObject({
				id: "e1",
			});
			expect((await findActiveWorkout(upgraded))?.id).toBe("w2");
			await upgraded.bodyEntries.add({
				id: "b1",
				date: "2026-01-02",
				bodyWeightKg: 70,
			});
			expect(await upgraded.bodyEntries.get({ date: "2026-01-02" })).toEqual({
				id: "b1",
				date: "2026-01-02",
				bodyWeightKg: 70,
			});
		} finally {
			await upgraded.delete();
		}
	});

	it("keeps every version-3 record when the database upgrades to version 4", async () => {
		const name = `test-${crypto.randomUUID()}`;
		// A phone that ran version 3: the schemas as shipped, written out here.
		const v3 = new Dexie(name);
		v3.version(1).stores({ restTimers: "id, scheduledAt, status" });
		v3.version(2).stores({
			exercises: "id, &nameKey",
			workouts: "id, startedAt",
			workoutExercises: "id, workoutId, exerciseId",
			sets: "id, workoutExerciseId",
			templates: "id",
			settings: "id",
		});
		v3.version(3).stores({ bodyEntries: "id, &date" });
		const records = {
			exercises: [{ id: "e1", name: "Squat", nameKey: "squat" }],
			bodyEntries: [{ id: "b1", date: "2026-01-02", bodyWeightKg: 70 }],
			settings: [{ id: "app", weightUnit: "lb", restSeconds: 120 }],
		};
		await v3.open();
		for (const [store, rows] of Object.entries(records)) {
			await v3.table(store).bulkAdd(rows);
		}
		v3.close();

		const upgraded = new WorkoutDB(name);
		await upgraded.open();
		try {
			expect(upgraded.verno).toBe(4);
			for (const [store, rows] of Object.entries(records)) {
				expect(await upgraded.table(store).toArray()).toEqual(rows);
			}
			expect(await upgraded.exerciseAnimations.count()).toBe(0);
			await upgraded.exerciseAnimations.add(buildAnimation("e1"));
			expect(await findExerciseAnimation("e1", upgraded)).toEqual(
				buildAnimation("e1"),
			);
		} finally {
			await upgraded.delete();
		}
	});
});

/** A small valid animation for an exercise; the store does not look inside. */
function buildAnimation(exerciseId: string): ExerciseAnimation {
	return {
		exerciseId,
		durationMs: 2000,
		box: [0.8, 1],
		ground: 0.9,
		joints: [
			"nose",
			"lShoulder",
			"rShoulder",
			"lElbow",
			"rElbow",
			"lWrist",
			"rWrist",
			"lHip",
			"rHip",
			"lKnee",
			"rKnee",
			"lAnkle",
			"rAnkle",
			"lToe",
			"rToe",
		],
		farSide: "r",
		frames: [Array.from({ length: 30 }, () => 0.5)],
		props: [],
	};
}

function buildExercise(
	id: string,
	name: string,
	archivedAt?: number,
): Exercise {
	return {
		id,
		name,
		nameKey: normalizeExerciseName(name),
		...(archivedAt === undefined ? {} : { archivedAt }),
	};
}

describe("exercises", () => {
	it("normalises names for matching: case, outer and repeated spaces", () => {
		expect(normalizeExerciseName("  Bench   Press (Barbell) ")).toBe(
			"bench press (barbell)",
		);
	});

	it("rejects a second exercise whose name differs only by case or spacing", async () => {
		await database.exercises.add(buildExercise("a", "Squat"));
		await expect(
			database.exercises.add(buildExercise("b", " squat ")),
		).rejects.toThrow();
	});

	it("lists the library by name without archived exercises", async () => {
		await database.exercises.bulkAdd([
			buildExercise("s", "Squat"),
			buildExercise("b", "bench press"),
			buildExercise("o", "Old Row", 5),
		]);

		const names = (await listLibraryExercises(database)).map((e) => e.name);
		expect(names).toEqual(["bench press", "Squat"]);
	});

	it("deletes an exercise nothing refers to", async () => {
		await database.exercises.add(buildExercise("e", "Squat"));

		expect(await removeExercise("e", 7, database)).toBe("deleted");
		expect(await database.exercises.get("e")).toBeUndefined();
	});

	it("deletes the animation of a deleted exercise, and keeps others", async () => {
		await database.exercises.bulkAdd([
			buildExercise("e", "Squat"),
			buildExercise("o", "Row"),
		]);
		await database.exerciseAnimations.bulkAdd([
			buildAnimation("e"),
			buildAnimation("o"),
		]);

		expect(await removeExercise("e", 7, database)).toBe("deleted");
		expect(await findExerciseAnimation("e", database)).toBeUndefined();
		expect(await findExerciseAnimation("o", database)).toEqual(
			buildAnimation("o"),
		);
	});

	it("keeps the animation of an archived exercise", async () => {
		await database.exercises.add(buildExercise("e", "Squat"));
		await database.workoutExercises.add({
			id: "we",
			workoutId: "w",
			exerciseId: "e",
			order: 0,
		});
		await database.exerciseAnimations.add(buildAnimation("e"));

		expect(await removeExercise("e", 7, database)).toBe("archived");
		expect(await findExerciseAnimation("e", database)).toEqual(
			buildAnimation("e"),
		);
	});

	it("archives an exercise a workout refers to", async () => {
		await database.exercises.add(buildExercise("e", "Squat"));
		await database.workoutExercises.add({
			id: "we",
			workoutId: "w",
			exerciseId: "e",
			order: 0,
		});

		expect(await removeExercise("e", 7, database)).toBe("archived");
		expect(await database.exercises.get("e")).toMatchObject({ archivedAt: 7 });
	});

	it("archives an exercise a template refers to", async () => {
		await database.exercises.add(buildExercise("e", "Squat"));
		await database.templates.add({
			id: "t",
			name: "Legs",
			exercises: [{ exerciseId: "e", sets: [{ reps: 5 }] }],
		});

		expect(await removeExercise("e", 7, database)).toBe("archived");
	});

	describe("createExercise", () => {
		it("stores a new exercise with a tidied name and its name key", async () => {
			const result = await createExercise("  Bench   Press ", database);

			expect(result.ok).toBe(true);
			if (!result.ok) return;
			expect(result.exercise).toMatchObject({
				name: "Bench Press",
				nameKey: "bench press",
			});
			expect(await database.exercises.get(result.exercise.id)).toEqual(
				result.exercise,
			);
		});

		it("rejects an empty or blank name", async () => {
			expect(await createExercise("   ", database)).toEqual({
				ok: false,
				reason: "empty",
			});
			expect(await database.exercises.count()).toBe(0);
		});

		it("rejects a name that differs from an existing one only by case or spacing", async () => {
			await database.exercises.add(buildExercise("s", "Squat"));

			expect(await createExercise(" SQUAT ", database)).toEqual({
				ok: false,
				reason: "duplicate",
				existing: buildExercise("s", "Squat"),
			});
			expect(await database.exercises.count()).toBe(1);
		});

		it("reports the archived exercise that already holds the name", async () => {
			await database.exercises.add(buildExercise("o", "Old Row", 5));

			const result = await createExercise("old row", database);
			expect(result).toMatchObject({
				ok: false,
				reason: "duplicate",
				existing: { id: "o", archivedAt: 5 },
			});
		});

		it("stores a measure other than weight and reps (ADR-0012)", async () => {
			const result = await createExercise("Plank", database, "seconds");

			if (!result.ok) throw new Error("expected an exercise");
			expect(result.exercise.measure).toBe("seconds");
			expect(await database.exercises.get(result.exercise.id)).toEqual(
				result.exercise,
			);
		});

		it("stores no measure for weight and reps, the default", async () => {
			const result = await createExercise("Row", database, "weight-reps");

			if (!result.ok) throw new Error("expected an exercise");
			expect("measure" in result.exercise).toBe(false);
		});
	});

	describe("renameExercise", () => {
		it("renames and updates the name key", async () => {
			await database.exercises.add(buildExercise("s", "Squat"));

			const result = await renameExercise("s", " Back  Squat", database);
			expect(result).toEqual({
				ok: true,
				exercise: buildExercise("s", "Back Squat"),
			});
			expect(await database.exercises.get("s")).toEqual(
				buildExercise("s", "Back Squat"),
			);
		});

		it("allows changing only the case of its own name", async () => {
			await database.exercises.add(buildExercise("s", "squat"));

			expect(await renameExercise("s", "Squat", database)).toMatchObject({
				ok: true,
				exercise: { name: "Squat" },
			});
		});

		it("rejects a name another exercise holds, leaving both unchanged", async () => {
			await database.exercises.bulkAdd([
				buildExercise("s", "Squat"),
				buildExercise("b", "Bench Press"),
			]);

			expect(await renameExercise("s", "bench  press", database)).toEqual({
				ok: false,
				reason: "duplicate",
				existing: buildExercise("b", "Bench Press"),
			});
			expect(await database.exercises.get("s")).toEqual(
				buildExercise("s", "Squat"),
			);
		});

		it("rejects a blank name and an unknown id", async () => {
			await database.exercises.add(buildExercise("s", "Squat"));

			expect(await renameExercise("s", " ", database)).toEqual({
				ok: false,
				reason: "empty",
			});
			expect(await renameExercise("nope", "Deadlift", database)).toEqual({
				ok: false,
				reason: "not-found",
			});
		});
	});

	it("lists archived exercises by name and restores one to the library", async () => {
		await database.exercises.bulkAdd([
			buildExercise("s", "Squat"),
			buildExercise("r", "Row", 6),
			buildExercise("c", "curl", 5),
		]);

		const archived = await listArchivedExercises(database);
		expect(archived.map((e) => e.id)).toEqual(["c", "r"]);

		expect(await restoreExercise("r", database)).toBe(true);
		expect(await database.exercises.get("r")).toEqual(
			buildExercise("r", "Row"),
		);
		expect((await listLibraryExercises(database)).map((e) => e.id)).toEqual([
			"r",
			"s",
		]);
		expect(await restoreExercise("nope", database)).toBe(false);
	});
});

describe("workouts", () => {
	beforeEach(async () => {
		await database.workouts.bulkAdd([
			{ id: "w1", name: "Push", startedAt: 1_000, endedAt: 2_000 },
			{ id: "w2", name: "Legs", startedAt: 3_000, endedAt: 4_000 },
		]);
		// Stored out of order on purpose: reads must sort by `order`.
		await database.workoutExercises.bulkAdd([
			{ id: "w1-ohp", workoutId: "w1", exerciseId: "ohp", order: 1 },
			{ id: "w1-bench", workoutId: "w1", exerciseId: "bench", order: 0 },
			{ id: "w2-squat", workoutId: "w2", exerciseId: "squat", order: 0 },
			{ id: "w2-bench", workoutId: "w2", exerciseId: "bench", order: 1 },
		]);
		await database.sets.bulkAdd([
			{
				id: "s2",
				workoutExerciseId: "w1-bench",
				order: 1,
				weightKg: 62.5,
				reps: 5,
			},
			{
				id: "s1",
				workoutExerciseId: "w1-bench",
				order: 0,
				weightKg: 60,
				reps: 5,
			},
			{
				id: "s3",
				workoutExerciseId: "w1-ohp",
				order: 0,
				weightKg: 40,
				reps: 8,
			},
			{
				id: "s4",
				workoutExerciseId: "w2-bench",
				order: 0,
				weightKg: 65,
				reps: 3,
			},
			{
				id: "s5",
				workoutExerciseId: "w2-squat",
				order: 0,
				weightKg: 100,
				reps: 5,
			},
		]);
	});

	it("loads a workout with its exercises and sets in order", async () => {
		const detail = await findWorkoutDetail("w1", database);

		expect(detail?.workout.name).toBe("Push");
		expect(
			detail?.exercises.map((e) => [
				e.workoutExercise.exerciseId,
				e.sets.map((s) => s.id),
			]),
		).toEqual([
			["bench", ["s1", "s2"]],
			["ohp", ["s3"]],
		]);
	});

	it("returns undefined for a workout that does not exist", async () => {
		expect(await findWorkoutDetail("nope", database)).toBeUndefined();
	});

	it("lists one exercise's sets across workouts, oldest workout first", async () => {
		const history = await listExerciseHistory("bench", database);

		expect(history.map((h) => [h.workout.id, h.sets.map((s) => s.id)])).toEqual(
			[
				["w1", ["s1", "s2"]],
				["w2", ["s4"]],
			],
		);
	});

	it("lists the exercises with history by name, archived ones included", async () => {
		await database.exercises.bulkAdd([
			buildExercise("squat", "Squat"),
			buildExercise("bench", "Bench Press"),
			buildExercise("ohp", "Overhead Press"),
			buildExercise("curl", "Curl"),
		]);
		await database.exercises.update("squat", { archivedAt: 9 });

		const exercises = await listExercisesWithHistory(database);

		expect(exercises.map((e) => e.id)).toEqual(["bench", "ohp", "squat"]);
	});

	it("finds the active workout only while the latest one has no end", async () => {
		expect(await findActiveWorkout(database)).toBeUndefined();

		await database.workouts.add({ id: "w3", name: "Pull", startedAt: 5_000 });
		expect((await findActiveWorkout(database))?.id).toBe("w3");
	});
});

describe("settings", () => {
	it("returns the defaults before anything is saved", async () => {
		expect(await findSettings(database)).toEqual(DEFAULT_SETTINGS);
	});

	it("saves a change and keeps the other settings", async () => {
		await saveSettings({ weightUnit: "lb" }, database);

		expect(await findSettings(database)).toEqual({
			...DEFAULT_SETTINGS,
			weightUnit: "lb",
		});
	});
});

describe("per-exercise rest", () => {
	const bench: Exercise = {
		id: "bench",
		name: "Bench Press (Barbell)",
		nameKey: "bench press (barbell)",
	};

	it("sets and clears an exercise's rest without touching other fields", async () => {
		await database.exercises.add(bench);

		await setExerciseRestSeconds("bench", 180, database);
		expect(await database.exercises.get("bench")).toEqual({
			...bench,
			restSeconds: 180,
		});

		await setExerciseRestSeconds("bench", undefined, database);
		const cleared = await database.exercises.get("bench");
		expect(cleared).toEqual(bench);
		expect(cleared && "restSeconds" in cleared).toBe(false);
	});

	it("reports whether the exercise exists", async () => {
		expect(await setExerciseRestSeconds("missing", 60, database)).toBe(false);
		await database.exercises.add(bench);
		expect(await setExerciseRestSeconds("bench", undefined, database)).toBe(
			true,
		);
		expect(await setExerciseRestSeconds("bench", 60, database)).toBe(true);
		expect(await setExerciseRestSeconds("bench", 60, database)).toBe(true);
	});
});

describe("exercise measure (ADR-0012)", () => {
	const plank: Exercise = { id: "plank", name: "Plank", nameKey: "plank" };

	it("sets a measure, and clears it for weight and reps", async () => {
		await database.exercises.add({ ...plank, restSeconds: 60 });

		await setExerciseMeasure("plank", "seconds", database);
		expect(await database.exercises.get("plank")).toEqual({
			...plank,
			restSeconds: 60,
			measure: "seconds",
		});

		await setExerciseMeasure("plank", "weight-reps", database);
		const cleared = await database.exercises.get("plank");
		expect(cleared).toEqual({ ...plank, restSeconds: 60 });
		expect(cleared && "measure" in cleared).toBe(false);
	});

	it("keeps the values already logged when the measure changes", async () => {
		await database.exercises.add(plank);
		await database.sets.add({
			id: "s",
			workoutExerciseId: "we",
			order: 0,
			weightKg: 10,
			reps: 3,
		});

		await setExerciseMeasure("plank", "seconds", database);

		expect(await database.sets.get("s")).toMatchObject({
			weightKg: 10,
			reps: 3,
		});
	});

	it("reports whether the exercise exists", async () => {
		expect(await setExerciseMeasure("missing", "reps", database)).toBe(false);
		await database.exercises.add(plank);
		expect(await setExerciseMeasure("plank", "reps", database)).toBe(true);
	});
});

describe("exercise instructions (ADR-0020)", () => {
	const row: Exercise = { id: "row", name: "Row", nameKey: "row" };

	it("stores text and link, keeping the other fields", async () => {
		await database.exercises.add({
			...row,
			restSeconds: 90,
			equipment: "cable",
		});

		await setExerciseInstructions(
			"row",
			{
				instructions: "Brace, then pull.",
				instructionsUrl: "https://example.test/row",
			},
			database,
		);

		expect(await database.exercises.get("row")).toEqual({
			...row,
			restSeconds: 90,
			equipment: "cable",
			instructions: "Brace, then pull.",
			instructionsUrl: "https://example.test/row",
		});
	});

	it("removes a field left out, so clearing leaves nothing behind", async () => {
		await database.exercises.add({
			...row,
			instructions: "Old.",
			instructionsUrl: "https://example.test/old",
		});

		await setExerciseInstructions("row", { instructions: "New." }, database);
		const textOnly = await database.exercises.get("row");
		expect(textOnly).toEqual({ ...row, instructions: "New." });
		expect(textOnly && "instructionsUrl" in textOnly).toBe(false);

		await setExerciseInstructions("row", {}, database);
		const cleared = await database.exercises.get("row");
		expect(cleared).toEqual(row);
		expect(cleared && "instructions" in cleared).toBe(false);
	});

	it("does not overwrite an attribute changed at the same time", async () => {
		await database.exercises.add(row);

		await Promise.all([
			setExerciseInstructions("row", { instructions: "Pull." }, database),
			setExerciseAttributes("row", { equipment: "cable" }, database),
		]);

		expect(await database.exercises.get("row")).toEqual({
			...row,
			instructions: "Pull.",
			equipment: "cable",
		});
	});

	it("reports whether the exercise exists", async () => {
		expect(await setExerciseInstructions("missing", {}, database)).toBe(false);
		await database.exercises.add(row);
		expect(await setExerciseInstructions("row", {}, database)).toBe(true);
	});
});

describe("exercise attributes (ADR-0016)", () => {
	const squat: Exercise = { id: "squat", name: "Squat", nameKey: "squat" };

	it("stores the attributes and keeps the other fields", async () => {
		await database.exercises.add({ ...squat, restSeconds: 180 });

		await setExerciseAttributes(
			"squat",
			{
				primaryMuscles: ["quads", "glutes"],
				secondaryMuscles: ["adductors", "lower-back"],
				movementPattern: "squat",
				category: "strength",
				equipment: "barbell",
			},
			database,
		);

		expect(await database.exercises.get("squat")).toEqual({
			...squat,
			restSeconds: 180,
			// In vocabulary order, whatever order they were chosen in.
			primaryMuscles: ["glutes", "quads"],
			secondaryMuscles: ["lower-back", "adductors"],
			movementPattern: "squat",
			category: "strength",
			equipment: "barbell",
		});
	});

	it("clears what is left out, storing no empty muscle lists", async () => {
		await database.exercises.add({
			...squat,
			primaryMuscles: ["quads"],
			movementPattern: "squat",
			equipment: "barbell",
		});

		await setExerciseAttributes(
			"squat",
			{ primaryMuscles: [], secondaryMuscles: [] },
			database,
		);

		const cleared = await database.exercises.get("squat");
		expect(cleared).toEqual(squat);
		expect(cleared && "primaryMuscles" in cleared).toBe(false);
	});

	it("keeps a muscle only once, primary over secondary", async () => {
		await database.exercises.add(squat);

		await setExerciseAttributes(
			"squat",
			{
				primaryMuscles: ["quads", "quads"],
				secondaryMuscles: ["quads", "glutes", "glutes"],
			},
			database,
		);

		expect(await database.exercises.get("squat")).toEqual({
			...squat,
			primaryMuscles: ["quads"],
			secondaryMuscles: ["glutes"],
		});
	});

	it("applies an edit to the stored attributes, so quick edits all land", async () => {
		await database.exercises.add({ ...squat, equipment: "barbell" });

		// Two taps before the screen re-renders: neither waits for the other.
		await Promise.all([
			setExerciseAttributes(
				"squat",
				(current) => ({ ...current, primaryMuscles: ["quads"] }),
				database,
			),
			setExerciseAttributes(
				"squat",
				(current) => ({
					...current,
					primaryMuscles: [...(current.primaryMuscles ?? []), "glutes"],
				}),
				database,
			),
			setExerciseAttributes(
				"squat",
				(current) => ({ ...current, category: "strength" }),
				database,
			),
		]);

		expect(await database.exercises.get("squat")).toEqual({
			...squat,
			equipment: "barbell",
			primaryMuscles: ["glutes", "quads"],
			category: "strength",
		});
	});

	it("reports whether the exercise exists", async () => {
		expect(await setExerciseAttributes("missing", {}, database)).toBe(false);
		await database.exercises.add(squat);
		expect(await setExerciseAttributes("squat", {}, database)).toBe(true);
	});
});
