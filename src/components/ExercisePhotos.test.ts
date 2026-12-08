import { describe, expect, it } from "vitest";
import { ExercisePhotos } from "./ExercisePhotos";

describe("ExercisePhotos", () => {
	it("draws the start and end photos, with the exercise name as alt text", () => {
		const view = ExercisePhotos({
			paths: ["/a/0.jpg", "/a/1.jpg"],
			exerciseName: "Pallof Press",
		});

		expect(
			view.props.children.map((img: { type: string; props: object }) => [
				img.type,
				img.props,
			]),
		).toEqual([
			["img", { src: "/a/0.jpg", alt: "Pallof Press, start position" }],
			["img", { src: "/a/1.jpg", alt: "Pallof Press, end position" }],
		]);
	});
});
