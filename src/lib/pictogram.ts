/**
 * Pure geometry for the exercise pictograms: a looping pose (Catmull-Rom
 * between keyframes), the phase clock, and the list of shapes to draw. No DOM
 * and no React, so it can be tested; a component only turns the shapes into
 * SVG. A port of draw(), pose() and loop() of the reference renderer.
 */
import type {
	AnimationJoint,
	AnimationProp,
	ExerciseAnimation,
} from "../db/types";

/** Drawing units per 1.0 of animation coordinates. */
export const VIEWBOX_SCALE = 1000;
/** Thickness of the figure's limbs and torso outline. */
export const STROKE_WIDTH = 58;

const VB = VIEWBOX_SCALE;
const SW = STROKE_WIDTH;

/** Which theme colour a shape uses; the component maps tokens to CSS. */
export type PictogramToken =
	| "ink"
	| "far"
	| "prop"
	| "env"
	| "line"
	| "surface"
	| "none";

export interface PictogramLine {
	kind: "line";
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	stroke: PictogramToken;
	strokeWidth: number;
	linecap: "round" | "butt";
	opacity?: number;
}

export interface PictogramPolygon {
	kind: "polygon";
	points: [number, number][];
	fill: PictogramToken;
	stroke: PictogramToken;
	strokeWidth: number;
	linejoin: "round";
}

export interface PictogramRect {
	kind: "rect";
	x: number;
	y: number;
	w: number;
	h: number;
	rx: number;
	fill: PictogramToken;
}

export interface PictogramCircle {
	kind: "circle";
	cx: number;
	cy: number;
	r: number;
	fill: PictogramToken;
	stroke?: PictogramToken;
	strokeWidth?: number;
}

export type PictogramShape =
	| PictogramLine
	| PictogramPolygon
	| PictogramRect
	| PictogramCircle;

/** Everything needed to draw one frame, back to front. */
export interface PictogramScene {
	viewBox: [number, number, number, number];
	shapes: PictogramShape[];
}

type Point = [number, number];

function wrapPhase(phase: number): number {
	return ((phase % 1) + 1) % 1;
}

/**
 * The position of a joint at a phase (0 to 1, wrapping) in drawing units,
 * from a looping Catmull-Rom curve through the keyframes.
 */
export function getPose(
	animation: ExerciseAnimation,
	phase: number,
): (joint: AnimationJoint) => Point {
	const frames = animation.frames;
	const n = frames.length;
	const f = wrapPhase(phase) * n;
	const i = Math.floor(f) % n;
	const u = f - Math.floor(f);
	const u2 = u * u;
	const u3 = u2 * u;
	const p0 = frames[(i - 1 + n) % n] ?? [];
	const p1 = frames[i] ?? [];
	const p2 = frames[(i + 1) % n] ?? [];
	const p3 = frames[(i + 2) % n] ?? [];
	const interpolate = (m: number) => {
		const a = p0[m] ?? 0;
		const b = p1[m] ?? 0;
		const c = p2[m] ?? 0;
		const d = p3[m] ?? 0;
		return (
			0.5 *
			(2 * b +
				(c - a) * u +
				(2 * a - 5 * b + 4 * c - d) * u2 +
				(3 * b - a - 3 * c + d) * u3)
		);
	};
	return (joint) => {
		const k = animation.joints.indexOf(joint);
		if (k < 0) return [0, 0];
		return [interpolate(2 * k) * VB, interpolate(2 * k + 1) * VB];
	};
}

/**
 * The playback clock. `advanceElapsed(elapsedMs, deltaMs, { playing, speed })`
 * returns the new elapsed time: unchanged while paused, and a negative delta
 * (a frame timestamp that precedes the last one) counts as zero.
 * `getPhase(elapsedMs, durationMs)` turns it into a phase in [0, 1).
 */
export function advanceElapsed(
	elapsedMs: number,
	deltaMs: number,
	{ playing, speed }: { playing: boolean; speed: number },
): number {
	if (!playing) return elapsedMs;
	return elapsedMs + Math.max(0, deltaMs) * speed;
}

export function getPhase(elapsedMs: number, durationMs: number): number {
	return wrapPhase(elapsedMs / durationMs);
}

function makeLine(
	a: Point,
	b: Point,
	stroke: PictogramToken,
	strokeWidth: number,
	linecap: "round" | "butt" = "round",
): PictogramLine {
	return {
		kind: "line",
		x1: a[0],
		y1: a[1],
		x2: b[0],
		y2: b[1],
		stroke,
		strokeWidth,
		linecap,
	};
}

function makeRect(
	x: number,
	y: number,
	w: number,
	h: number,
	rx: number,
	fill: PictogramToken,
): PictogramRect {
	return { kind: "rect", x, y, w, h, rx, fill };
}

function makeEnvironment(prop: AnimationProp): PictogramShape[] {
	if (!prop.rect) return [];
	const [x0, y0, x1, y1] = prop.rect.map((v) => v * VB);
	if (x0 === undefined || y0 === undefined) return [];
	if (x1 === undefined || y1 === undefined) return [];
	const w = x1 - x0;
	const h = y1 - y0;
	if (prop.type === "bench") {
		const t = Math.min(70, h * 0.4);
		return [
			makeRect(x0, y0, w, t, 14, "env"),
			...[x0 + w * 0.12, x1 - w * 0.12 - 22].map((x) =>
				makeRect(x, y0 + t - 4, 22, Math.max(0, h - t + 4), 6, "env"),
			),
		];
	}
	const rx = prop.type === "wall" ? 4 : prop.type === "pad" ? 14 : 8;
	return [makeRect(x0, y0, w, h, rx, "env")];
}

type Side = "l" | "r";
type LimbPart =
	| "Hip"
	| "Knee"
	| "Ankle"
	| "Toe"
	| "Shoulder"
	| "Elbow"
	| "Wrist";

function getJointName(side: Side, part: LimbPart): AnimationJoint {
	return `${side}${part}`;
}

function makeLimbs(
	side: Side,
	token: PictogramToken,
	g: (joint: AnimationJoint) => Point,
): PictogramLine[] {
	const parts: [LimbPart, LimbPart, number][] = [
		["Hip", "Knee", SW],
		["Knee", "Ankle", SW],
		["Ankle", "Toe", SW * 0.6],
		["Shoulder", "Elbow", SW],
		["Elbow", "Wrist", SW],
	];
	return parts.map(([a, b, width]) =>
		makeLine(g(getJointName(side, a)), g(getJointName(side, b)), token, width),
	);
}

/** A cable from its anchor to the nearer wrist (the left on a tie). */
function makeCable(
	[x, y]: [number, number],
	lw: Point,
	rw: Point,
): { line: PictogramLine; lead: Point } {
	const anchor: Point = [x * VB, y * VB];
	const getDistance = (wrist: Point) =>
		Math.hypot(wrist[0] - anchor[0], wrist[1] - anchor[1]);
	const lead = getDistance(rw) < getDistance(lw) ? rw : lw;
	return { line: makeLine(anchor, lead, "prop", 7), lead };
}

function isSideRoller(prop: AnimationProp): boolean {
	return prop.type === "roller" && prop.at === "side";
}

function makeSideRoller(
	prop: AnimationProp,
	animation: ExerciseAnimation,
	g: (joint: AnimationJoint) => Point,
): PictogramLine {
	const side: Side = prop.side === "l" ? "l" : "r";
	const other: Side = side === "l" ? "r" : "l";
	const sh = g(getJointName(side, "Shoulder"));
	const hp = g(getJointName(side, "Hip"));
	const dir = Math.sign(sh[0] - g(getJointName(other, "Shoulder"))[0]) || -1;
	const y = sh[1] + (hp[1] - sh[1]) * 0.6;
	const x = sh[0] + (hp[0] - sh[0]) * 0.6 - dir * 80;
	const x2 = dir < 0 ? -400 : animation.box[0] * VB + 400;
	return makeLine([x, y], [x2, y], "prop", 64, "butt");
}

function makeHeldProp(
	prop: AnimationProp,
	g: (joint: AnimationJoint) => Point,
): PictogramShape[] {
	const lw = g("lWrist");
	const rw = g("rWrist");
	const h: Point =
		prop.type === "plate" || prop.hand === "both"
			? [(lw[0] + rw[0]) / 2, (lw[1] + rw[1]) / 2]
			: prop.hand === "l"
				? lw
				: rw;
	switch (prop.type) {
		case "stick": {
			const dx = rw[0] - lw[0];
			const dy = rw[1] - lw[1];
			return [
				makeLine(
					[lw[0] - dx * 0.06, lw[1] - dy * 0.06],
					[rw[0] + dx * 0.06, rw[1] + dy * 0.06],
					"prop",
					14,
				),
			];
		}
		case "roller": {
			const lk = g("lKnee");
			const rk = g("rKnee");
			const dx = rk[0] - lk[0];
			const dy = rk[1] - lk[1];
			return [
				makeLine(
					[lk[0] + dx * 0.12, lk[1] + dy * 0.12],
					[rk[0] - dx * 0.12, rk[1] - dy * 0.12],
					"prop",
					64,
				),
			];
		}
		case "block": {
			const lk = g("lKnee");
			const rk = g("rKnee");
			return [
				makeRect(
					(lk[0] + rk[0]) / 2 - 42,
					(lk[1] + rk[1]) / 2 - 42,
					84,
					84,
					10,
					"prop",
				),
			];
		}
		case "dumbbell":
			return [
				prop.hand === "both"
					? makeRect(h[0] - 20, h[1] - 50, 40, 100, 10, "prop")
					: makeRect(h[0] - 45, h[1] - 18, 90, 36, 10, "prop"),
			];
		case "kettlebell": {
			const handle: PictogramCircle = {
				kind: "circle",
				cx: h[0],
				cy: prop.bellUp ? h[1] : h[1] + 18,
				r: prop.bellUp ? 0 : 22,
				fill: "none",
				stroke: "prop",
				strokeWidth: 12,
			};
			const bell: PictogramCircle = {
				kind: "circle",
				cx: h[0],
				cy: prop.bellUp ? h[1] : h[1] + 72,
				r: 46,
				fill: "prop",
			};
			return [handle, bell];
		}
		case "plate":
			return [
				{ kind: "circle", cx: h[0], cy: h[1], r: 78, fill: "prop" },
				{ kind: "circle", cx: h[0], cy: h[1], r: 16, fill: "surface" },
			];
		default:
			return [];
	}
}

const HELD_TYPES = new Set([
	"dumbbell",
	"kettlebell",
	"plate",
	"stick",
	"roller",
	"block",
]);

/**
 * The shapes of one frame of an animation, back to front. Environment props
 * (bench, wall, pad, post) and the ground are always included; the held props
 * (cable, side roller, rope, bar, weights...) only when `showProps` is true.
 */
export function buildPictogramScene(
	animation: ExerciseAnimation,
	phase: number,
	{ showProps }: { showProps: boolean },
): PictogramScene {
	const g = getPose(animation, phase);
	const [bw, bh] = animation.box;
	const props = animation.props;
	const has = (type: AnimationProp["type"]) =>
		props.some((p) => p.type === type);
	const shapes: PictogramShape[] = [];

	const groundY = animation.ground * VB + SW / 2;
	shapes.push({
		...makeLine([0, groundY], [bw * VB, groundY], "line", 6),
		opacity: 0.5,
	});
	for (const prop of props) shapes.push(...makeEnvironment(prop));

	const lw = g("lWrist");
	const rw = g("rWrist");
	const cables = props.flatMap((prop) =>
		prop.type === "cable" && prop.anchor
			? [makeCable(prop.anchor, lw, rw)]
			: [],
	);
	if (showProps) shapes.push(...cables.map((cable) => cable.line));
	// A rope runs on from the wrist the first cable pulls.
	const lead = cables[0]?.lead ?? lw;
	const trail = lead === rw ? lw : rw;

	const far: Side = animation.farSide === "l" ? "l" : "r";
	const near: Side = far === "l" ? "r" : "l";
	const farLimbs = makeLimbs(far, "far", g);
	if (animation.layers !== "front") shapes.push(...farLimbs);

	if (showProps)
		for (const prop of props)
			if (isSideRoller(prop)) shapes.push(makeSideRoller(prop, animation, g));

	const [ls, rs, rh, lh] = [
		g("lShoulder"),
		g("rShoulder"),
		g("rHip"),
		g("lHip"),
	];
	shapes.push({
		kind: "polygon",
		points: [ls, rs, rh, lh],
		fill: "ink",
		stroke: "ink",
		strokeWidth: SW,
		linejoin: "round",
	});
	if (animation.layers === "front") shapes.push(...farLimbs);
	shapes.push(...makeLimbs(near, "ink", g));

	if (showProps) {
		if (has("rope"))
			shapes.push(
				makeLine(
					lead,
					[
						trail[0] + (trail[0] - lead[0]) * 0.2,
						trail[1] + (trail[1] - lead[1]) * 0.2,
					],
					"prop",
					16,
				),
			);
		if (has("bar")) {
			const dx = rw[0] - lw[0];
			const dy = rw[1] - lw[1];
			shapes.push(
				makeLine(
					[lw[0] - dx * 0.35, lw[1] - dy * 0.35],
					[rw[0] + dx * 0.35, rw[1] + dy * 0.35],
					"prop",
					18,
				),
			);
		}
		if (has("dumbbells"))
			for (const w of [lw, rw])
				shapes.push(makeRect(w[0] - 45, w[1] - 18, 90, 36, 10, "prop"));
		for (const prop of props) {
			if (!HELD_TYPES.has(prop.type)) continue;
			if (isSideRoller(prop)) continue;
			shapes.push(...makeHeldProp(prop, g));
		}
	}

	const sm: Point = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
	const hm: Point = [(lh[0] + rh[0]) / 2, (lh[1] + rh[1]) / 2];
	const tl = Math.hypot(sm[0] - hm[0], sm[1] - hm[1]);
	const nose = g("nose");
	const dx = nose[0] - sm[0];
	const dy = nose[1] - sm[1];
	const dl = Math.hypot(dx, dy) || 1;
	const r = tl * 0.2;
	const reach = tl * 0.12 + SW / 2 + r;
	shapes.push({
		kind: "circle",
		cx: sm[0] + (dx / dl) * reach,
		cy: sm[1] + (dy / dl) * reach,
		r,
		fill: "ink",
	});

	return { viewBox: [0, 0, bw * VB, bh * VB], shapes };
}
