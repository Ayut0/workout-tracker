import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { normalizeExerciseName, WorkoutDB } from "./index";
import {
	importInstructions,
	planInstructionsImport,
} from "./instructionsImport";
import type { Exercise, InstructionsEntry } from "./types";

let database: WorkoutDB;

beforeEach(async () => {
	database = new WorkoutDB(`test-${crypto.randomUUID()}`);
	await database.open();
});

afterEach(async () => {
	await database.delete();
});

async function addExercise(fields: Partial<Exercise> & { name: string }) {
	const exercise: Exercise = {
		id: crypto.randomUUID(),
		nameKey: normalizeExerciseName(fields.name),
		...fields,
	};
	await database.exercises.add(exercise);
	return exercise;
}

function buildEntry(exercise: string): InstructionsEntry {
	return {
		exercise,
		info: {
			instructions: "Shipped text.",
			instructionsUrl: "https://example.com/how",
		},
	};
}

describe("importInstructions", () => {
	it("fills a matched exercise, ignoring case and spacing", async () => {
		const hang = await addExercise({ name: "Dead Hang", measure: "seconds" });

		const result = await importInstructions(
			[buildEntry("  dead   HANG ")],
			database,
		);

		expect(result).toEqual({ exercisesUpdated: 1, unmatched: [] });
		expect(await database.exercises.get(hang.id)).toEqual({
			...hang,
			instructions: "Shipped text.",
			instructionsUrl: "https://example.com/how",
		});
	});

	it("never overwrites what the lifter wrote, field by field", async () => {
		const own = await addExercise({
			name: "Squat",
			instructions: "My cue.",
		});

		const plan = await planInstructionsImport([buildEntry("Squat")], database);
		expect(plan.matched[0]?.filledFields).toEqual(["instructionsUrl"]);
		await importInstructions([buildEntry("Squat")], database);

		expect(await database.exercises.get(own.id)).toEqual({
			...own,
			instructionsUrl: "https://example.com/how",
		});
	});

	it("changes nothing the second time", async () => {
		await addExercise({ name: "Squat" });
		await importInstructions([buildEntry("Squat")], database);
		const after = await database.exercises.toArray();

		const plan = await planInstructionsImport([buildEntry("Squat")], database);
		expect(plan.matched[0]?.filledFields).toEqual([]);
		const result = await importInstructions([buildEntry("Squat")], database);

		expect(result.exercisesUpdated).toBe(0);
		expect(await database.exercises.toArray()).toEqual(after);
	});

	it("fills an archived exercise and keeps it archived", async () => {
		const squat = await addExercise({ name: "Squat", archivedAt: 5 });

		const plan = await planInstructionsImport([buildEntry("Squat")], database);
		await importInstructions([buildEntry("Squat")], database);

		expect(plan.matched[0]?.archived).toBe(true);
		expect((await database.exercises.get(squat.id))?.archivedAt).toBe(5);
	});

	it("skips and lists names not in the library, creating nothing", async () => {
		const result = await importInstructions(
			[buildEntry("Zercher Squat"), buildEntry("Sled Push")],
			database,
		);

		expect(result).toEqual({
			exercisesUpdated: 0,
			unmatched: ["Zercher Squat", "Sled Push"],
		});
		expect(await database.exercises.count()).toBe(0);
	});

	it("only plans, without writing", async () => {
		const squat = await addExercise({ name: "Squat" });

		const plan = await planInstructionsImport([buildEntry("Squat")], database);

		expect(plan).toEqual({
			matched: [
				{
					exerciseId: squat.id,
					exerciseName: "Squat",
					archived: false,
					filledFields: ["instructions", "instructionsUrl"],
				},
			],
			unmatched: [],
		});
		expect(await database.exercises.get(squat.id)).toEqual(squat);
	});
});
