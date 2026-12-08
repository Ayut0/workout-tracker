import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExercisePhotoCredit } from "./ExercisePhotoCredit";

describe("ExercisePhotoCredit", () => {
	it("names and links both photo sources", () => {
		const html = renderToStaticMarkup(createElement(ExercisePhotoCredit));

		expect(html).toContain(
			'<a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener noreferrer">free-exercise-db</a>',
		);
		expect(html).toContain(
			'<a href="https://github.com/wrkout/exercises.json" target="_blank" rel="noopener noreferrer">wrkout/exercises.json</a>',
		);
	});
});
