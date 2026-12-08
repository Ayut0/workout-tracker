import { describe, expect, it } from "vitest";
import { parseInstructionsFile } from "../db/instructionsFormat";
import { readBundledInstructions } from "./bundledInstructions";

describe("readBundledInstructions", () => {
	it("returns a valid file with the 48 shipped exercises", async () => {
		const parsed = parseInstructionsFile(await readBundledInstructions());
		if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
		expect(parsed.entries).toHaveLength(48);
	});
});
