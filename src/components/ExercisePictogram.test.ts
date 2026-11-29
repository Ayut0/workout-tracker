import { isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { ANIMATION_JOINTS } from "../db/constants";
import type { ExerciseAnimation } from "../db/types";
import { buildPictogramScene, type PictogramScene } from "../lib/pictogram";
import { PictogramFigure } from "./ExercisePictogram";

function makeAnimation(): ExerciseAnimation {
	return {
		exerciseId: "x",
		durationMs: 2000,
		box: [0.8, 1],
		ground: 0.9,
		joints: [...ANIMATION_JOINTS],
		farSide: "r",
		frames: [0, 1, 2].map((f) =>
			ANIMATION_JOINTS.flatMap((_, k) => [
				0.1 + k * 0.04 + f * 0.01,
				0.2 + k * 0.05,
			]),
		),
		props: [{ type: "bench", rect: [0.1, 0.8, 0.6, 0.9] }, { type: "plate" }],
	};
}

function getChildren(node: ReactNode) {
	if (!isValidElement<{ children?: ReactNode }>(node)) return [];
	return Array.isArray(node.props.children) ? node.props.children : [];
}

describe("PictogramFigure", () => {
	const scene: PictogramScene = buildPictogramScene(makeAnimation(), 0.3, {
		showProps: true,
	});

	it("draws the scene's viewBox and one SVG child per shape, in order", () => {
		const svg = PictogramFigure({ scene, label: "Bench animation" });
		expect(svg.type).toBe("svg");
		expect(svg.props.viewBox).toBe(scene.viewBox.join(" "));
		expect(svg.props["aria-label"]).toBe("Bench animation");
		const kids = getChildren(svg);
		expect(kids.map((k) => k.type)).toEqual(
			scene.shapes.map((s) =>
				s.kind === "line"
					? "line"
					: s.kind === "polygon"
						? "polygon"
						: s.kind === "rect"
							? "rect"
							: "circle",
			),
		);
	});

	it("maps colour tokens to theme variables", () => {
		const svg = PictogramFigure({ scene, label: "x" });
		const kids = getChildren(svg);
		const line = kids[0]?.props;
		expect(line.stroke).toBe("var(--pict-line)");
		const env = kids.find((k) => k.type === "rect")?.props;
		expect(env.fill).toBe("var(--pict-env)");
		const polygon = kids.find((k) => k.type === "polygon")?.props;
		expect(polygon.fill).toBe("var(--pict-ink)");
		const hole = kids
			.filter((k) => k.type === "circle")
			.map((k) => k.props.fill);
		expect(hole).toContain("var(--surface)");
		expect(hole).toContain("var(--pict-prop)");
	});

	it("keeps the none token as none", () => {
		const kettle: ExerciseAnimation = {
			...makeAnimation(),
			props: [{ type: "kettlebell", hand: "r" }],
		};
		const svg = PictogramFigure({
			scene: buildPictogramScene(kettle, 0, { showProps: true }),
			label: "x",
		});
		const fills = getChildren(svg)
			.filter((k) => k.type === "circle")
			.map((k) => k.props.fill);
		expect(fills).toContain("none");
	});
});

describe("PictogramFigure element names", () => {
	it("draws each shape kind as its SVG element, in order", () => {
		const scene: PictogramScene = {
			viewBox: [0, 0, 800, 1000],
			shapes: [
				{ kind: "rect", x: 0, y: 0, w: 1, h: 1, rx: 0, fill: "env" },
				{
					kind: "line",
					x1: 0,
					y1: 0,
					x2: 1,
					y2: 1,
					stroke: "ink",
					strokeWidth: 2,
					linecap: "round",
				},
				{
					kind: "polygon",
					points: [
						[0, 0],
						[1, 0],
						[1, 1],
					],
					fill: "ink",
					stroke: "ink",
					strokeWidth: 2,
					linejoin: "round",
				},
				{ kind: "circle", cx: 0, cy: 0, r: 1, fill: "prop" },
			],
		};
		const kids = getChildren(PictogramFigure({ scene, label: "x" }));
		expect(kids.map((k) => k.type)).toEqual([
			"rect",
			"line",
			"polygon",
			"circle",
		]);
	});
});
