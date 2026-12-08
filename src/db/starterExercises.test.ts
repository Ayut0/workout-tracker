import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { normalizeExerciseName, WorkoutDB } from "./index";
import {
	addStarterExercises,
	parseStarterExercises,
	planStarterImport,
} from "./starterExercises";
import type { Exercise, StarterExercise } from "./types";

let database: WorkoutDB;

beforeEach(async () => {
	database = new WorkoutDB(`test-${crypto.randomUUID()}`);
	await database.open();
});

afterEach(async () => {
	await database.delete();
});

function buildFile(exercises: unknown, fields: object = {}): string {
	return JSON.stringify({
		format: "workout-tracker-starter-exercises",
		formatVersion: 1,
		exercises,
		...fields,
	});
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

const STARTERS: StarterExercise[] = [
	{ name: "Squat (Barbell)", measure: "weight-reps" },
	{ name: "Side Plank", measure: "seconds" },
	{ name: "Inverted Row", measure: "reps" },
];

describe("parseStarterExercises", () => {
	it("returns the exercises in file order", () => {
		expect(parseStarterExercises(buildFile(STARTERS))).toEqual(STARTERS);
	});

	it.each([
		["text that is not JSON", "{"],
		["another format", buildFile(STARTERS, { format: "other" })],
		["another version", buildFile(STARTERS, { formatVersion: 2 })],
		["no exercise list", buildFile("Squat")],
		["a blank name", buildFile([{ name: " ", measure: "reps" }])],
		["an unknown measure", buildFile([{ name: "Squat", measure: "kg" }])],
		[
			"a name twice, ignoring case and spacing",
			buildFile([
				{ name: "Side Plank", measure: "seconds" },
				{ name: "side  plank", measure: "seconds" },
			]),
		],
	])("throws on %s", (_label, text) => {
		expect(() => parseStarterExercises(text)).toThrow();
	});
});

describe("planStarterImport", () => {
	it("adds every exercise to an empty library", async () => {
		const plan = await planStarterImport(STARTERS, database);
		expect(plan).toEqual({ toAdd: STARTERS, alreadyInLibrary: [] });
	});

	it("lists exercises the library already has, archived included, by their library name", async () => {
		await addExercise({ name: "squat (barbell)" });
		await addExercise({ name: "Inverted  Row", archivedAt: 1 });

		const plan = await planStarterImport(STARTERS, database);

		expect(plan.toAdd).toEqual([{ name: "Side Plank", measure: "seconds" }]);
		expect(plan.alreadyInLibrary).toEqual(["squat (barbell)", "Inverted  Row"]);
	});

	it("writes nothing", async () => {
		await planStarterImport(STARTERS, database);
		expect(await database.exercises.count()).toBe(0);
	});
});

describe("addStarterExercises", () => {
	it("creates each exercise with its measure; weight-reps is stored as no field", async () => {
		const result = await addStarterExercises(STARTERS, database);

		expect(result).toEqual({ added: 3, alreadyInLibrary: 0 });
		const stored = await database.exercises.orderBy("nameKey").toArray();
		expect(
			stored.map(({ name, nameKey, measure }) => ({ name, nameKey, measure })),
		).toEqual([
			{ name: "Inverted Row", nameKey: "inverted row", measure: "reps" },
			{ name: "Side Plank", nameKey: "side plank", measure: "seconds" },
			{
				name: "Squat (Barbell)",
				nameKey: "squat (barbell)",
				measure: undefined,
			},
		]);
	});

	it("leaves exercises the library has untouched and does not restore archived ones", async () => {
		const squat = await addExercise({
			name: "Squat (Barbell)",
			measure: "reps",
			restSeconds: 90,
		});
		const row = await addExercise({ name: "Inverted Row", archivedAt: 5 });

		const result = await addStarterExercises(STARTERS, database);

		expect(result).toEqual({ added: 1, alreadyInLibrary: 2 });
		expect(await database.exercises.get(squat.id)).toEqual(squat);
		expect(await database.exercises.get(row.id)).toEqual(row);
		expect(await database.exercises.count()).toBe(3);
	});

	it("adds nothing the second time", async () => {
		await addStarterExercises(STARTERS, database);
		const again = await addStarterExercises(STARTERS, database);

		expect(again).toEqual({ added: 0, alreadyInLibrary: 3 });
		expect(await database.exercises.count()).toBe(3);
	});
});
