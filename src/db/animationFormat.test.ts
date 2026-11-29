import { describe, expect, it } from "vitest";
import sample from "../../fixtures/animation-sample.json?raw";
import {
	checkAnimation,
	findAnimationFileSizeProblem,
	parseAnimationFile,
} from "./animationFormat";
import {
	ANIMATION_FORMAT,
	ANIMATION_FORMAT_VERSION,
	ANIMATION_JOINTS,
	ANIMATION_LIMITS,
	MAX_PROGRAM_ERRORS,
} from "./constants";
import { MAX_INSTRUCTIONS_LENGTH } from "./instructions";

/** The real animation file, when this machine has it (it is git-ignored). */
const realFiles = import.meta.glob(
	"../../fixtures/private/exercise-animations.json",
	{
		query: "?raw",
		import: "default",
		eager: true,
	},
);
const realFile = Object.values(realFiles)[0];

/** A valid entry; `changes` replace its fields. */
function makeEntry(changes: Record<string, unknown> = {}) {
	return {
		exercise: "Squat",
		durationMs: 2000,
		box: [0.8, 1],
		ground: 0.9,
		joints: [...ANIMATION_JOINTS],
		farSide: "r",
		frames: [
			Array.from({ length: 30 }, () => 0.5),
			Array.from({ length: 30 }, () => 0.6),
		],
		props: [],
		...changes,
	};
}

function makeFile(
	animations: unknown[],
	changes: Record<string, unknown> = {},
) {
	return JSON.stringify({
		format: ANIMATION_FORMAT,
		formatVersion: ANIMATION_FORMAT_VERSION,
		animations,
		...changes,
	});
}

/** The errors of a file that must fail. */
function getErrors(text: string): string[] {
	const result = parseAnimationFile(text);
	if (result.ok) throw new Error("expected the file to be rejected");
	return result.errors;
}

function getEntryErrors(changes: Record<string, unknown>): string[] {
	return getErrors(makeFile([makeEntry(changes)]));
}

describe("parseAnimationFile", () => {
	it("accepts the sample fixture", () => {
		const result = parseAnimationFile(sample);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.entries.map((entry) => entry.exercise)).toEqual([
			"Sample Squat",
			"Sample Row",
		]);
		expect(result.entries[0]?.animation.frames).toHaveLength(4);
		expect(result.entries[0]?.info?.primaryMuscles).toEqual(["quads"]);
	});

	it.skipIf(typeof realFile !== "string")("accepts the real file", () => {
		const result = parseAnimationFile(String(realFile));
		if (!result.ok) throw new Error(result.errors.join("\n"));
		expect(result.entries).toHaveLength(14);
	});

	it("passes on the parser's message for a syntax error", () => {
		const [error] = getErrors("{not json");
		expect(error).toMatch(/not valid JSON/);
	});

	it("rejects a file that is not an object", () => {
		expect(getErrors("[]")[0]).toMatch(/one JSON object/);
	});

	it("rejects a wrong format", () => {
		expect(getErrors(makeFile([makeEntry()], { format: "other" }))).toEqual([
			`format: must be "${ANIMATION_FORMAT}".`,
		]);
	});

	it("rejects a version that is not a whole number", () => {
		expect(
			getErrors(makeFile([makeEntry()], { formatVersion: 1.5 }))[0],
		).toMatch(/^formatVersion: must be a whole number/);
	});

	it("tells the lifter to update the app for a newer version", () => {
		const [error] = getErrors(makeFile([makeEntry()], { formatVersion: 2 }));
		expect(error).toMatch(/formatVersion: 2 is newer than this app reads/);
		expect(error).toMatch(/Update the app/);
	});

	it("rejects an empty or missing animation list", () => {
		expect(getErrors(makeFile([]))[0]).toBe("animations: must not be empty.");
		expect(getErrors(makeFile([], { animations: undefined }))[0]).toBe(
			"animations: must be a list.",
		);
	});

	it("rejects more animations than the limit", () => {
		const entries = Array.from(
			{ length: ANIMATION_LIMITS.maxAnimations + 1 },
			() => makeEntry(),
		);
		expect(getErrors(makeFile(entries))[0]).toMatch(
			/^animations: has 201 items/,
		);
	});

	it("rejects a blank or too long exercise name", () => {
		expect(getEntryErrors({ exercise: "  " })[0]).toMatch(
			/^animations\[0\]\.exercise: must be a non-empty exercise name/,
		);
		expect(getEntryErrors({ exercise: "x".repeat(101) })[0]).toMatch(
			/^animations\[0\]\.exercise: must be at most 100 characters/,
		);
	});

	it("rejects names that differ only by case and spacing, naming the first", () => {
		const errors = getErrors(
			makeFile([
				makeEntry({ exercise: "Bench  Press" }),
				makeEntry({ exercise: " bench press" }),
			]),
		);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toMatch(
			/^animations\[1\]\.exercise: .*"Bench Press".*animations\[0\]/,
		);
	});

	it("rejects a missing joint", () => {
		const joints = ANIMATION_JOINTS.slice(0, 14);
		const errors = getEntryErrors({ joints });
		expect(errors[0]).toMatch(/^animations\[0\]\.joints: .*"rToe"/);
		// The frames still hold 15 joints' worth of numbers, which is right:
		// a broken joints list must not add a wrong frame-width error.
		expect(errors).toHaveLength(1);
	});

	it("rejects a repeated joint", () => {
		const joints = [...ANIMATION_JOINTS.slice(0, 14), "nose"];
		expect(getEntryErrors({ joints }).join("\n")).toMatch(
			/joints\[14\]: .*twice/,
		);
	});

	it("rejects an unknown joint", () => {
		const joints = [...ANIMATION_JOINTS.slice(0, 14), "tail"];
		expect(getEntryErrors({ joints }).join("\n")).toMatch(
			/joints\[14\]: .*"tail"/,
		);
	});

	it("accepts the joints in any order", () => {
		const joints = [...ANIMATION_JOINTS].reverse();
		expect(parseAnimationFile(makeFile([makeEntry({ joints })])).ok).toBe(true);
	});

	it("rejects a frame with the wrong number of values", () => {
		const frames = [Array(30).fill(0.5), Array(28).fill(0.5)];
		expect(getEntryErrors({ frames })).toEqual([
			"animations[0].frames[1]: must hold 30 numbers (an x and a y for each of 15 joints), not 28.",
		]);
	});

	it("rejects NaN and text in a frame", () => {
		const bad = Array(30).fill(0.5);
		bad[3] = "0.5";
		const worse = Array(30).fill(0.5);
		worse[4] = null; // JSON has no NaN; a non-finite value arrives as null
		const errors = getEntryErrors({ frames: [bad, worse] });
		expect(errors).toEqual([
			"animations[0].frames[0][3]: must be a finite number.",
			"animations[0].frames[1][4]: must be a finite number.",
		]);
	});

	it("rejects too few or too many frames", () => {
		expect(getEntryErrors({ frames: [Array(30).fill(0)] })[0]).toMatch(
			/^animations\[0\]\.frames: has 1 items; at least 2/,
		);
		expect(
			getEntryErrors({ frames: Array(121).fill(Array(30).fill(0)) })[0],
		).toMatch(/^animations\[0\]\.frames: has 121 items; at most 120/);
	});

	it("rejects a box out of range", () => {
		expect(getEntryErrors({ box: [0, 1] })[0]).toMatch(
			/^animations\[0\]\.box\[0\]: /,
		);
		expect(getEntryErrors({ box: [0.5, 1.5] })[0]).toMatch(
			/^animations\[0\]\.box\[1\]: /,
		);
		expect(getEntryErrors({ box: [0.5] })[0]).toMatch(
			/^animations\[0\]\.box: must be 2 numbers/,
		);
	});

	it("rejects a ground that is not a number", () => {
		expect(getEntryErrors({ ground: "low" })[0]).toBe(
			"animations[0].ground: must be a finite number.",
		);
	});

	it("rejects a duration out of range", () => {
		expect(getEntryErrors({ durationMs: 50 })[0]).toMatch(
			/durationMs: must be a whole number, 100 or more/,
		);
		expect(getEntryErrors({ durationMs: 60_001 })[0]).toMatch(
			/durationMs: must be at most 60000/,
		);
		expect(getEntryErrors({ durationMs: 1000.5 })[0]).toMatch(
			/durationMs: must be a whole number/,
		);
	});

	it("rejects a bad farSide and layers", () => {
		expect(getEntryErrors({ farSide: "x" })[0]).toMatch(
			/farSide: must be one of "l", "r"/,
		);
		expect(getEntryErrors({ layers: "back" })[0]).toMatch(
			/layers: must be "front"/,
		);
		expect(
			parseAnimationFile(makeFile([makeEntry({ layers: "front" })])).ok,
		).toBe(true);
	});

	it("rejects an unknown prop type", () => {
		expect(getEntryErrors({ props: [{ type: "sofa" }] })[0]).toMatch(
			/^animations\[0\]\.props\[0\]\.type: must be one of "bar", "bench"/,
		);
	});

	it("rejects a bad hand, at, side and bellUp", () => {
		const errors = getEntryErrors({
			props: [
				{ type: "kettlebell", hand: "x", at: "top", side: "m", bellUp: "yes" },
			],
		});
		expect(errors.map((error) => error.split(":")[0])).toEqual([
			"animations[0].props[0].hand",
			"animations[0].props[0].at",
			"animations[0].props[0].side",
			"animations[0].props[0].bellUp",
		]);
	});

	it("rejects a cable with no anchor", () => {
		expect(getEntryErrors({ props: [{ type: "cable" }] })[0]).toBe(
			"animations[0].props[0].anchor: a cable needs an anchor, 2 numbers.",
		);
	});

	it("rejects an environment prop with no rect", () => {
		for (const type of ["bench", "wall", "pad", "post"]) {
			expect(getEntryErrors({ props: [{ type }] })[0]).toBe(
				`animations[0].props[0].rect: a ${type} needs a rect, 4 numbers.`,
			);
		}
	});

	it("rejects a side roller with no side", () => {
		expect(getEntryErrors({ props: [{ type: "roller", at: "side" }] })[0]).toBe(
			"animations[0].props[0].side: a roller at the side needs a side, l or r.",
		);
	});

	it("rejects an unknown prop field", () => {
		expect(getEntryErrors({ props: [{ type: "bar", color: "red" }] })[0]).toBe(
			"animations[0].props[0].color: unknown field. Allowed here: type, anchor, hand, bellUp, at, side, rect.",
		);
	});

	it("rejects an unknown entry field, listing the allowed ones", () => {
		const [error] = getEntryErrors({ colour: "red" });
		expect(error).toMatch(
			/^animations\[0\]\.colour: unknown field\. Allowed here: exercise, durationMs/,
		);
		expect(error).toMatch(/method, adjust, polish, info\.$/);
	});

	it("drops method, adjust and polish", () => {
		const result = parseAnimationFile(
			makeFile([
				makeEntry({ method: "mediapipe", adjust: { a: 1 }, polish: [1] }),
			]),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(Object.keys(result.entries[0] ?? {}).sort()).toEqual([
			"animation",
			"exercise",
		]);
		const animation = result.entries[0]?.animation ?? {};
		expect(animation).not.toHaveProperty("method");
		expect(animation).not.toHaveProperty("polish");
		expect(animation).not.toHaveProperty("adjust");
	});

	it("rejects an unknown muscle", () => {
		expect(getEntryErrors({ info: { primaryMuscles: ["wings"] } })[0]).toMatch(
			/^animations\[0\]\.info\.primaryMuscles\[0\]: must be one of "chest"/,
		);
	});

	it("rejects a muscle in both lists and a repeated muscle", () => {
		const errors = getEntryErrors({
			info: {
				primaryMuscles: ["chest", "chest"],
				secondaryMuscles: ["chest", "abs"],
			},
		});
		expect(errors.join("\n")).toMatch(/primaryMuscles\[1\]: .*twice/);
		expect(errors.join("\n")).toMatch(/secondaryMuscles\[0\]: .*both/);
	});

	it("rejects an unknown pattern, category and equipment", () => {
		const errors = getEntryErrors({
			info: { movementPattern: "x", category: "y", equipment: "z" },
		});
		expect(errors.map((error) => error.split(":")[0])).toEqual([
			"animations[0].info.movementPattern",
			"animations[0].info.category",
			"animations[0].info.equipment",
		]);
	});

	it("rejects instructions over the limit", () => {
		const [error] = getEntryErrors({
			info: { instructions: "x".repeat(MAX_INSTRUCTIONS_LENGTH + 1) },
		});
		expect(error).toMatch(
			/^animations\[0\]\.info\.instructions: must be at most 2000 characters/,
		);
	});

	it("rejects a javascript: link", () => {
		const [error] = getEntryErrors({
			info: { instructionsUrl: "javascript:alert(1)" },
		});
		expect(error).toMatch(/^animations\[0\]\.info\.instructionsUrl: .*http/);
	});

	it("rejects an unknown info field, listing the allowed ones", () => {
		expect(getEntryErrors({ info: { tips: "x" } })[0]).toMatch(
			/^animations\[0\]\.info\.tips: unknown field\. Allowed here: instructions, instructionsUrl, primaryMuscles/,
		);
	});

	it("stores tidied info and drops blank text", () => {
		const result = parseAnimationFile(
			makeFile([
				makeEntry({
					exercise: "  Squat   (Barbell) ",
					info: {
						instructions: "  Sit back.  ",
						instructionsUrl: "  https://example.com/squat ",
						primaryMuscles: ["quads"],
					},
				}),
				makeEntry({
					exercise: "Row",
					info: { instructions: "   ", instructionsUrl: "" },
				}),
			]),
		);
		if (!result.ok) throw new Error(result.errors.join("\n"));
		expect(result.entries[0]?.exercise).toBe("Squat (Barbell)");
		expect(result.entries[0]?.info).toEqual({
			instructions: "Sit back.",
			instructionsUrl: "https://example.com/squat",
			primaryMuscles: ["quads"],
		});
		expect(result.entries[1]?.info).toBeUndefined();
	});

	it("reports every problem with its path, then caps them", () => {
		const entries = [
			makeEntry(),
			makeEntry({ exercise: "B" }),
			makeEntry({ exercise: "C" }),
		];
		const bad = Array(30).fill(0.5);
		bad[0] = "x";
		entries.push(
			makeEntry({
				exercise: "D",
				frames: [Array(30).fill(0.5), Array(30).fill(0.5), Array(2).fill(0)],
				box: [2, 1],
			}),
		);
		const errors = getErrors(makeFile(entries));
		expect(errors).toEqual([
			expect.stringMatching(/^animations\[3\]\.box\[0\]: /),
			expect.stringMatching(/^animations\[3\]\.frames\[2\]: /),
		]);

		const many = Array.from({ length: 30 }, (_, i) =>
			makeEntry({ exercise: `E${i}`, farSide: "x" }),
		);
		const capped = getErrors(makeFile(many));
		expect(capped).toHaveLength(MAX_PROGRAM_ERRORS + 1);
		expect(capped.at(-1)).toBe("…and 10 more problems.");
	});
});

describe("checkAnimation", () => {
	it("returns no problems for a stored-shape animation", () => {
		const { exercise: _name, ...stored } = makeEntry();
		expect(checkAnimation(stored, "animation")).toEqual([]);
	});

	it("does not reject fields beyond the render fields", () => {
		const { exercise: _name, ...stored } = makeEntry();
		expect(checkAnimation({ ...stored, exerciseId: "e1" }, "record")).toEqual(
			[],
		);
	});

	it("prefixes problems with the given path", () => {
		const { exercise: _name, ...stored } = makeEntry({ farSide: "x" });
		expect(checkAnimation(stored, "animations[2]")[0]).toMatch(
			/^animations\[2\]\.farSide: /,
		);
	});
});

describe("findAnimationFileSizeProblem", () => {
	it("accepts a file at the limit and names the limit above it", () => {
		const limit = ANIMATION_LIMITS.maxFileBytes;
		expect(findAnimationFileSizeProblem(limit)).toBeUndefined();
		expect(findAnimationFileSizeProblem(limit + 1)).toContain("2 MB");
	});
});
