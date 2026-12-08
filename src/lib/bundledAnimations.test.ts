import { describe, expect, it } from "vitest";
import { parseAnimationFile } from "../db/animationFormat";
import { readBundledAnimations } from "./bundledAnimations";

describe("readBundledAnimations", () => {
	it("returns a valid animation file with the 14 shipped exercises", async () => {
		const parsed = parseAnimationFile(await readBundledAnimations());
		if (!parsed.ok) throw new Error(parsed.errors.join("\n"));
		expect(parsed.entries).toHaveLength(14);
	});

	it("ships none of the generating tool's notes (ADR-0022)", async () => {
		const text = await readBundledAnimations();
		expect(text).not.toMatch(/"(adjust|method|polish)"\s*:/);
	});
});
