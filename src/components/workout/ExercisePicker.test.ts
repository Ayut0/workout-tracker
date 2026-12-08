import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExercisePicker } from "./ExercisePicker";

function renderEmptyPicker(query: string): string {
	return renderToStaticMarkup(
		createElement(ExercisePicker, {
			exercises: [],
			query,
			onQueryChange: () => {},
			onPick: () => {},
			onCreate: async () => null,
			onCancel: () => {},
		}),
	);
}

describe("ExercisePicker", () => {
	it("links an empty library to Settings", () => {
		const markup = renderEmptyPicker("  ");

		expect(markup).toContain("Your library is empty.");
		expect(markup).toContain('href="/settings"');
	});

	it("has no link when a search matches nothing", () => {
		const markup = renderEmptyPicker("zzz");

		expect(markup).toContain("No exercise matches that name.");
		expect(markup).not.toContain('href="/settings"');
	});
});
