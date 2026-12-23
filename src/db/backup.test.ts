import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	BACKUP_FORMAT,
	BACKUP_FORMAT_VERSION,
	BACKUP_SCHEMA_VERSION,
	BACKUP_STORES,
	type Backup,
	exportBackup,
	previewRestore,
	recordLastBackup,
	restoreBackup,
} from "./backup";
import { parseBackup } from "./backupFormat";
import { findSettings, SETTINGS_ID, saveSettings, WorkoutDB } from "./index";
import { MAX_INSTRUCTIONS_LENGTH } from "./instructions";
import { type ExerciseAnimation, TIMER_STATUS } from "./types";

let database: WorkoutDB;

beforeEach(async () => {
	database = new WorkoutDB(`test-${crypto.randomUUID()}`);
	await database.open();
});

afterEach(async () => {
	await database.delete();
});

const T0 = Date.UTC(2026, 9, 1, 8);
const HOUR_MS = 3_600_000;

/** Puts records in every backed-up store, using every optional field. */
async function seedEveryStore(target: WorkoutDB) {
	await target.exercises.bulkAdd([
		{ id: "ex-bench", name: "Bench Press", nameKey: "bench press" },
		{
			id: "ex-squat",
			name: "Squat",
			nameKey: "squat",
			restSeconds: 180,
			archivedAt: T0,
			measure: "distance",
			primaryMuscles: ["glutes", "quads"],
			secondaryMuscles: ["adductors"],
			movementPattern: "squat",
			category: "strength",
			equipment: "barbell",
			instructions: "Brace.\nSit down between the heels.",
			instructionsUrl: "https://example.test/squat",
		},
	]);
	await target.workouts.bulkAdd([
		{
			id: "w-done",
			name: "Push",
			startedAt: T0,
			endedAt: T0 + HOUR_MS,
			notes: "felt strong",
			source: {
				templateId: "t-1",
				templateName: "Push day",
				program: {
					programId: "p-1",
					programName: "Generic block",
					block: 1,
					week: 4,
					day: "A",
					deload: true,
				},
			},
		},
		{
			id: "w-active",
			name: "Legs",
			startedAt: T0 + 24 * HOUR_MS,
			source: { templateId: "t-gone", templateName: "Legs" },
		},
	]);
	await target.workoutExercises.bulkAdd([
		{
			id: "we-1",
			workoutId: "w-done",
			exerciseId: "ex-bench",
			order: 0,
			notes: "seat 4",
		},
		{ id: "we-2", workoutId: "w-active", exerciseId: "ex-squat", order: 0 },
	]);
	await target.sets.bulkAdd([
		{
			id: "s-1",
			workoutExerciseId: "we-1",
			order: 0,
			weightKg: 82.5,
			reps: 5,
			rpe: 8.5,
			warmup: true,
			notes: "paused",
			repMin: 4,
			repMax: 6,
			targetRir: 2,
			completedAt: T0 + 10 * 60_000,
		},
		{
			id: "s-2",
			workoutExerciseId: "we-2",
			order: 0,
			distanceM: 400,
			seconds: 90,
		},
	]);
	await target.templates.add({
		id: "t-1",
		name: "Push day",
		exercises: [
			{
				exerciseId: "ex-bench",
				sets: [
					{ weightKg: 40, reps: 10, warmup: true },
					{ weightKg: 80, reps: 5, repMin: 4, repMax: 6, targetRir: 2 },
				],
				notes: "seat 4",
			},
			{ exerciseId: "ex-squat", sets: [{ seconds: 60, distanceM: 40 }] },
		],
		program: {
			programId: "p-1",
			programName: "Generic block",
			block: 1,
			week: 4,
			day: "A",
			deload: true,
		},
	});
	await saveSettings(
		{ weightUnit: "lb", restSeconds: 120, lastBackupAt: T0 },
		target,
	);
	// Obviously made-up measurements.
	await target.bodyEntries.bulkAdd([
		{ id: "b-1", date: "2026-10-01", bodyWeightKg: 70.25, waistCm: 80 },
		{ id: "b-2", date: "2026-10-02", bodyWeightKg: 70 },
		{ id: "b-3", date: "2026-10-03", waistCm: 79.5 },
	]);
}

async function wipe(target: WorkoutDB) {
	await Promise.all(BACKUP_STORES.map((store) => target[store].clear()));
}

function parseOrThrow(text: string): Backup {
	const parsed = parseBackup(text);
	if (!parsed.ok) throw new Error(parsed.reason);
	return parsed.backup;
}

function makeFile(changes: Record<string, unknown>): string {
	return JSON.stringify({
		format: BACKUP_FORMAT,
		formatVersion: BACKUP_FORMAT_VERSION,
		schemaVersion: BACKUP_SCHEMA_VERSION,
		exportedAt: T0,
		data: {
			exercises: [],
			workouts: [],
			workoutExercises: [],
			sets: [],
			templates: [],
			settings: [],
			bodyEntries: [],
			exerciseAnimations: [],
		},
		...changes,
	});
}

describe("backup format", () => {
	it("is written at the database's schema version", () => {
		// A schema bump must come with a backup migration (ADR-0011).
		expect(database.verno).toBe(BACKUP_SCHEMA_VERSION);
	});

	it("exports every backed-up store with the envelope", async () => {
		await seedEveryStore(database);
		const backup = await exportBackup(T0 + 5, database);

		expect(backup).toMatchObject({
			format: "workout-tracker-backup",
			formatVersion: 1,
			schemaVersion: 4,
			exportedAt: T0 + 5,
		});
		expect(Object.keys(backup.data).sort()).toEqual([...BACKUP_STORES].sort());
		expect(backup.data.sets).toHaveLength(2);
		expect(backup.data.settings).toEqual([
			{ id: SETTINGS_ID, weightUnit: "lb", restSeconds: 120, lastBackupAt: T0 },
		]);
		expect(backup.data.bodyEntries).toHaveLength(3);
	});
});

describe("restore", () => {
	it("round-trips: export, wipe, restore gives identical data", async () => {
		await seedEveryStore(database);
		const before = await exportBackup(T0, database);
		const file = JSON.stringify(before);

		await wipe(database);
		expect(await database.workouts.count()).toBe(0);
		await restoreBackup(parseOrThrow(file), database);

		const after = await exportBackup(T0, database);
		expect(after).toStrictEqual(before);
	});

	it("replaces what is stored instead of merging", async () => {
		await seedEveryStore(database);
		const backup = parseOrThrow(
			JSON.stringify(await exportBackup(T0, database)),
		);
		await database.exercises.add({
			id: "ex-new",
			name: "Row",
			nameKey: "row",
		});
		await database.workouts.delete("w-done");

		await restoreBackup(backup, database);

		expect(await database.exercises.get("ex-new")).toBeUndefined();
		expect(await database.workouts.get("w-done")).toMatchObject({
			name: "Push",
		});
	});

	it("leaves the data stored before untouched when a write fails", async () => {
		await seedEveryStore(database);
		const before = await exportBackup(T0, database);
		// Skips parseBackup, which would reject the clash, so the write fails
		// after the stores are cleared and some records are added.
		const clashing: Backup = {
			...before,
			data: {
				...before.data,
				exercises: [],
				sets: [
					{ id: "dup", workoutExerciseId: "we-1", order: 0 },
					{ id: "dup", workoutExerciseId: "we-1", order: 1 },
				],
			},
		};

		await expect(restoreBackup(clashing, database)).rejects.toThrow();

		expect(await exportBackup(T0, database)).toStrictEqual(before);
	});

	it("does not touch the rest-timer diagnostics", async () => {
		const timer = {
			id: "timer-1",
			scheduledAt: T0,
			createdAt: T0,
			status: TIMER_STATUS.pending,
		};
		await database.restTimers.add(timer);

		await restoreBackup(parseOrThrow(makeFile({})), database);

		expect(await database.restTimers.toArray()).toEqual([timer]);
	});

	it("previews counts against what is stored, and the active workouts", async () => {
		await seedEveryStore(database);
		const backup = parseOrThrow(
			makeFile({
				data: {
					exercises: [{ id: "e", name: "Row", nameKey: "row" }],
					workouts: [{ id: "w", name: "Pull", startedAt: T0 }],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: "2026-10-05", waistCm: 81 }],
					exerciseAnimations: [],
				},
			}),
		);

		const preview = await previewRestore(backup, database);

		expect(preview.incoming).toEqual({
			exercises: 1,
			workouts: 1,
			workoutExercises: 0,
			sets: 0,
			templates: 0,
			settings: 0,
			bodyEntries: 1,
			exerciseAnimations: 0,
		});
		expect(preview.current).toEqual({
			exercises: 2,
			workouts: 2,
			workoutExercises: 2,
			sets: 2,
			templates: 1,
			settings: 1,
			bodyEntries: 3,
			exerciseAnimations: 0,
		});
		expect(preview.currentActive?.id).toBe("w-active");
		expect(preview.incomingActive?.id).toBe("w");
	});
});

describe("restoring blank notes (ADR-0014)", () => {
	it("drops blank notes so stored data never holds them", () => {
		const parsed = parseBackup(
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [
						{ id: "a", workoutId: "w", exerciseId: "e", order: 0, notes: "" },
						{ id: "b", workoutId: "w", exerciseId: "e", order: 1, notes: "  " },
						{
							id: "c",
							workoutId: "w",
							exerciseId: "e",
							order: 2,
							notes: " hi ",
						},
					],
					sets: [],
					templates: [
						{
							id: "t",
							name: "A",
							exercises: [
								{ exerciseId: "e", sets: [], notes: " \n" },
								{ exerciseId: "f", sets: [], notes: " seat 4 " },
							],
						},
					],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		const { workoutExercises, templates } = parsed.backup.data;
		expect(workoutExercises.map((w) => w.notes)).toEqual([
			undefined,
			undefined,
			"hi",
		]);
		expect(Object.hasOwn(workoutExercises[0] ?? {}, "notes")).toBe(false);
		expect(templates[0]?.exercises.map((e) => e.notes)).toEqual([
			undefined,
			"seat 4",
		]);
		expect(Object.hasOwn(templates[0]?.exercises[0] ?? {}, "notes")).toBe(
			false,
		);
	});
});

describe("instructions in a backup (ADR-0020)", () => {
	/** A backup holding just these exercises. */
	function makeExercisesFile(exercises: unknown[]): string {
		return makeFile({
			data: {
				exercises,
				workouts: [],
				workoutExercises: [],
				sets: [],
				templates: [],
				settings: [],
				bodyEntries: [],
				exerciseAnimations: [],
			},
		});
	}

	it("restores a backup from before instructions unchanged", async () => {
		const exercise = {
			id: "e",
			name: "Row",
			nameKey: "row",
			equipment: "cable",
		};
		await restoreBackup(parseOrThrow(makeExercisesFile([exercise])), database);
		expect(await database.exercises.toArray()).toStrictEqual([exercise]);
	});

	it("trims instructions and drops blank ones, as the form stores them", () => {
		const parsed = parseBackup(
			makeExercisesFile([
				{
					id: "a",
					name: "A",
					nameKey: "a",
					instructions: "  Step one.\nStep two. ",
					instructionsUrl: " https://example.test/a ",
				},
				{
					id: "b",
					name: "B",
					nameKey: "b",
					instructions: " \n ",
					instructionsUrl: "",
				},
			]),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		const [a, b] = parsed.backup.data.exercises;
		expect(a).toMatchObject({
			instructions: "Step one.\nStep two.",
			instructionsUrl: "https://example.test/a",
		});
		expect(b).toStrictEqual({ id: "b", name: "B", nameKey: "b" });
	});

	it("accepts text at the cap, counted after trimming", () => {
		const parsed = parseBackup(
			makeExercisesFile([
				{
					id: "e",
					name: "Row",
					nameKey: "row",
					instructions: ` ${"a".repeat(MAX_INSTRUCTIONS_LENGTH)} `,
				},
			]),
		);
		expect(parsed.ok).toBe(true);
	});

	it.each([
		[
			"text that is not text",
			{ instructions: 42 },
			/instructions must be text/,
		],
		[
			"text over the cap",
			{ instructions: "a".repeat(MAX_INSTRUCTIONS_LENGTH + 1) },
			/instructions must be at most 2,000 characters/,
		],
		[
			"a link that is not text",
			{ instructionsUrl: ["x"] },
			/instructionsUrl must be text/,
		],
		[
			"a script link",
			{ instructionsUrl: "javascript:alert(1)" },
			/instructionsUrl .*http/,
		],
		[
			"a link with no scheme",
			{ instructionsUrl: "example.test/row" },
			/instructionsUrl .*http/,
		],
	])("rejects %s", (_label, fields, reason) => {
		const parsed = parseBackup(
			makeExercisesFile([{ id: "e", name: "Row", nameKey: "row", ...fields }]),
		);
		expect(parsed.ok).toBe(false);
		if (parsed.ok) return;
		expect(parsed.reason).toMatch(/^Exercise record 1: /);
		expect(parsed.reason).toMatch(reason);
	});
});

/** A valid stored animation for an exercise (the 15 joints, one frame). */
function makeAnimation(
	exerciseId: string,
	changes: Record<string, unknown> = {},
): ExerciseAnimation {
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
		frames: [
			Array.from({ length: 30 }, () => 0.5),
			Array.from({ length: 30 }, () => 0.6),
		],
		props: [],
		...changes,
	};
}

function makeAnimationFile(animations: unknown[]): string {
	return makeFile({
		data: {
			exercises: [{ id: "e1", name: "Squat", nameKey: "squat" }],
			workouts: [],
			workoutExercises: [],
			sets: [],
			templates: [],
			settings: [],
			bodyEntries: [],
			exerciseAnimations: animations,
		},
	});
}

function getReason(text: string): string {
	const parsed = parseBackup(text);
	if (parsed.ok) throw new Error("expected the backup to be rejected");
	return parsed.reason;
}

describe("exercise animations in a backup (ADR-0021)", () => {
	it("round-trips an animation through export, parse and restore", async () => {
		await database.exercises.add({
			id: "e1",
			name: "Squat",
			nameKey: "squat",
		});
		const animation = makeAnimation("e1", { layers: "front" });
		await database.exerciseAnimations.add(animation);
		const exported = await exportBackup(T0, database);
		expect(exported.data.exerciseAnimations).toEqual([animation]);

		await wipe(database);
		await restoreBackup(parseOrThrow(JSON.stringify(exported)), database);
		expect(await database.exerciseAnimations.toArray()).toEqual([animation]);
	});

	it("restores with every other store, replacing the animations stored here", async () => {
		await seedEveryStore(database);
		await database.exerciseAnimations.add(makeAnimation("ex-bench"));
		const exported = await exportBackup(T0, database);
		await database.exerciseAnimations.clear();
		await database.exerciseAnimations.add(makeAnimation("ex-squat"));

		await restoreBackup(parseOrThrow(JSON.stringify(exported)), database);
		expect(
			(await database.exerciseAnimations.toArray()).map((a) => a.exerciseId),
		).toEqual(["ex-bench"]);
	});

	it("keeps only the stored fields of a record", () => {
		const backup = parseOrThrow(
			makeAnimationFile([makeAnimation("e1", { method: "mediapipe" })]),
		);
		expect(backup.data.exerciseAnimations).toEqual([makeAnimation("e1")]);
	});

	it("rejects an invalid animation, naming the record and the field", () => {
		expect(
			getReason(makeAnimationFile([makeAnimation("e1", { durationMs: 5 })])),
		).toMatch(/^Exercise animation record 1: durationMs/);
	});

	it("reports the record number of the first bad animation", () => {
		expect(
			getReason(
				makeAnimationFile([
					makeAnimation("e1"),
					makeAnimation("e1", { farSide: "x" }),
				]),
			),
		).toMatch(/^Exercise animation record 2: farSide/);
	});

	it("rejects an animation with no exerciseId", () => {
		const { exerciseId: _id, ...noId } = makeAnimation("e1");
		expect(getReason(makeAnimationFile([noId]))).toBe(
			"Exercise animation record 1: exerciseId must be an id.",
		);
	});

	it("rejects an animation for an exercise not in the backup", () => {
		expect(getReason(makeAnimationFile([makeAnimation("nope")]))).toBe(
			'Exercise animation record 1: exerciseId "nope" is not an exercise in this backup.',
		);
	});

	it("rejects two animations for one exercise", () => {
		expect(
			getReason(makeAnimationFile([makeAnimation("e1"), makeAnimation("e1")])),
		).toBe('Exercise animation record 2: exerciseId "e1" appears twice.');
	});

	it("rejects a backup without the animation list", () => {
		const { exerciseAnimations: _list, ...rest } = JSON.parse(
			makeAnimationFile([]),
		).data;
		expect(getReason(makeFile({ data: rest }))).toBe(
			'The backup has no list of "exerciseAnimations".',
		);
	});

	it("migrates a version-3 backup to an empty animation store", async () => {
		await seedEveryStore(database);
		await database.exerciseAnimations.add(makeAnimation("ex-bench"));
		const current = await exportBackup(T0, database);
		const { exerciseAnimations: _animations, ...v3Data } = current.data;
		const parsed = parseBackup(
			makeFile({ schemaVersion: 3, exportedAt: T0, data: v3Data }),
		);

		expect(parsed).toMatchObject({ ok: true, migratedFrom: 3 });
		if (!parsed.ok) return;
		expect(parsed.backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
		expect(parsed.backup.data.exerciseAnimations).toEqual([]);

		await restoreBackup(parsed.backup, database);
		expect(await database.exerciseAnimations.count()).toBe(0);
		expect((await exportBackup(T0, database)).data).toStrictEqual({
			...v3Data,
			exerciseAnimations: [],
		});
	});
});

describe("restoring an older schema version", () => {
	it("migrates a version-1 backup, which held no training records", async () => {
		await seedEveryStore(database);
		const parsed = parseBackup(
			makeFile({
				schemaVersion: 1,
				data: {
					restTimers: [
						{ id: "x", scheduledAt: T0, createdAt: T0, status: "received" },
					],
				},
			}),
		);

		expect(parsed).toMatchObject({ ok: true, migratedFrom: 1 });
		if (!parsed.ok) return;
		expect(parsed.backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);

		await restoreBackup(parsed.backup, database);
		const after = await exportBackup(T0, database);
		for (const store of BACKUP_STORES) expect(after.data[store]).toEqual([]);
	});

	it("restores a hand-edited warmup: false as a working set (#65)", async () => {
		const parsed = parseBackup(
			makeFile({
				data: {
					exercises: [{ id: "e", name: "Row", nameKey: "row" }],
					workouts: [{ id: "w", name: "Pull", startedAt: T0 }],
					workoutExercises: [
						{ id: "we", workoutId: "w", exerciseId: "e", order: 0 },
					],
					sets: [
						{ id: "s1", workoutExerciseId: "we", order: 0, warmup: false },
						{ id: "s2", workoutExerciseId: "we", order: 1, warmup: true },
					],
					templates: [
						{
							id: "t",
							name: "Pull",
							exercises: [
								{
									exerciseId: "e",
									sets: [{ weightKg: 60, warmup: false }, { warmup: true }],
								},
							],
						},
					],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
		);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		const [first, second] = parsed.backup.data.sets;
		expect(first && "warmup" in first).toBe(false);
		expect(second?.warmup).toBe(true);
		const plan = parsed.backup.data.templates[0]?.exercises[0]?.sets;
		expect(plan).toEqual([{ weightKg: 60 }, { warmup: true }]);
		await restoreBackup(parsed.backup, database);
		const stored = await database.sets.get("s1");
		expect(stored && "warmup" in stored).toBe(false);
	});

	it("restores exercises and planned sets from before measures (ADR-0012)", () => {
		// Written before #63 (schema version 2): no measure, template sets with
		// weight and reps only.
		const parsed = parseBackup(
			makeFile({
				schemaVersion: 2,
				data: {
					exercises: [{ id: "e", name: "Row", nameKey: "row" }],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [
						{
							id: "t",
							name: "Pull",
							exercises: [{ exerciseId: "e", sets: [{ weightKg: 60 }] }],
						},
					],
					settings: [],
				},
			}),
		);

		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.backup.data.exercises).toEqual([
			{ id: "e", name: "Row", nameKey: "row" },
		]);
	});

	it("restores a pre-#72 backup unchanged, with no attributes added", async () => {
		const exercise = { id: "e", name: "Row", nameKey: "row", restSeconds: 90 };
		const parsed = parseBackup(
			makeFile({
				schemaVersion: 4,
				data: {
					exercises: [exercise],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
		);

		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		await restoreBackup(parsed.backup, database);
		expect(await database.exercises.toArray()).toStrictEqual([exercise]);
	});

	it("migrates a version-2 backup, keeping every record and adding an empty body log", async () => {
		await seedEveryStore(database);
		const current = await exportBackup(T0, database);
		// A file as version 2 wrote it: no bodyEntries store.
		const { bodyEntries: _bodyEntries, ...v2Data } = current.data;
		const parsed = parseBackup(
			makeFile({ schemaVersion: 2, exportedAt: T0, data: v2Data }),
		);

		expect(parsed).toMatchObject({ ok: true, migratedFrom: 2 });
		if (!parsed.ok) return;
		expect(parsed.backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);

		// Restore replaces everything: the body log stored here is cleared too.
		await restoreBackup(parsed.backup, database);
		const after = await exportBackup(T0, database);
		expect(after.data).toStrictEqual({ ...v2Data, bodyEntries: [] });
	});

	it("migrates a version-1 backup through every step", () => {
		const parsed = parseBackup(makeFile({ schemaVersion: 1, data: {} }));

		expect(parsed).toMatchObject({ ok: true, migratedFrom: 1 });
		if (!parsed.ok) return;
		expect(parsed.backup.data.bodyEntries).toEqual([]);
	});

	it("rejects a version with no migration clearly", () => {
		expect(parseBackup(makeFile({ schemaVersion: 0 }))).toEqual({
			ok: false,
			reason: "This backup's version is not valid.",
		});
	});
});

/** A file whose only template has one planned set, `set`. */
function makeTemplateSetFile(set: Record<string, unknown>): string {
	return makeFile({
		data: {
			exercises: [],
			workouts: [],
			workoutExercises: [],
			sets: [],
			templates: [
				{ id: "t", name: "A", exercises: [{ exerciseId: "e", sets: [set] }] },
			],
			settings: [],
			bodyEntries: [],
			exerciseAnimations: [],
		},
	});
}

/** A file whose only workout set is `set`'s fields on a valid set. */
function makeWorkoutSetFile(set: Record<string, unknown>): string {
	return makeFile({
		data: {
			exercises: [],
			workouts: [],
			workoutExercises: [],
			sets: [{ id: "s", workoutExerciseId: "we", order: 0, ...set }],
			templates: [],
			settings: [],
			bodyEntries: [],
			exerciseAnimations: [],
		},
	});
}

describe("planned targets in a backup (ADR-0014)", () => {
	it("restore sets and planned sets from before #69, which have none", () => {
		const parsed = parseBackup(makeTemplateSetFile({ weightKg: 60, reps: 5 }));
		expect(parsed.ok).toBe(true);
	});

	it("accept the largest range and RIR the app can write", () => {
		expect(
			parseBackup(makeWorkoutSetFile({ repMin: 1, repMax: 999, targetRir: 99 }))
				.ok,
		).toBe(true);
	});

	it("accept a single-number range and a target RIR of 0", () => {
		expect(
			parseBackup(makeWorkoutSetFile({ repMin: 8, repMax: 8, targetRir: 0 }))
				.ok,
		).toBe(true);
	});

	it.each([
		[
			"a template set's range with its ends swapped",
			makeTemplateSetFile({ repMin: 8, repMax: 6 }),
			/Template record 1: exercises item 1: sets item 1: repMin must not be more than repMax/,
		],
		[
			"a template set's range with one end",
			makeTemplateSetFile({ repMin: 6 }),
			/sets item 1: repMin and repMax must be given together/,
		],
		[
			"a template set's negative target RIR",
			makeTemplateSetFile({ targetRir: -1 }),
			/sets item 1: targetRir must be a whole number, 0 to 99/,
		],
		[
			"a workout set's range with its ends swapped",
			makeWorkoutSetFile({ repMin: 10, repMax: 8 }),
			/Set record 1: repMin must not be more than repMax/,
		],
		[
			"a workout set's fractional rep range",
			makeWorkoutSetFile({ repMin: 6.5, repMax: 8 }),
			/Set record 1: repMin must be a whole number, 1 to 999/,
		],
		[
			"a workout set's range with one end",
			makeWorkoutSetFile({ repMax: 8 }),
			/Set record 1: repMin and repMax must be given together/,
		],
		[
			"a workout set's target RIR that is not a number",
			makeWorkoutSetFile({ targetRir: "2" }),
			/Set record 1: targetRir must be a whole number, 0 to 99/,
		],
		[
			"a workout set's range of 0",
			makeWorkoutSetFile({ repMin: 0, repMax: 0 }),
			/Set record 1: repMin must be a whole number, 1 to 999/,
		],
		[
			"a template set's rep range above the cap",
			makeTemplateSetFile({ repMin: 6, repMax: 1000 }),
			/sets item 1: repMax must be a whole number, 1 to 999/,
		],
		[
			"a workout set's target RIR above the cap",
			makeWorkoutSetFile({ targetRir: 100 }),
			/Set record 1: targetRir must be a whole number, 0 to 99/,
		],
	])("reject %s", (_name, text, reason) => {
		const parsed = parseBackup(text);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.reason).toMatch(reason);
	});
});

/** A file whose only workout is a valid one with `changes`. */
function makeWorkoutFile(changes: Record<string, unknown>): string {
	return makeFile({
		data: {
			exercises: [],
			workouts: [{ id: "w", name: "Push", startedAt: T0, ...changes }],
			workoutExercises: [],
			sets: [],
			templates: [],
			settings: [],
			bodyEntries: [],
			exerciseAnimations: [],
		},
	});
}

/** A file whose only template is a valid one with `changes`. */
function makeTemplateFile(changes: Record<string, unknown>): string {
	return makeFile({
		data: {
			exercises: [],
			workouts: [],
			workoutExercises: [],
			sets: [],
			templates: [{ id: "t", name: "A", exercises: [], ...changes }],
			settings: [],
			bodyEntries: [],
			exerciseAnimations: [],
		},
	});
}

const LINK = { programId: "p", programName: "Block", block: 1, week: 2 };

describe("workout sources and program links in a backup (ADR-0018)", () => {
	it("restore workouts and templates from before #74, which have none", () => {
		expect(parseBackup(makeWorkoutFile({})).ok).toBe(true);
		expect(parseBackup(makeTemplateFile({})).ok).toBe(true);
	});

	it("accept a source without a program, and a link without day or deload", () => {
		expect(
			parseBackup(
				makeWorkoutFile({ source: { templateId: "t", templateName: "A" } }),
			).ok,
		).toBe(true);
		expect(parseBackup(makeTemplateFile({ program: LINK })).ok).toBe(true);
	});

	it("keeps unknown keys inside a source and its program as stored", () => {
		const source = {
			templateId: "t",
			templateName: "A",
			extra: 1,
			program: { ...LINK, note: "x" },
		};
		const parsed = parseBackup(makeWorkoutFile({ source }));
		expect(parsed.ok).toBe(true);
		if (parsed.ok)
			expect(parsed.backup.data.workouts[0]?.source).toEqual(source);
	});

	it.each([
		[
			"a source that is not an object",
			makeWorkoutFile({ source: "t" }),
			/Workout record 1: source: must be an object/,
		],
		[
			"a source with no template id",
			makeWorkoutFile({ source: { templateName: "A" } }),
			/Workout record 1: source: templateId must be an id/,
		],
		[
			"a source's program with week 0",
			makeWorkoutFile({
				source: {
					templateId: "t",
					templateName: "A",
					program: { ...LINK, week: 0 },
				},
			}),
			/Workout record 1: source: program: week must be a whole number, 1 or more/,
		],
		[
			"a source that is null",
			makeWorkoutFile({ source: null }),
			/Workout record 1: source: must be an object/,
		],
		[
			"a source's program with no program name",
			makeWorkoutFile({
				source: {
					templateId: "t",
					templateName: "A",
					program: { programId: "p", block: 1, week: 2 },
				},
			}),
			/Workout record 1: source: program: programName must be/,
		],
		[
			"a source's program with a fractional block",
			makeWorkoutFile({
				source: {
					templateId: "t",
					templateName: "A",
					program: { ...LINK, block: 1.5 },
				},
			}),
			/Workout record 1: source: program: block must be a whole number, 1 or more/,
		],
		[
			"a source's program with block 0",
			makeWorkoutFile({
				source: {
					templateId: "t",
					templateName: "A",
					program: { ...LINK, block: 0 },
				},
			}),
			/Workout record 1: source: program: block must be a whole number, 1 or more/,
		],
		[
			"a template's program with no program name",
			makeTemplateFile({ program: { programId: "p", block: 1, week: 2 } }),
			/Template record 1: program: programName must be/,
		],
		[
			"a template's program with a fractional block",
			makeTemplateFile({ program: { ...LINK, block: 1.5 } }),
			/Template record 1: program: block must be a whole number, 1 or more/,
		],
		[
			"a template's program with no program id",
			makeTemplateFile({ program: { ...LINK, programId: "" } }),
			/Template record 1: program: programId must be an id/,
		],
		[
			"a template's program whose deload is not a flag",
			makeTemplateFile({ program: { ...LINK, deload: "yes" } }),
			/Template record 1: program: deload must be true or false/,
		],
	])("reject %s", (_name, text, reason) => {
		const parsed = parseBackup(text);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.reason).toMatch(reason);
	});
});

describe("parseBackup rejects", () => {
	it.each([
		["text that is not JSON", "not json {", /not JSON/],
		[
			"other JSON",
			JSON.stringify({ hello: 1 }),
			/not a workout-tracker backup/,
		],
		[
			"a newer schema version",
			makeFile({ schemaVersion: BACKUP_SCHEMA_VERSION + 1 }),
			/newer version of the app \(data version 5; this app reads up to 4\)/,
		],
		[
			"a newer file format",
			makeFile({ formatVersion: BACKUP_FORMAT_VERSION + 1 }),
			/newer version of the app \(file format 2/,
		],
		[
			"missing versions",
			makeFile({ schemaVersion: "2" }),
			/does not say which version/,
		],
		["no export time", makeFile({ exportedAt: null }), /when it was made/],
		[
			"a missing store",
			makeFile({ data: { exercises: [] } }),
			/no list of "workouts"/,
		],
		[
			"a record whose id is not a string",
			makeFile({
				data: {
					exercises: [{ id: 7, name: "Row", nameKey: "row" }],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
				},
			}),
			/Exercise record 1: id must be an id/,
		],
		[
			"a record missing a required field",
			makeFile({
				data: {
					exercises: [],
					workouts: [{ id: "w", name: "Push" }],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
				},
			}),
			/Workout record 1: startedAt must be a number/,
		],
		[
			"a template set of the wrong shape",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [
						{
							id: "t",
							name: "A",
							exercises: [{ exerciseId: "e", sets: [{ reps: "5" }] }],
						},
					],
					settings: [],
				},
			}),
			/Template record 1: exercises item 1: sets item 1: reps must be a number/,
		],
		[
			"an unknown exercise measure",
			makeFile({
				data: {
					exercises: [
						{ id: "e", name: "Row", nameKey: "row", measure: "calories" },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
				},
			}),
			/Exercise record 1: measure must be "weight-reps" or "reps" or "seconds" or "distance" or "time-distance"/,
		],
		[
			"an unknown muscle group",
			makeFile({
				data: {
					exercises: [
						{
							id: "e",
							name: "Row",
							nameKey: "row",
							primaryMuscles: ["lats", "wings"],
						},
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: primaryMuscles item 2 must be "chest" or /,
		],
		[
			"secondary muscles that are not a list",
			makeFile({
				data: {
					exercises: [
						{
							id: "e",
							name: "Row",
							nameKey: "row",
							secondaryMuscles: "biceps",
						},
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: secondaryMuscles must be a list/,
		],
		[
			"a muscle repeated in one list",
			makeFile({
				data: {
					exercises: [
						{
							id: "e",
							name: "Row",
							nameKey: "row",
							primaryMuscles: ["lats", "chest", "lats"],
						},
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: primaryMuscles lists "lats" more than once/,
		],
		[
			"a muscle repeated in the secondary list",
			makeFile({
				data: {
					exercises: [
						{
							id: "e",
							name: "Row",
							nameKey: "row",
							secondaryMuscles: ["biceps", "biceps"],
						},
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: secondaryMuscles lists "biceps" more than once/,
		],
		[
			"a muscle in both the primary and secondary lists",
			makeFile({
				data: {
					exercises: [
						{
							id: "e",
							name: "Row",
							nameKey: "row",
							primaryMuscles: ["lats"],
							secondaryMuscles: ["biceps", "lats"],
						},
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: "lats" is in both primaryMuscles and secondaryMuscles/,
		],
		[
			"an empty primary muscle list",
			makeFile({
				data: {
					exercises: [
						{ id: "e", name: "Row", nameKey: "row", primaryMuscles: [] },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: primaryMuscles must not be empty/,
		],
		[
			"an empty secondary muscle list",
			makeFile({
				data: {
					exercises: [
						{ id: "e", name: "Row", nameKey: "row", secondaryMuscles: [] },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: secondaryMuscles must not be empty/,
		],
		[
			"an unknown movement pattern",
			makeFile({
				data: {
					exercises: [
						{ id: "e", name: "Row", nameKey: "row", movementPattern: "push" },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: movementPattern must be "squat" or /,
		],
		[
			"an unknown exercise category",
			makeFile({
				data: {
					exercises: [
						{ id: "e", name: "Row", nameKey: "row", category: "cardio" },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: category must be "strength" or /,
		],
		[
			"unknown equipment",
			makeFile({
				data: {
					exercises: [
						{ id: "e", name: "Row", nameKey: "row", equipment: "kettlebell" },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Exercise record 1: equipment must be "barbell" or /,
		],
		[
			"a template set's seconds that are not a number",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [
						{
							id: "t",
							name: "A",
							exercises: [{ exerciseId: "e", sets: [{ seconds: "60" }] }],
						},
					],
					settings: [],
				},
			}),
			/Template record 1: exercises item 1: sets item 1: seconds must be a number/,
		],
		[
			"a set's warm-up mark that is not true or false",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [{ id: "s", workoutExerciseId: "we", order: 0, warmup: "yes" }],
					templates: [],
					settings: [],
				},
			}),
			/Set record 1: warmup must be true or false/,
		],
		[
			"a template set's warm-up mark that is not true or false",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [
						{
							id: "t",
							name: "A",
							exercises: [{ exerciseId: "e", sets: [{ warmup: 1 }] }],
						},
					],
					settings: [],
				},
			}),
			/Template record 1: exercises item 1: sets item 1: warmup must be true or false/,
		],
		[
			"template exercise notes that are not text (ADR-0014)",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [
						{
							id: "t",
							name: "A",
							exercises: [{ exerciseId: "e", sets: [], notes: 4 }],
						},
					],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Template record 1: exercises item 1: notes must be text/,
		],
		[
			"workout exercise notes that are not text (ADR-0014)",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [
						{
							id: "we",
							workoutId: "w",
							exerciseId: "e",
							order: 0,
							notes: null,
						},
					],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/Workout exercise record 1: notes must be text/,
		],
		[
			"an unknown weight unit",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [{ id: "app", weightUnit: "st", restSeconds: 90 }],
				},
			}),
			/Settings record 1: weightUnit must be "kg" or "lb"/,
		],
		[
			"a repeated id",
			makeFile({
				data: {
					exercises: [],
					workouts: [
						{ id: "w", name: "A", startedAt: T0 },
						{ id: "w", name: "B", startedAt: T0 },
					],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
				},
			}),
			/Workout record 2: id "w" appears twice/,
		],
		[
			"a body log entry with a time instead of a day",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: T0, bodyWeightKg: 70 }],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: date must be a day \(YYYY-MM-DD\)/,
		],
		[
			"a body log measurement that is not a number",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: "2026-10-01", waistCm: "80" }],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: waistCm must be a number/,
		],
		[
			"a body log entry with no measurement",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: "2026-10-01" }],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: .*at least one measurement/,
		],
		[
			"a negative body weight",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: "2026-10-01", bodyWeightKg: -5 }],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: bodyWeightKg must be/,
		],
		[
			"a zero waist",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [
						{ id: "b", date: "2026-10-01", waistCm: 0, bodyWeightKg: 70 },
					],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: waistCm must be/,
		],
		[
			"an absurd body weight",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: "2026-10-01", bodyWeightKg: 1001 }],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: bodyWeightKg must be/,
		],
		[
			"an absurd waist",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [{ id: "b", date: "2026-10-01", waistCm: 5000 }],
					exerciseAnimations: [],
				},
			}),
			/Body log entry record 1: waistCm must be/,
		],
		[
			"two body log entries for the same day",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [
						{ id: "a", date: "2026-10-01", bodyWeightKg: 70 },
						{ id: "b", date: "2026-10-01", waistCm: 80 },
					],
					exerciseAnimations: [],
				},
			}),
			/Two body log entries are for the same day \(2026-10-01\)/,
		],
		[
			"a current-version backup without the body log",
			makeFile({
				data: {
					exercises: [],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
				},
			}),
			/no list of "bodyEntries"/,
		],
		[
			"two exercises with the same name",
			makeFile({
				data: {
					exercises: [
						{ id: "a", name: "Row", nameKey: "row" },
						{ id: "b", name: "row", nameKey: "row" },
					],
					workouts: [],
					workoutExercises: [],
					sets: [],
					templates: [],
					settings: [],
					bodyEntries: [],
					exerciseAnimations: [],
				},
			}),
			/same name/,
		],
	])("%s", (_name, text, reason) => {
		const parsed = parseBackup(text);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.reason).toMatch(reason);
	});
});

describe("recordLastBackup", () => {
	it("records the time, keeping the other settings", async () => {
		await saveSettings({ weightUnit: "lb" }, database);
		await recordLastBackup(T0, database);

		expect(await findSettings(database)).toMatchObject({
			weightUnit: "lb",
			lastBackupAt: T0,
		});
	});

	it("keeps a later backup time already recorded", async () => {
		await recordLastBackup(T0 + HOUR_MS, database);
		await recordLastBackup(T0, database);

		expect((await findSettings(database)).lastBackupAt).toBe(T0 + HOUR_MS);
	});
});
