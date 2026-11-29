import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import sample from "../../fixtures/animation-sample.json?raw";
import { parseAnimationFile } from "./animationFormat";
import { importAnimations, planAnimationImport } from "./animationImport";
import { normalizeExerciseName, WorkoutDB } from "./index";
import type { AnimationEntry, AnimationInfo, Exercise } from "./types";

let database: WorkoutDB;

beforeEach(async () => {
	database = new WorkoutDB(`test-${crypto.randomUUID()}`);
	await database.open();
});

afterEach(async () => {
	await database.delete();
});

function readSampleEntry(): AnimationEntry {
	const parsed = parseAnimationFile(sample);
	if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
	const [entry] = parsed.entries;
	if (!entry) throw new Error("expected an entry");
	return entry;
}

/** The sample animation under another name and info. */
function buildEntry(exercise: string, info?: AnimationInfo): AnimationEntry {
	const { animation } = readSampleEntry();
	return { exercise, animation, ...(info ? { info } : {}) };
}

async function addExercise(fields: Partial<Exercise> & { name: string }) {
	const exercise: Exercise = {
		id: crypto.randomUUID(),
		nameKey: normalizeExerciseName(fields.name),
		...fields,
	};
	await database.exercises.add(exercise);
	return exercise;
}

async function readExercise(id: string): Promise<Exercise> {
	const exercise = await database.exercises.get(id);
	if (!exercise) throw new Error("expected an exercise");
	return exercise;
}

describe("importAnimations", () => {
	it("saves the animation for a matched exercise", async () => {
		const squat = await addExercise({ name: "Squat" });
		const result = await importAnimations([buildEntry("Squat")], database);

		expect(result).toEqual({
			animationsSaved: 1,
			exercisesUpdated: 0,
			unmatched: [],
		});
		const saved = await database.exerciseAnimations.get(squat.id);
		expect(saved?.exerciseId).toBe(squat.id);
		expect(saved?.frames).toEqual(readSampleEntry().animation.frames);
	});

	it("matches ignoring case and spacing", async () => {
		const squat = await addExercise({ name: "Back Squat" });
		await importAnimations([buildEntry("  back   SQUAT ")], database);
		expect(await database.exerciseAnimations.get(squat.id)).toBeDefined();
	});

	it("matches an archived exercise and keeps it archived", async () => {
		const squat = await addExercise({ name: "Squat", archivedAt: 5 });
		const plan = await planAnimationImport([buildEntry("Squat")], database);
		expect(plan.matched[0]?.archived).toBe(true);

		await importAnimations([buildEntry("Squat")], database);
		expect(await database.exerciseAnimations.get(squat.id)).toBeDefined();
		expect((await readExercise(squat.id)).archivedAt).toBe(5);
	});

	it("leaves the same data when imported twice", async () => {
		const squat = await addExercise({ name: "Squat" });
		const entries = [
			buildEntry("Squat", {
				instructions: "Sit back.",
				primaryMuscles: ["quads"],
			}),
		];
		const first = await planAnimationImport(entries, database);
		expect(first.matched[0]?.replacesAnimation).toBe(false);
		expect(first.matched[0]?.filledFields).toEqual([
			"primaryMuscles",
			"instructions",
		]);

		await importAnimations(entries, database);
		const afterFirst = await readExercise(squat.id);
		const animationAfterFirst = await database.exerciseAnimations.get(squat.id);

		const second = await planAnimationImport(entries, database);
		expect(second.matched[0]?.filledFields).toEqual([]);
		expect(second.matched[0]?.replacesAnimation).toBe(true);
		const result = await importAnimations(entries, database);

		expect(result.exercisesUpdated).toBe(0);
		expect(await database.exerciseAnimations.count()).toBe(1);
		expect(await readExercise(squat.id)).toEqual(afterFirst);
		expect(await database.exerciseAnimations.get(squat.id)).toEqual(
			animationAfterFirst,
		);
	});

	it("fills empty fields", async () => {
		const squat = await addExercise({ name: "Squat" });
		const result = await importAnimations(
			[
				buildEntry("Squat", {
					instructions: "Sit back.",
					instructionsUrl: "https://example.com/squat",
					primaryMuscles: ["quads"],
					secondaryMuscles: ["glutes", "hamstrings"],
					movementPattern: "squat",
					category: "strength",
					equipment: "barbell",
				}),
			],
			database,
		);
		expect(result.exercisesUpdated).toBe(1);
		const exercise = await readExercise(squat.id);
		expect(exercise.instructions).toBe("Sit back.");
		expect(exercise.instructionsUrl).toBe("https://example.com/squat");
		expect(exercise.primaryMuscles).toEqual(["quads"]);
		expect(exercise.secondaryMuscles).toEqual(["glutes", "hamstrings"]);
		expect(exercise.movementPattern).toBe("squat");
		expect(exercise.category).toBe("strength");
		expect(exercise.equipment).toBe("barbell");
	});

	it("does not overwrite instructions that are set", async () => {
		const squat = await addExercise({ name: "Squat", instructions: "Mine." });
		await importAnimations(
			[buildEntry("Squat", { instructions: "Theirs." })],
			database,
		);
		expect((await readExercise(squat.id)).instructions).toBe("Mine.");
	});

	it("does not overwrite primary muscles that are set", async () => {
		const squat = await addExercise({
			name: "Squat",
			primaryMuscles: ["glutes"],
		});
		const entries = [buildEntry("Squat", { primaryMuscles: ["quads"] })];
		const plan = await planAnimationImport(entries, database);
		expect(plan.matched[0]?.filledFields).toEqual([]);
		await importAnimations(entries, database);
		expect((await readExercise(squat.id)).primaryMuscles).toEqual(["glutes"]);
	});

	it("does not overwrite equipment that is set", async () => {
		const squat = await addExercise({ name: "Squat", equipment: "dumbbell" });
		await importAnimations(
			[buildEntry("Squat", { equipment: "barbell" })],
			database,
		);
		expect((await readExercise(squat.id)).equipment).toBe("dumbbell");
	});

	it("drops a secondary muscle that is also a primary one", async () => {
		const squat = await addExercise({
			name: "Squat",
			primaryMuscles: ["quads"],
		});
		const entries = [
			buildEntry("Squat", { secondaryMuscles: ["quads", "glutes"] }),
		];
		const plan = await planAnimationImport(entries, database);
		expect(plan.matched[0]?.filledFields).toEqual(["secondaryMuscles"]);
		await importAnimations(entries, database);
		expect((await readExercise(squat.id)).secondaryMuscles).toEqual(["glutes"]);
	});

	it("leaves secondary muscles that are set alone when the file gives some", async () => {
		const squat = await addExercise({
			name: "Squat",
			secondaryMuscles: ["calves"],
		});
		const entries = [buildEntry("Squat", { secondaryMuscles: ["glutes"] })];
		const plan = await planAnimationImport(entries, database);
		expect(plan.matched[0]?.filledFields).toEqual([]);
		await importAnimations(entries, database);
		expect((await readExercise(squat.id)).secondaryMuscles).toEqual(["calves"]);
	});

	it("stores no secondary field when none is left after the overlap", async () => {
		const squat = await addExercise({
			name: "Squat",
			primaryMuscles: ["quads"],
		});
		const entries = [buildEntry("Squat", { secondaryMuscles: ["quads"] })];
		const plan = await planAnimationImport(entries, database);
		expect(plan.matched[0]?.filledFields).toEqual([]);
		await importAnimations(entries, database);
		expect("secondaryMuscles" in (await readExercise(squat.id))).toBe(false);
	});

	it("leaves a muscle out of the filled primary when it is already secondary", async () => {
		const squat = await addExercise({
			name: "Squat",
			secondaryMuscles: ["glutes"],
		});
		const entries = [
			buildEntry("Squat", { primaryMuscles: ["quads", "glutes"] }),
		];
		const plan = await planAnimationImport(entries, database);
		expect(plan.matched[0]?.filledFields).toEqual(["primaryMuscles"]);
		await importAnimations(entries, database);
		const exercise = await readExercise(squat.id);
		expect(exercise.primaryMuscles).toEqual(["quads"]);
		expect(exercise.secondaryMuscles).toEqual(["glutes"]);
	});

	it("leaves primary unset when all the file gives is already secondary", async () => {
		const squat = await addExercise({
			name: "Squat",
			secondaryMuscles: ["glutes"],
		});
		const entries = [buildEntry("Squat", { primaryMuscles: ["glutes"] })];
		const plan = await planAnimationImport(entries, database);
		expect(plan.matched[0]?.filledFields).toEqual([]);
		await importAnimations(entries, database);
		expect("primaryMuscles" in (await readExercise(squat.id))).toBe(false);
	});

	it("lists unmatched names in file order and creates nothing", async () => {
		await addExercise({ name: "Squat" });
		const entries = [
			buildEntry("Zercher Squat"),
			buildEntry("Squat"),
			buildEntry("Archer Push-up"),
		];
		const plan = await planAnimationImport(entries, database);
		expect(plan.unmatched).toEqual(["Zercher Squat", "Archer Push-up"]);

		const result = await importAnimations(entries, database);
		expect(result.unmatched).toEqual(["Zercher Squat", "Archer Push-up"]);
		expect(result.animationsSaved).toBe(1);
		expect(await database.exercises.count()).toBe(1);
	});

	it("writes nothing when a write fails part way", async () => {
		const squat = await addExercise({ name: "Squat" });
		const row = await addExercise({ name: "Row" });
		database.exercises.hook("updating", () => {
			throw new Error("forced failure");
		});
		await expect(
			importAnimations(
				[
					buildEntry("Squat", { equipment: "barbell" }),
					buildEntry("Row", { equipment: "barbell" }),
				],
				database,
			),
		).rejects.toThrow();

		expect(await database.exerciseAnimations.count()).toBe(0);
		expect((await readExercise(squat.id)).equipment).toBeUndefined();
		expect((await readExercise(row.id)).equipment).toBeUndefined();
	});
});
