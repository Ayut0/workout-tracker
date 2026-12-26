import { describe, expect, it } from "vitest";
import { formatQuantity } from "./quantity";

describe("formatQuantity", () => {
	it.each([
		[0, "0 exercises"],
		[1, "1 exercise"],
		[2, "2 exercises"],
	])("words %d with the right noun", (count, expected) => {
		expect(formatQuantity(count, "exercise", "exercises")).toBe(expected);
	});
});
