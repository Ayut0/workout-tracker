import { useState } from "react";
import { parseAnimationFile } from "../db/animationFormat";
import { importAnimations, planAnimationImport } from "../db/animationImport";
import { ANIMATION_LIMITS } from "../db/constants";
import type {
	AnimationEntry,
	AnimationImportPlan,
	AnimationImportResult,
} from "../db/types";
import { requestPersistentStorage } from "../lib/persistentStorage";

/** Where the animation import is: pick a file → preview → done. */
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

/** The problem with a file of `bytes` size, if it is over the limit. */
function findFileSizeProblem(bytes: number): string | undefined {
	if (bytes <= ANIMATION_LIMITS.maxFileBytes) return undefined;
	const megabytes = ANIMATION_LIMITS.maxFileBytes / (1024 * 1024);
	return `The file is larger than ${megabytes} MB, the most an animation file may be.`;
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

	return {
		state,
		/** Reads and checks an animation file and shows what importing does. */
		chooseFile: (file: File) =>
			run("Reading the animations…", async () => {
				// Before the file is read into memory.
				const tooLarge = findFileSizeProblem(file.size);
				if (tooLarge) {
					setState({ step: "invalid", errors: [tooLarge] });
					return;
				}
				const parsed = parseAnimationFile(await file.text());
				if (!parsed.ok) {
					setState({ step: "invalid", errors: parsed.errors });
					return;
				}
				const plan = await planAnimationImport(parsed.entries);
				setState({ step: "preview", entries: parsed.entries, plan });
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
