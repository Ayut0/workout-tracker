import {
	ANIMATION_ENTRY_KEYS,
	ANIMATION_ENVIRONMENT_PROPS,
	ANIMATION_FILE_KEYS,
	ANIMATION_FORMAT,
	ANIMATION_FORMAT_VERSION,
	ANIMATION_INFO_KEYS,
	ANIMATION_JOINTS,
	ANIMATION_LIMITS,
	ANIMATION_PROP_KEYS,
	ANIMATION_PROP_TYPES,
	EQUIPMENT,
	EXERCISE_CATEGORIES,
	MOVEMENT_PATTERNS,
	MUSCLE_GROUPS,
} from "./constants";
import { normalizeExerciseName, tidyExerciseName } from "./index";
import {
	checkInstructionsUrl,
	MAX_INSTRUCTIONS_LENGTH,
	tidyInstructions,
} from "./instructions";
import {
	addProblem,
	capProblems,
	checkCount,
	checkLength,
	checkUnknownKeys,
	isObject,
	isText,
	joinIndexPath,
	joinPath,
	readNonEmptyList,
	readObject,
} from "./programFormat";
import type {
	AnimationEntry,
	AnimationInfo,
	AnimationJoint,
	AnimationParseResult,
	AnimationProp,
	ExerciseAnimation,
	MuscleGroup,
} from "./types";

/**
 * Reading an animation file: pictogram animations for exercises, written by
 * a tool outside the app. Pure: writes nothing. Like a program file, every
 * problem is reported with its JSON path.
 */

type RenderData = Omit<ExerciseAnimation, "exerciseId">;

/** The option that equals `value`, typed as the option; undefined if none. */
function findOption<T extends string>(
	options: readonly T[],
	value: unknown,
): T | undefined {
	return options.find((option) => option === value);
}

function listOptions(options: readonly string[]): string {
	return options.map((option) => `"${option}"`).join(", ");
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

/** A list of `count` finite numbers at `path`, or undefined after reporting. */
function readNumbers(
	problems: string[],
	path: string,
	value: unknown,
	count: number,
): number[] | undefined {
	if (!Array.isArray(value) || value.length !== count) {
		addProblem(problems, path, `must be ${count} numbers.`);
		return undefined;
	}
	let valid = true;
	const numbers: number[] = [];
	value.forEach((item, i) => {
		if (isFiniteNumber(item)) {
			numbers.push(item);
		} else {
			valid = false;
			addProblem(problems, joinIndexPath(path, i), "must be a finite number.");
		}
	});
	return valid ? numbers : undefined;
}

function readPair(
	problems: string[],
	path: string,
	value: unknown,
): [number, number] | undefined {
	const [a, b] = readNumbers(problems, path, value, 2) ?? [];
	return a !== undefined && b !== undefined ? [a, b] : undefined;
}

function readRect(
	problems: string[],
	path: string,
	value: unknown,
): [number, number, number, number] | undefined {
	const [a, b, c, d] = readNumbers(problems, path, value, 4) ?? [];
	return a !== undefined &&
		b !== undefined &&
		c !== undefined &&
		d !== undefined
		? [a, b, c, d]
		: undefined;
}

/** Reports a value that is not one of `options` (when given at all). */
function readChoice<T extends string>(
	problems: string[],
	path: string,
	value: unknown,
	options: readonly T[],
): T | undefined {
	const found = findOption(options, value);
	if (found === undefined) {
		addProblem(problems, path, `must be one of ${listOptions(options)}.`);
	}
	return found;
}

/** Each of the 15 joints exactly once, in any order. */
function readJoints(
	problems: string[],
	path: string,
	value: unknown,
): AnimationJoint[] | undefined {
	if (!Array.isArray(value)) {
		addProblem(problems, path, "must be a list.");
		return undefined;
	}
	const joints: AnimationJoint[] = [];
	let valid = true;
	value.forEach((item, i) => {
		const itemPath = joinIndexPath(path, i);
		const joint = findOption(ANIMATION_JOINTS, item);
		if (joint === undefined) {
			valid = false;
			addProblem(
				problems,
				itemPath,
				`unknown joint ${JSON.stringify(item)}. Allowed: ${listOptions(ANIMATION_JOINTS)}.`,
			);
		} else if (joints.includes(joint)) {
			valid = false;
			addProblem(problems, itemPath, `"${joint}" is listed twice.`);
		} else {
			joints.push(joint);
		}
	});
	const missing = ANIMATION_JOINTS.filter((joint) => !joints.includes(joint));
	if (missing.length > 0) {
		valid = false;
		addProblem(
			problems,
			path,
			`must hold each of the ${ANIMATION_JOINTS.length} joints once; missing ${listOptions(missing)}.`,
		);
	}
	return valid ? joints : undefined;
}

/** Between `min` and `max` frames, each `width` finite numbers. */
function readFrames(
	problems: string[],
	path: string,
	value: unknown,
	width: number,
): number[][] | undefined {
	if (!Array.isArray(value)) {
		addProblem(problems, path, "must be a list.");
		return undefined;
	}
	const { minFrames, maxFrames } = ANIMATION_LIMITS;
	if (value.length < minFrames || value.length > maxFrames) {
		const limit =
			value.length < minFrames
				? `at least ${minFrames} are needed`
				: `at most ${maxFrames} are allowed`;
		addProblem(problems, path, `has ${value.length} items; ${limit}.`);
		return undefined;
	}
	const frames: number[][] = [];
	let valid = true;
	value.forEach((item, f) => {
		const framePath = joinIndexPath(path, f);
		if (!Array.isArray(item)) {
			valid = false;
			addProblem(problems, framePath, "must be a list of numbers.");
			return;
		}
		if (item.length !== width) {
			valid = false;
			addProblem(
				problems,
				framePath,
				`must hold ${width} numbers (an x and a y for each of ${width / 2} joints), not ${item.length}.`,
			);
			return;
		}
		const numbers: number[] = [];
		item.forEach((number, n) => {
			if (isFiniteNumber(number)) {
				numbers.push(number);
			} else {
				valid = false;
				addProblem(
					problems,
					joinIndexPath(framePath, n),
					"must be a finite number.",
				);
			}
		});
		frames.push(numbers);
	});
	return valid ? frames : undefined;
}

function readBox(
	problems: string[],
	path: string,
	value: unknown,
): [number, number] | undefined {
	const box = readPair(problems, path, value);
	if (!box) return undefined;
	let valid = true;
	box.forEach((side, i) => {
		if (side <= 0 || side > 1) {
			valid = false;
			addProblem(
				problems,
				joinIndexPath(path, i),
				"must be more than 0 and at most 1.",
			);
		}
	});
	return valid ? box : undefined;
}

/** Checks one prop; undefined after reporting what is wrong with it. */
function readProp(
	problems: string[],
	path: string,
	value: unknown,
): AnimationProp | undefined {
	const raw = readObject(problems, path, value);
	if (!raw) return undefined;
	checkUnknownKeys(problems, path, raw, ANIMATION_PROP_KEYS);
	const type = readChoice(
		problems,
		joinPath(path, "type"),
		raw.type,
		ANIMATION_PROP_TYPES,
	);
	if (type === undefined) return undefined;
	const before = problems.length;
	const prop: AnimationProp = { type };

	if (raw.hand !== undefined) {
		const hand = readChoice(problems, joinPath(path, "hand"), raw.hand, [
			"l",
			"r",
			"both",
		]);
		if (hand !== undefined) prop.hand = hand;
	}
	if (raw.at !== undefined) {
		const at = readChoice(problems, joinPath(path, "at"), raw.at, [
			"knees",
			"side",
		]);
		if (at !== undefined) prop.at = at;
	}
	if (raw.side !== undefined) {
		const side = readChoice(problems, joinPath(path, "side"), raw.side, [
			"l",
			"r",
		]);
		if (side !== undefined) prop.side = side;
	}
	if (raw.bellUp !== undefined) {
		if (typeof raw.bellUp === "boolean") {
			prop.bellUp = raw.bellUp;
		} else {
			addProblem(problems, joinPath(path, "bellUp"), "must be true or false.");
		}
	}
	if (raw.anchor !== undefined) {
		const anchor = readPair(problems, joinPath(path, "anchor"), raw.anchor);
		if (anchor) prop.anchor = anchor;
	} else if (type === "cable") {
		addProblem(
			problems,
			joinPath(path, "anchor"),
			"a cable needs an anchor, 2 numbers.",
		);
	}
	if (raw.rect !== undefined) {
		const rect = readRect(problems, joinPath(path, "rect"), raw.rect);
		if (rect) prop.rect = rect;
	} else if (ANIMATION_ENVIRONMENT_PROPS.some((env) => env === type)) {
		addProblem(
			problems,
			joinPath(path, "rect"),
			`a ${type} needs a rect, 4 numbers.`,
		);
	}
	if (type === "roller" && prop.at === "side" && raw.side === undefined) {
		addProblem(
			problems,
			joinPath(path, "side"),
			"a roller at the side needs a side, l or r.",
		);
	}
	return problems.length === before ? prop : undefined;
}

/**
 * Reads the render fields of an animation. Fields it does not know are left
 * alone (a backup record also carries its exerciseId); only a prop's are
 * rejected. Undefined after reporting what is wrong.
 */
function readAnimation(
	problems: string[],
	path: string,
	value: unknown,
): RenderData | undefined {
	const raw = readObject(problems, path, value);
	if (!raw) return undefined;
	const before = problems.length;

	const durationPath = joinPath(path, "durationMs");
	const durationOk = checkCount(
		problems,
		durationPath,
		raw.durationMs,
		ANIMATION_LIMITS.minDurationMs,
		ANIMATION_LIMITS.maxDurationMs,
	);
	const box = readBox(problems, joinPath(path, "box"), raw.box);
	let ground: number | undefined;
	if (isFiniteNumber(raw.ground)) {
		ground = raw.ground;
	} else {
		addProblem(problems, joinPath(path, "ground"), "must be a finite number.");
	}
	const joints = readJoints(problems, joinPath(path, "joints"), raw.joints);
	const farSide = readChoice(problems, joinPath(path, "farSide"), raw.farSide, [
		"l",
		"r",
	]);
	// A valid joints list always holds every joint once, so the width comes
	// from the vocabulary: a broken joints list must not change it.
	const frames = readFrames(
		problems,
		joinPath(path, "frames"),
		raw.frames,
		ANIMATION_JOINTS.length * 2,
	);

	const propsPath = joinPath(path, "props");
	const props: AnimationProp[] = [];
	if (Array.isArray(raw.props)) {
		raw.props.forEach((item, p) => {
			const prop = readProp(problems, joinIndexPath(propsPath, p), item);
			if (prop) props.push(prop);
		});
	} else {
		addProblem(problems, propsPath, "must be a list.");
	}

	let layers: "front" | undefined;
	if (raw.layers === "front") {
		layers = "front";
	} else if (raw.layers !== undefined) {
		addProblem(
			problems,
			joinPath(path, "layers"),
			'must be "front" when given.',
		);
	}

	if (
		problems.length > before ||
		!durationOk ||
		typeof raw.durationMs !== "number" ||
		!box ||
		ground === undefined ||
		!joints ||
		!farSide ||
		!frames
	) {
		return undefined;
	}
	const animation: RenderData = {
		durationMs: raw.durationMs,
		box,
		ground,
		joints,
		farSide,
		frames,
		props,
	};
	if (layers) animation.layers = layers;
	return animation;
}

/**
 * Reads one animation in its stored shape: its render fields, without
 * `exercise` and `info`. `animation` holds only the stored fields (stray ones
 * are dropped) and is missing when `problems` is not empty. Shared with the
 * backup check, whose records also carry an exerciseId.
 */
export function readStoredAnimation(
	value: unknown,
	path: string,
): { problems: string[]; animation?: RenderData } {
	const problems: string[] = [];
	const animation = readAnimation(problems, path, value);
	return problems.length === 0 && animation
		? { problems, animation }
		: { problems };
}

/** The problems with one animation in its stored shape; empty when it can be drawn. */
export function checkAnimation(value: unknown, path: string): string[] {
	return readStoredAnimation(value, path).problems;
}

/** A list of muscles with no repeats, none of them in `other`. */
function readMuscles(
	problems: string[],
	path: string,
	value: unknown,
	other: readonly MuscleGroup[],
	otherName: string,
): MuscleGroup[] | undefined {
	if (!Array.isArray(value)) {
		addProblem(problems, path, "must be a list.");
		return undefined;
	}
	const muscles: MuscleGroup[] = [];
	value.forEach((item, i) => {
		const itemPath = joinIndexPath(path, i);
		const muscle = readChoice(problems, itemPath, item, MUSCLE_GROUPS);
		if (muscle === undefined) return;
		if (muscles.includes(muscle)) {
			addProblem(problems, itemPath, `"${muscle}" is listed twice.`);
		} else if (other.includes(muscle)) {
			addProblem(
				problems,
				itemPath,
				`"${muscle}" is also in ${otherName}; a muscle is primary or secondary, not both.`,
			);
		} else {
			muscles.push(muscle);
		}
	});
	return muscles;
}

/** What the file states about the exercise; undefined when it states nothing. */
function readInfo(
	problems: string[],
	path: string,
	value: unknown,
): AnimationInfo | undefined {
	const raw = readObject(problems, path, value);
	if (!raw) return undefined;
	checkUnknownKeys(problems, path, raw, ANIMATION_INFO_KEYS);
	const info: AnimationInfo = {};

	const primaryPath = joinPath(path, "primaryMuscles");
	const primary =
		raw.primaryMuscles === undefined
			? []
			: (readMuscles(problems, primaryPath, raw.primaryMuscles, [], "") ?? []);
	if (primary.length > 0) info.primaryMuscles = primary;
	if (raw.secondaryMuscles !== undefined) {
		const secondary = readMuscles(
			problems,
			joinPath(path, "secondaryMuscles"),
			raw.secondaryMuscles,
			primary,
			"primaryMuscles",
		);
		if (secondary && secondary.length > 0) info.secondaryMuscles = secondary;
	}
	if (raw.movementPattern !== undefined) {
		const movementPattern = readChoice(
			problems,
			joinPath(path, "movementPattern"),
			raw.movementPattern,
			MOVEMENT_PATTERNS,
		);
		if (movementPattern !== undefined) info.movementPattern = movementPattern;
	}
	if (raw.category !== undefined) {
		const category = readChoice(
			problems,
			joinPath(path, "category"),
			raw.category,
			EXERCISE_CATEGORIES,
		);
		if (category !== undefined) info.category = category;
	}
	if (raw.equipment !== undefined) {
		const equipment = readChoice(
			problems,
			joinPath(path, "equipment"),
			raw.equipment,
			EQUIPMENT,
		);
		if (equipment !== undefined) info.equipment = equipment;
	}
	if (raw.instructions !== undefined) {
		const instructionsPath = joinPath(path, "instructions");
		if (typeof raw.instructions === "string") {
			const text = tidyInstructions(raw.instructions);
			if (text !== undefined) {
				checkLength(problems, instructionsPath, text, MAX_INSTRUCTIONS_LENGTH);
				info.instructions = text;
			}
		} else {
			addProblem(problems, instructionsPath, "must be text.");
		}
	}
	if (raw.instructionsUrl !== undefined) {
		const urlPath = joinPath(path, "instructionsUrl");
		if (typeof raw.instructionsUrl === "string") {
			const url = tidyInstructions(raw.instructionsUrl);
			if (url !== undefined) {
				const problem = checkInstructionsUrl(url);
				if (problem === undefined) {
					info.instructionsUrl = url;
				} else {
					addProblem(problems, urlPath, problem);
				}
			}
		} else {
			addProblem(problems, urlPath, "must be text.");
		}
	}
	return Object.keys(info).length > 0 ? info : undefined;
}

/** The names seen so far, by normalized name, with where each was given. */
type SeenNames = Map<string, { name: string; path: string }>;

function readEntry(
	problems: string[],
	path: string,
	value: unknown,
	seen: SeenNames,
): AnimationEntry | undefined {
	const raw = readObject(problems, path, value);
	if (!raw) return undefined;
	checkUnknownKeys(problems, path, raw, ANIMATION_ENTRY_KEYS);
	const before = problems.length;

	let exercise: string | undefined;
	const namePath = joinPath(path, "exercise");
	if (isText(raw.exercise)) {
		exercise = tidyExerciseName(raw.exercise);
		checkLength(problems, namePath, exercise, ANIMATION_LIMITS.maxNameLength);
		const key = normalizeExerciseName(exercise);
		const first = seen.get(key);
		if (first) {
			addProblem(
				problems,
				namePath,
				`"${exercise}" matches "${first.name}" at ${first.path}; names are compared ignoring case and spacing.`,
			);
		} else {
			seen.set(key, { name: exercise, path: namePath });
		}
	} else {
		addProblem(problems, namePath, "must be a non-empty exercise name.");
	}
	const animation = readAnimation(problems, path, raw);
	const info =
		raw.info === undefined
			? undefined
			: readInfo(problems, joinPath(path, "info"), raw.info);

	if (problems.length > before || exercise === undefined || !animation) {
		return undefined;
	}
	const entry: AnimationEntry = { exercise, animation };
	if (info) entry.info = info;
	return entry;
}

function checkEnvelope(file: Record<string, unknown>, problems: string[]) {
	if (file.format !== ANIMATION_FORMAT) {
		addProblem(problems, "format", `must be "${ANIMATION_FORMAT}".`);
		return false;
	}
	const version = file.formatVersion;
	if (
		typeof version !== "number" ||
		!Number.isInteger(version) ||
		version < 1
	) {
		addProblem(problems, "formatVersion", "must be a whole number, 1 or more.");
		return false;
	}
	if (version > ANIMATION_FORMAT_VERSION) {
		addProblem(
			problems,
			"formatVersion",
			`${version} is newer than this app reads (${ANIMATION_FORMAT_VERSION}). The file was made by a newer version of the tool. Update the app, or write version ${ANIMATION_FORMAT_VERSION}.`,
		);
		return false;
	}
	return true;
}

/** Parses and checks an animation file's text; lists every problem found. */
export function parseAnimationFile(text: string): AnimationParseResult {
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch (error) {
		const detail = error instanceof Error ? ` (${error.message})` : "";
		return { ok: false, errors: [`The file is not valid JSON${detail}.`] };
	}
	if (!isObject(parsed)) {
		return {
			ok: false,
			errors: ["The file must hold one JSON object, the animations."],
		};
	}
	const problems: string[] = [];
	if (!checkEnvelope(parsed, problems)) {
		return { ok: false, errors: capProblems(problems) };
	}
	checkUnknownKeys(problems, "", parsed, ANIMATION_FILE_KEYS);
	const list = readNonEmptyList(
		problems,
		"animations",
		parsed.animations,
		ANIMATION_LIMITS.maxAnimations,
	);
	const entries: AnimationEntry[] = [];
	const seen: SeenNames = new Map();
	list?.forEach((item, i) => {
		const entry = readEntry(
			problems,
			joinIndexPath("animations", i),
			item,
			seen,
		);
		if (entry) entries.push(entry);
	});
	if (problems.length > 0) return { ok: false, errors: capProblems(problems) };
	return { ok: true, entries };
}

/** The problem with a file of `bytes` size, if it is over the limit. */
export function findAnimationFileSizeProblem(
	bytes: number,
): string | undefined {
	if (bytes <= ANIMATION_LIMITS.maxFileBytes) return undefined;
	const megabytes = ANIMATION_LIMITS.maxFileBytes / (1024 * 1024);
	return `The file is larger than ${megabytes} MB, the most an animation file may be.`;
}
