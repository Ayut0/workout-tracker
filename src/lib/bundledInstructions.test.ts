import { describe, expect, it } from "vitest";
import { parseAnimationFile } from "../db/animationFormat";
import { normalizeExerciseName } from "../db/index";
import { parseInstructionsFile } from "../db/instructionsFormat";
import { parseStarterExercises } from "../db/starterExercises";
import { readBundledAnimations } from "./bundledAnimations";
import { readBundledInstructions } from "./bundledInstructions";
import { readBundledStarterExercises } from "./bundledStarterExercises";
import { findExercisePhotos } from "./exercisePhotos";

/** Any steady activity, so there is no one movement to show. */
const NO_PICTURE_OR_LINK = ["Easy Cardio"];

async function readShippedEntries() {
	const parsed = parseInstructionsFile(await readBundledInstructions());
	if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
	return parsed.entries;
}

describe("readBundledInstructions", () => {
	it("returns a valid file with the 48 shipped exercises", async () => {
		expect(await readShippedEntries()).toHaveLength(48);
	});

	it("links a video for exactly the starter exercises with no animation or photos", async () => {
		const animations = parseAnimationFile(await readBundledAnimations());
		if (!animations.ok) throw new Error(animations.errors.join("\n"));
		const animated = new Set(
			animations.entries.map((entry) => normalizeExerciseName(entry.exercise)),
		);
		const withoutPicture = parseStarterExercises(
			await readBundledStarterExercises(),
		)
			.map((exercise) => exercise.name)
			.filter(
				(name) =>
					!animated.has(normalizeExerciseName(name)) &&
					findExercisePhotos(name) === undefined &&
					!NO_PICTURE_OR_LINK.includes(name),
			);
		const linked = (await readShippedEntries())
			.filter((entry) => entry.info.instructionsUrl !== undefined)
			.map((entry) => entry.exercise);
		expect(linked.sort()).toEqual(withoutPicture.sort());
	});

	it("links each exercise to its own YouTube video", async () => {
		const urls = (await readShippedEntries()).flatMap(
			(entry) => entry.info.instructionsUrl ?? [],
		);
		for (const url of urls) {
			expect(url).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
		}
		expect(new Set(urls).size).toBe(urls.length);
	});
});
