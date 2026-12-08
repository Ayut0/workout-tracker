import { describe, expect, it } from "vitest";
import block1 from "../../programs/block-1.json?raw";
import { normalizeExerciseName } from "../db/index";
import { parseProgram } from "../db/programFormat";
import { EXERCISE_PHOTO_IDS, findExercisePhotos } from "./exercisePhotos";

/**
 * Keeps the hand-made photo table (ADR-0025) in step with the program it
 * covers and with the JPGs in `public/`. The glob is lazy: only its keys are
 * read, so no image is loaded.
 */
const photoFiles = Object.keys(
	import.meta.glob("../../public/exercise-photos/**/*"),
).map((path) => path.replace("../../public", ""));

function readBlock1Names(): Set<string> {
	const parsed = parseProgram(block1);
	if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
	return new Set(
		parsed.program.blocks.flatMap((block) =>
			block.weeks.flatMap((week) =>
				week.days.flatMap((day) =>
					day.exercises.map((exercise) => exercise.name),
				),
			),
		),
	);
}

const tableNames = Object.keys(EXERCISE_PHOTO_IDS);

describe("findExercisePhotos", () => {
	it("returns both photos of a matched exercise", () => {
		expect(findExercisePhotos("Bench Press (Barbell)")).toEqual([
			"/exercise-photos/Barbell_Bench_Press_-_Medium_Grip/0.jpg",
			"/exercise-photos/Barbell_Bench_Press_-_Medium_Grip/1.jpg",
		]);
	});

	it("ignores case and extra spaces", () => {
		expect(findExercisePhotos("  bench   PRESS (barbell) ")).toEqual(
			findExercisePhotos("Bench Press (Barbell)"),
		);
	});

	it.each(["Wall Slide", "Bench Press", "", "constructor", "__proto__"])(
		"returns nothing for %j, which is not in the table",
		(name) => {
			expect(findExercisePhotos(name)).toBeUndefined();
		},
	);
});

describe("the photo table", () => {
	it("names only block-1 exercises", () => {
		const names = readBlock1Names();
		expect(tableNames.filter((name) => !names.has(name))).toEqual([]);
	});

	it("has no two names that normalize to the same key", () => {
		const keys = new Set(tableNames.map(normalizeExerciseName));
		expect(keys.size).toBe(tableNames.length);
	});

	it("has exactly the files it refers to", () => {
		const referenced = new Set(
			tableNames.flatMap((name) => findExercisePhotos(name) ?? []),
		);
		expect([...referenced].sort()).toEqual([...photoFiles].sort());
	});
});
