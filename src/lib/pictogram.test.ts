import { describe, expect, it } from "vitest";
import { ANIMATION_JOINTS } from "../db/constants";
import type { AnimationProp, ExerciseAnimation } from "../db/types";
import {
	advanceElapsed,
	buildPictogramScene,
	getPhase,
	getPose,
	type PictogramShape,
	STROKE_WIDTH,
	VIEWBOX_SCALE,
} from "./pictogram";

const VB = VIEWBOX_SCALE;
const SW = STROKE_WIDTH;

/** Joint k of frame f sits at a spot no other joint/frame shares. */
function makeFrames(count: number): number[][] {
	return Array.from({ length: count }, (_, f) =>
		ANIMATION_JOINTS.flatMap((_, k) => [
			0.1 + k * 0.04 + f * 0.013,
			0.05 + k * 0.05 + f * 0.007,
		]),
	);
}

function makeAnimation(
	changes: Partial<ExerciseAnimation> = {},
): ExerciseAnimation {
	return {
		exerciseId: "x",
		durationMs: 2000,
		box: [0.8, 1],
		ground: 0.9,
		joints: [...ANIMATION_JOINTS],
		farSide: "r",
		frames: makeFrames(4),
		props: [],
		...changes,
	};
}

function jointAt(animation: ExerciseAnimation, phase: number, name: string) {
	const index = animation.joints.indexOf(
		ANIMATION_JOINTS.find((j) => j === name) ?? "nose",
	);
	return getPose(animation, phase)(animation.joints[index] ?? "nose");
}

/** Joint position at phase 0 (frame 0 exactly). */
function at0(name: string): [number, number] {
	return jointAt(makeAnimation(), 0, name);
}

function lines(shapes: PictogramShape[]) {
	return shapes.flatMap((s) => (s.kind === "line" ? [s] : []));
}

function tokens(shapes: PictogramShape[]) {
	return shapes.map((s) => (s.kind === "line" ? s.stroke : s.fill));
}

describe("getPose", () => {
	it("returns frame k exactly at phase k/n", () => {
		const animation = makeAnimation();
		const n = animation.frames.length;
		for (let k = 0; k < n; k++) {
			const pose = getPose(animation, k / n);
			animation.joints.forEach((joint, j) => {
				const [x, y] = pose(joint);
				expect(x).toBeCloseTo((animation.frames[k]?.[2 * j] ?? NaN) * VB, 9);
				expect(y).toBeCloseTo(
					(animation.frames[k]?.[2 * j + 1] ?? NaN) * VB,
					9,
				);
			});
		}
	});

	it("wraps the phase: 0 equals 1, 1.25 equals 0.25, negatives wrap", () => {
		const animation = makeAnimation();
		expect(jointAt(animation, 1, "lKnee")).toEqual(
			jointAt(animation, 0, "lKnee"),
		);
		const a = jointAt(animation, 1.25, "lKnee");
		const b = jointAt(animation, 0.25, "lKnee");
		expect(a[0]).toBeCloseTo(b[0], 9);
		expect(a[1]).toBeCloseTo(b[1], 9);
		const c = jointAt(animation, -0.25, "lKnee");
		const d = jointAt(animation, 0.75, "lKnee");
		expect(c[0]).toBeCloseTo(d[0], 9);
		expect(c[1]).toBeCloseTo(d[1], 9);
	});

	it("looks joints up by their index in animation.joints", () => {
		const reversed = [...ANIMATION_JOINTS].reverse();
		const base = makeAnimation();
		const frames = base.frames.map((frame) => {
			const out: number[] = [];
			for (const name of reversed) {
				const j = ANIMATION_JOINTS.indexOf(name);
				out.push(frame[2 * j] ?? 0, frame[2 * j + 1] ?? 0);
			}
			return out;
		});
		const swapped = makeAnimation({ joints: reversed, frames });
		expect(getPose(swapped, 0.3)("lHip")).toEqual(getPose(base, 0.3)("lHip"));
	});
});

describe("getPhase and advanceElapsed", () => {
	it("maps elapsed time into [0, 1)", () => {
		expect(getPhase(500, 2000)).toBe(0.25);
		expect(getPhase(2000, 2000)).toBe(0);
		expect(getPhase(-500, 2000)).toBe(0.75);
	});

	it("ignores a negative delta and stays in range after 10 hours", () => {
		const on = { playing: true, speed: 1 };
		expect(advanceElapsed(100, -50, on)).toBe(100);
		const phase = getPhase(advanceElapsed(0, 10 * 3600 * 1000, on), 1700);
		expect(phase).toBeGreaterThanOrEqual(0);
		expect(phase).toBeLessThan(1);
	});

	it("does not move while paused and scales by speed", () => {
		expect(advanceElapsed(100, 40, { playing: false, speed: 1 })).toBe(100);
		expect(advanceElapsed(0, 40, { playing: true, speed: 0.5 })).toBe(20);
	});
});

describe("buildPictogramScene", () => {
	it("sizes the view box from the animation box", () => {
		const scene = buildPictogramScene(makeAnimation(), 0, { showProps: true });
		expect(scene.viewBox).toEqual([0, 0, 800, 1000]);
	});

	it("draws the ground line first", () => {
		const first = buildPictogramScene(makeAnimation(), 0, { showProps: true })
			.shapes[0];
		expect(first).toMatchObject({
			kind: "line",
			x1: 0,
			x2: 800,
			y1: 0.9 * VB + SW / 2,
			y2: 0.9 * VB + SW / 2,
			stroke: "line",
			strokeWidth: 6,
			linecap: "round",
			opacity: 0.5,
		});
	});

	it("orders a normal figure: ground, env, cable, far, side roller, torso, near, rope, bar, dumbbells, held, head", () => {
		const animation = makeAnimation({
			props: [
				{ type: "wall", rect: [0, 0, 0.1, 0.5] },
				{ type: "cable", anchor: [0.1, 0.1] },
				{ type: "roller", at: "side", side: "l" },
				{ type: "rope" },
				{ type: "bar" },
				{ type: "dumbbells" },
				{ type: "stick" },
			],
		});
		const shapes = buildPictogramScene(animation, 0, {
			showProps: true,
		}).shapes;
		expect(tokens(shapes)).toEqual([
			"line",
			"env",
			"prop", // cable
			...Array(5).fill("far"),
			"prop", // side roller
			"ink", // torso
			...Array(5).fill("ink"),
			"prop", // rope
			"prop", // bar
			"prop",
			"prop", // dumbbells
			"prop", // stick
			"ink", // head
		]);
		const roller = shapes.findIndex(
			(s) => s.kind === "line" && s.strokeWidth === 64,
		);
		const torso = shapes.findIndex((s) => s.kind === "polygon");
		expect(roller).toBeGreaterThan(-1);
		expect(roller).toBeLessThan(torso);
	});

	it("puts the far limbs after the torso when layers is front", () => {
		const shapes = buildPictogramScene(makeAnimation({ layers: "front" }), 0, {
			showProps: true,
		}).shapes;
		expect(tokens(shapes)).toEqual([
			"line",
			"ink",
			...Array(5).fill("far"),
			...Array(5).fill("ink"),
			"ink",
		]);
		expect(shapes[1]?.kind).toBe("polygon");
	});

	it("keeps the cable and side roller behind the torso when layers is front", () => {
		const animation = makeAnimation({
			layers: "front",
			props: [
				{ type: "cable", anchor: [0.1, 0.1] },
				{ type: "roller", at: "side", side: "l" },
			],
		});
		const shapes = buildPictogramScene(animation, 0, {
			showProps: true,
		}).shapes;
		expect(tokens(shapes)).toEqual([
			"line",
			"prop", // cable
			"prop", // side roller
			"ink", // torso
			...Array(5).fill("far"),
			...Array(5).fill("ink"),
			"ink", // head
		]);
		expect(
			lines(shapes)
				.map((s) => s.strokeWidth)
				.slice(1, 3),
		).toEqual([7, 64]);
	});

	it("draws limbs hip-knee, knee-ankle, ankle-toe, shoulder-elbow, elbow-wrist", () => {
		const shapes = buildPictogramScene(makeAnimation(), 0, {
			showProps: true,
		}).shapes;
		const far = lines(shapes).filter((s) => s.stroke === "far");
		expect(far.map((s) => s.strokeWidth)).toEqual([SW, SW, SW * 0.6, SW, SW]);
		const [hip, knee, ankle, toe] = [
			at0("rHip"),
			at0("rKnee"),
			at0("rAnkle"),
			at0("rToe"),
		];
		expect([far[0]?.x1, far[0]?.y1, far[0]?.x2, far[0]?.y2]).toEqual([
			...hip,
			...knee,
		]);
		expect([far[2]?.x1, far[2]?.y1, far[2]?.x2, far[2]?.y2]).toEqual([
			...ankle,
			...toe,
		]);
		const near = lines(shapes).filter((s) => s.stroke === "ink");
		expect([near[3]?.x1, near[3]?.x2]).toEqual([
			at0("lShoulder")[0],
			at0("lElbow")[0],
		]);
	});

	it("uses l as the far side when farSide is l", () => {
		const shapes = buildPictogramScene(makeAnimation({ farSide: "l" }), 0, {
			showProps: true,
		}).shapes;
		const far = lines(shapes).filter((s) => s.stroke === "far");
		expect(far[0]?.x1).toBe(at0("lHip")[0]);
	});

	it("builds the torso polygon and head", () => {
		const shapes = buildPictogramScene(makeAnimation(), 0, {
			showProps: true,
		}).shapes;
		const torso = shapes.find((s) => s.kind === "polygon");
		expect(torso).toMatchObject({
			fill: "ink",
			stroke: "ink",
			strokeWidth: SW,
			linejoin: "round",
			points: [at0("lShoulder"), at0("rShoulder"), at0("rHip"), at0("lHip")],
		});
		const ls = at0("lShoulder");
		const rs = at0("rShoulder");
		const lh = at0("lHip");
		const rh = at0("rHip");
		const nose = at0("nose");
		const sm: [number, number] = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
		const hm: [number, number] = [(lh[0] + rh[0]) / 2, (lh[1] + rh[1]) / 2];
		const tl = Math.hypot(sm[0] - hm[0], sm[1] - hm[1]);
		const dx = nose[0] - sm[0];
		const dy = nose[1] - sm[1];
		const dl = Math.hypot(dx, dy);
		const r = tl * 0.2;
		const head = shapes[shapes.length - 1];
		expect(head).toMatchObject({ kind: "circle", fill: "ink" });
		if (head?.kind !== "circle") throw new Error("head");
		expect(head.r).toBeCloseTo(r, 9);
		expect(head.cx).toBeCloseTo(
			sm[0] + (dx / dl) * (tl * 0.12 + SW / 2 + r),
			9,
		);
		expect(head.cy).toBeCloseTo(
			sm[1] + (dy / dl) * (tl * 0.12 + SW / 2 + r),
			9,
		);
	});

	it("draws a bench as a top and two legs, other env as one rect", () => {
		const animation = makeAnimation({
			props: [
				{ type: "bench", rect: [0.1, 0.5, 0.5, 0.6] },
				{ type: "pad", rect: [0, 0, 0.1, 0.1] },
				{ type: "post", rect: [0, 0, 0.1, 0.1] },
				{ type: "wall", rect: [0, 0, 0.1, 0.1] },
			],
		});
		const rects = buildPictogramScene(animation, 0, {
			showProps: false,
		}).shapes.flatMap((s) => (s.kind === "rect" ? [s] : []));
		const x0 = 100;
		const y0 = 500;
		const w = 400;
		const h = 100;
		const t = Math.min(70, h * 0.4);
		expect(rects[0]).toMatchObject({
			x: x0,
			y: y0,
			w,
			h: t,
			rx: 14,
			fill: "env",
		});
		expect(rects[1]).toMatchObject({
			x: x0 + w * 0.12,
			y: y0 + t - 4,
			w: 22,
			h: Math.max(0, h - t + 4),
			rx: 6,
		});
		expect(rects[2]).toMatchObject({ x: x0 + w - w * 0.12 - 22, w: 22, rx: 6 });
		expect(rects.slice(3).map((r) => r.rx)).toEqual([14, 8, 4]);
	});

	it("draws a cable from the anchor to the nearer wrist, the left on a tie", () => {
		const prop: AnimationProp = { type: "cable", anchor: [0.9, 0.5] };
		const animation = makeAnimation({ props: [prop] });
		const cable = lines(
			buildPictogramScene(animation, 0, { showProps: true }).shapes,
		).find((s) => s.strokeWidth === 7);
		const lw = at0("lWrist");
		const rw = at0("rWrist");
		const anchor: [number, number] = [900, 500];
		const lead =
			Math.hypot(rw[0] - anchor[0], rw[1] - anchor[1]) <
			Math.hypot(lw[0] - anchor[0], lw[1] - anchor[1])
				? rw
				: lw;
		expect([cable?.x1, cable?.y1, cable?.x2, cable?.y2]).toEqual([
			900,
			500,
			...lead,
		]);
		expect(cable).toMatchObject({ stroke: "prop", linecap: "round" });
		// tie: anchor equidistant (wrists identical)
		const tie = makeAnimation({
			props: [prop],
			frames: makeFrames(2).map((f) => {
				const g = [...f];
				const l = ANIMATION_JOINTS.indexOf("lWrist");
				const r = ANIMATION_JOINTS.indexOf("rWrist");
				g[2 * r] = g[2 * l] ?? 0;
				g[2 * r + 1] = g[2 * l + 1] ?? 0;
				return g;
			}),
		});
		const tieCable = lines(
			buildPictogramScene(tie, 0, { showProps: true }).shapes,
		).find((s) => s.strokeWidth === 7);
		expect([tieCable?.x2, tieCable?.y2]).toEqual(jointAt(tie, 0, "lWrist"));
	});

	it("places a side roller beside the torso and out past the frame", () => {
		const animation = makeAnimation({
			props: [{ type: "roller", at: "side", side: "l" }],
		});
		const shapes = buildPictogramScene(animation, 0, {
			showProps: true,
		}).shapes;
		const roller = lines(shapes).find((s) => s.strokeWidth === 64);
		const sh = at0("lShoulder");
		const hp = at0("lHip");
		const dir = Math.sign(sh[0] - at0("rShoulder")[0]) || -1;
		const y = sh[1] + (hp[1] - sh[1]) * 0.6;
		const x = sh[0] + (hp[0] - sh[0]) * 0.6 - dir * 80;
		expect(roller).toMatchObject({
			x1: x,
			y1: y,
			x2: dir < 0 ? -400 : 800 + 400,
			y2: y,
			linecap: "butt",
			stroke: "prop",
		});
		// appears once only (not repeated among the held props)
		expect(lines(shapes).filter((s) => s.strokeWidth === 64)).toHaveLength(1);
	});

	it("runs every cable from its own anchor to the wrist nearer that anchor", () => {
		const animation = makeAnimation({
			props: [
				{ type: "cable", anchor: [0.3, 0.1] },
				{ type: "cable", anchor: [0.4, 0.5] },
			],
		});
		const cables = lines(
			buildPictogramScene(animation, 0, { showProps: true }).shapes,
		).filter((s) => s.strokeWidth === 7);
		expect(cables.map((s) => [s.x1, s.y1, s.x2, s.y2])).toEqual([
			[300, 100, ...at0("lWrist")],
			[400, 500, ...at0("rWrist")],
		]);
	});

	it("starts the rope at the first cable's wrist when there are two", () => {
		const animation = makeAnimation({
			props: [
				{ type: "cable", anchor: [0.4, 0.5] },
				{ type: "cable", anchor: [0.3, 0.1] },
				{ type: "rope" },
			],
		});
		const rope = lines(
			buildPictogramScene(animation, 0, { showProps: true }).shapes,
		).find((s) => s.strokeWidth === 16);
		expect([rope?.x1, rope?.y1]).toEqual(at0("rWrist"));
	});

	it("places a side roller on the other side out past the opposite edge", () => {
		const animation = makeAnimation({
			props: [{ type: "roller", at: "side", side: "r" }],
		});
		const roller = lines(
			buildPictogramScene(animation, 0, { showProps: true }).shapes,
		).find((s) => s.strokeWidth === 64);
		// 60% from rShoulder (180, 150) to rHip (420, 450), then 80 left.
		expect(roller?.x1).toBeCloseTo(244, 9);
		expect(roller?.y1).toBeCloseTo(330, 9);
		expect(roller?.x2).toBe(1200);
	});

	it("draws every side roller", () => {
		const animation = makeAnimation({
			props: [
				{ type: "roller", at: "side", side: "l" },
				{ type: "roller", at: "side", side: "r" },
			],
		});
		const rollers = lines(
			buildPictogramScene(animation, 0, { showProps: true }).shapes,
		).filter((s) => s.strokeWidth === 64);
		expect(rollers.map((s) => s.x2)).toEqual([-400, 1200]);
	});

	it("draws rope, bar, dumbbells at the wrists", () => {
		const animation = makeAnimation({
			props: [{ type: "rope" }, { type: "bar" }, { type: "dumbbells" }],
		});
		const shapes = buildPictogramScene(animation, 0, {
			showProps: true,
		}).shapes;
		const lw = at0("lWrist");
		const rw = at0("rWrist");
		const rope = lines(shapes).find((s) => s.strokeWidth === 16);
		expect([rope?.x1, rope?.y1]).toEqual(lw);
		expect(rope?.x2).toBeCloseTo(rw[0] + (rw[0] - lw[0]) * 0.2, 9);
		const bar = lines(shapes).find((s) => s.strokeWidth === 18);
		const dx = rw[0] - lw[0];
		const dy = rw[1] - lw[1];
		expect(bar?.x1).toBeCloseTo(lw[0] - dx * 0.35, 9);
		expect(bar?.y2).toBeCloseTo(rw[1] + dy * 0.35, 9);
		const db = shapes.flatMap((s) => (s.kind === "rect" ? [s] : []));
		expect(db).toHaveLength(2);
		expect(db[0]).toMatchObject({
			x: lw[0] - 45,
			y: lw[1] - 18,
			w: 90,
			h: 36,
			rx: 10,
			fill: "prop",
		});
		expect(db[1]).toMatchObject({ x: rw[0] - 45, y: rw[1] - 18 });
	});

	it("draws the held props at their formulas", () => {
		const lw = at0("lWrist");
		const rw = at0("rWrist");
		const mid: [number, number] = [(lw[0] + rw[0]) / 2, (lw[1] + rw[1]) / 2];
		const lk = at0("lKnee");
		const rk = at0("rKnee");
		const scene = (props: AnimationProp[]) =>
			buildPictogramScene(makeAnimation({ props }), 0, { showProps: true })
				.shapes;
		const last = (shapes: PictogramShape[], n: number) =>
			shapes.slice(shapes.length - 1 - n, shapes.length - 1);

		const stick = last(scene([{ type: "stick" }]), 1)[0];
		expect(stick).toMatchObject({ kind: "line", strokeWidth: 14 });
		if (stick?.kind !== "line") throw new Error("stick");
		expect(stick.x1).toBeCloseTo(lw[0] - (rw[0] - lw[0]) * 0.06, 9);

		const roller = last(scene([{ type: "roller", at: "knees" }]), 1)[0];
		if (roller?.kind !== "line") throw new Error("roller");
		expect(roller.strokeWidth).toBe(64);
		expect(roller.linecap).toBe("round");
		expect(roller.x1).toBeCloseTo(lk[0] + (rk[0] - lk[0]) * 0.12, 9);
		expect(roller.x2).toBeCloseTo(rk[0] - (rk[0] - lk[0]) * 0.12, 9);

		const block = last(scene([{ type: "block" }]), 1)[0];
		expect(block).toMatchObject({
			kind: "rect",
			w: 84,
			h: 84,
			rx: 10,
			x: (lk[0] + rk[0]) / 2 - 42,
			y: (lk[1] + rk[1]) / 2 - 42,
		});

		const both = last(scene([{ type: "dumbbell", hand: "both" }]), 1)[0];
		expect(both).toMatchObject({
			x: mid[0] - 20,
			y: mid[1] - 50,
			w: 40,
			h: 100,
			rx: 10,
		});
		const left = last(scene([{ type: "dumbbell", hand: "l" }]), 1)[0];
		expect(left).toMatchObject({ x: lw[0] - 45, y: lw[1] - 18, w: 90, h: 36 });
		const right = last(scene([{ type: "dumbbell", hand: "r" }]), 1)[0];
		expect(right).toMatchObject({ x: rw[0] - 45, y: rw[1] - 18 });

		const [handle, bell] = last(scene([{ type: "kettlebell", hand: "r" }]), 2);
		expect(handle).toMatchObject({
			kind: "circle",
			cx: rw[0],
			cy: rw[1] + 18,
			r: 22,
			fill: "none",
			stroke: "prop",
			strokeWidth: 12,
		});
		expect(bell).toMatchObject({
			cx: rw[0],
			cy: rw[1] + 72,
			r: 46,
			fill: "prop",
		});

		const [upHandle, upBell] = last(
			scene([{ type: "kettlebell", hand: "l", bellUp: true }]),
			2,
		);
		expect(upHandle).toMatchObject({ cx: lw[0], cy: lw[1], r: 0 });
		expect(upBell).toMatchObject({ cx: lw[0], cy: lw[1], r: 46 });

		const [plate, hole] = last(scene([{ type: "plate", hand: "l" }]), 2);
		expect(plate).toMatchObject({
			cx: mid[0],
			cy: mid[1],
			r: 78,
			fill: "prop",
		});
		expect(hole).toMatchObject({
			cx: mid[0],
			cy: mid[1],
			r: 16,
			fill: "surface",
		});
	});

	it("drops props but keeps ground and environment when showProps is false", () => {
		const animation = makeAnimation({
			props: [
				{ type: "bench", rect: [0.1, 0.5, 0.5, 0.6] },
				{ type: "cable", anchor: [0.9, 0.5] },
				{ type: "roller", at: "side", side: "l" },
				{ type: "rope" },
				{ type: "bar" },
				{ type: "dumbbells" },
				{ type: "plate" },
			],
		});
		const shapes = buildPictogramScene(animation, 0, {
			showProps: false,
		}).shapes;
		expect(tokens(shapes)).toEqual([
			"line",
			"env",
			"env",
			"env",
			...Array(5).fill("far"),
			"ink",
			...Array(5).fill("ink"),
			"ink",
		]);
	});
});

const realFiles = import.meta.glob(
	"../../fixtures/private/exercise-animations.json",
	{ query: "?raw", import: "default", eager: true },
);
const realFile = Object.values(realFiles)[0];

function collectNumbers(value: unknown): number[] {
	if (typeof value === "number") return [value];
	if (Array.isArray(value)) return value.flatMap(collectNumbers);
	if (value && typeof value === "object")
		return Object.values(value).flatMap(collectNumbers);
	return [];
}

describe.skipIf(typeof realFile !== "string")("real animation file", () => {
	it("builds finite scenes for every animation at 12 phases", async () => {
		const { parseAnimationFile } = await import("../db/animationFormat");
		const parsed = parseAnimationFile(String(realFile));
		if (!parsed.ok) throw new Error(parsed.errors.join("; "));
		expect(parsed.entries.length).toBeGreaterThan(0);
		for (const entry of parsed.entries) {
			const animation = { exerciseId: entry.exercise, ...entry.animation };
			for (let k = 0; k < 12; k++) {
				for (const showProps of [true, false]) {
					const scene = buildPictogramScene(animation, k / 12, { showProps });
					for (const n of collectNumbers(scene)) {
						expect(Number.isFinite(n)).toBe(true);
					}
				}
			}
		}
	});
});
