import { useState } from "react";
import { parseAnimationFile } from "../db/animationFormat";
import { importAnimations, planAnimationImport } from "../db/animationImport";
import { ANIMATION_LIMITS } from "../db/constants";
import { findFileSizeProblem } from "../db/programFormat";
import type {
	AnimationEntry,
	AnimationImportPlan,
	AnimationImportResult,
} from "../db/types";
import { readBundledAnimations } from "../lib/bundledAnimations";
import { requestPersistentStorage } from "../lib/persistentStorage";

/** Where the animation import is: pick a file or the shipped one → preview → done. */
export type AnimationImportState =
	| { step: "idle" }
	| { step: "busy"; message: string }
	/** The file is not a valid animation file; every problem found. */
	| { step: "invalid"; errors: string[] }
	| { step: "preview"; entries: AnimationEntry[]; plan: AnimationImportPlan }
	| { step: "done"; result: AnimationImportResult }
	| { step: "error"; message: string };

function describeError(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * The animation import flow (ADR-0021): reads and checks the file, previews
 * what it would do, and on confirm asks for persistent storage and writes in
 * one transaction. Nothing is written before confirm.
 */
export function useAnimationImport() {
	const [state, setState] = useState<AnimationImportState>({ step: "idle" });

	async function run(message: string, work: () => Promise<void>) {
		setState({ step: "busy", message });
		try {
			await work();
		} catch (error) {
			setState({ step: "error", message: describeError(error) });
		}
	}

	/** Checks an animation file's text and previews it; nothing is written. */
	async function showPreview(text: string) {
		const parsed = parseAnimationFile(text);
		if (!parsed.ok) {
			setState({ step: "invalid", errors: parsed.errors });
			return;
		}
		const plan = await planAnimationImport(parsed.entries);
		setState({ step: "preview", entries: parsed.entries, plan });
	}

	return {
		state,
		/** Reads and checks an animation file and shows what importing does. */
		chooseFile: (file: File) =>
			run("Reading the animations…", async () => {
				// Before the file is read into memory.
				const tooLarge = findFileSizeProblem(
					file.size,
					ANIMATION_LIMITS.maxFileBytes,
					"an animation file",
				);
				if (tooLarge) {
					setState({ step: "invalid", errors: [tooLarge] });
					return;
				}
				await showPreview(await file.text());
			}),
		/** Reads the animations the app ships (ADR-0022) and shows what importing does. */
		chooseBundled: () =>
			run("Reading the animations…", async () => {
				await showPreview(await readBundledAnimations());
			}),
		/** Saves the previewed animations. */
		confirm: (entries: AnimationEntry[]) =>
			run("Importing…", async () => {
				await requestPersistentStorage(navigator.storage);
				const result = await importAnimations(entries);
				setState({ step: "done", result });
			}),
		reset: () => setState({ step: "idle" }),
	};
}
