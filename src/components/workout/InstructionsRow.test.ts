import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ANIMATION_JOINTS } from "../../db/constants";
import type { ExercisePicture } from "../../lib/exercisePicture";
import { InstructionsPanel, InstructionsRow } from "./InstructionsRow";

const exerciseName = "Bench Press";
const NONE = {
	exerciseName,
	instructions: undefined,
	instructionsUrl: undefined,
	picture: undefined,
};
const PHOTOS: ExercisePicture = {
	kind: "photos",
	paths: ["/photos/a-0.jpg", "/photos/a-1.jpg"],
};
const ANIMATION: ExercisePicture = {
	kind: "animation",
	animation: {
		exerciseId: "bench",
		durationMs: 1000,
		box: [1, 1],
		ground: 0.9,
		joints: [...ANIMATION_JOINTS],
		farSide: "r",
		frames: [0, 1].map(() =>
			ANIMATION_JOINTS.flatMap((_, k) => [k * 0.05, k * 0.05]),
		),
		props: [],
	},
};

describe("InstructionsRow", () => {
	it("renders nothing without text, a safe link or a picture", () => {
		for (const props of [
			{},
			{ instructions: "  ", instructionsUrl: "" },
			{ instructionsUrl: "javascript:alert(1)" },
		]) {
			expect(InstructionsRow({ ...NONE, ...props })).toBeNull();
		}
	});

	it("renders a row for text, a safe link, a picture, or several", () => {
		for (const props of [
			{ instructions: "Lorem." },
			{ instructionsUrl: "https://example.test" },
			{ instructions: "Lorem.", instructionsUrl: "https://example.test" },
			{ picture: PHOTOS },
			{ instructions: "Lorem.", picture: PHOTOS },
		]) {
			expect(InstructionsRow({ ...NONE, ...props })).not.toBeNull();
		}
	});

	it("starts closed, without drawing the picture", () => {
		const html = renderToStaticMarkup(
			createElement(InstructionsRow, { ...NONE, picture: PHOTOS }),
		);
		expect(html).toContain('aria-expanded="false"');
		expect(html).not.toContain("<img");
	});
});

describe("InstructionsPanel", () => {
	afterEach(() => vi.unstubAllGlobals());

	function renderPanel(open: boolean, picture: ExercisePicture | undefined) {
		return renderToStaticMarkup(
			createElement(InstructionsPanel, {
				id: "panel",
				open,
				text: "Lorem.",
				url: undefined,
				exerciseName,
				picture,
			}),
		);
	}

	it("draws the photos above the text when open", () => {
		const html = renderPanel(true, PHOTOS);
		expect(html).toContain('alt="Bench Press, start position"');
		expect(html.indexOf("<img")).toBeLessThan(html.indexOf("Lorem."));
	});

	it("draws the animation when open and not when closed", () => {
		vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
		expect(renderPanel(true, ANIMATION)).toContain("Bench Press animation");
		expect(renderPanel(false, ANIMATION)).not.toContain("<svg");
	});

	it("shows only the text without a picture", () => {
		const html = renderPanel(true, undefined);
		expect(html).toContain("Lorem.");
		expect(html).not.toMatch(/<img|<svg/);
	});
});
