import { describe, expect, it } from "vitest";
import block1 from "../../programs/block-1.json?raw";
import animations from "../assets/exercise-animations.json?raw";
import instructions from "../assets/exercise-instructions.json?raw";
import { parseAnimationFile } from "./animationFormat";
import { normalizeExerciseName } from "./index";
import { parseInstructionsFile } from "./instructionsFormat";
import { parseProgram } from "./programFormat";

function readShippedEntries() {
	const parsed = parseInstructionsFile(instructions);
	if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
	return parsed.entries;
}

function readProgramNames(): string[] {
	const parsed = parseProgram(block1);
	if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
	const names = parsed.program.blocks.flatMap((block) =>
		block.weeks.flatMap((week) =>
			week.days.flatMap((day) =>
				day.exercises.map((exercise) => exercise.name),
			),
		),
	);
	return [...new Set(names)];
}

describe("the shipped instructions file", () => {
	it("covers exactly the block 1 exercises", () => {
		// A renamed program exercise would otherwise be skipped silently.
		const shipped = readShippedEntries().map((entry) => entry.exercise);
		expect([...shipped].sort()).toEqual(readProgramNames().sort());
	});

	it("repeats no exercise the animation file already explains", () => {
		const parsed = parseAnimationFile(animations);
		if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
		const animated = new Set(
			parsed.entries.map((entry) => normalizeExerciseName(entry.exercise)),
		);
		const repeated = readShippedEntries().filter((entry) =>
			animated.has(normalizeExerciseName(entry.exercise)),
		);
		expect(repeated).toEqual([]);
	});

	it("ships no links", () => {
		const links = readShippedEntries().filter(
			(entry) => entry.info.instructionsUrl !== undefined,
		);
		expect(links).toEqual([]);
	});
});
