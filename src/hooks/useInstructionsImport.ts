import { useState } from "react";
import { parseInstructionsFile } from "../db/instructionsFormat";
import {
	importInstructions,
	planInstructionsImport,
} from "../db/instructionsImport";
import type {
	InstructionsEntry,
	InstructionsImportPlan,
	InstructionsImportResult,
} from "../db/types";
import { readBundledInstructions } from "../lib/bundledInstructions";
import { requestPersistentStorage } from "../lib/persistentStorage";

/** Where the instructions import is: idle → preview → done. */
export type InstructionsImportState =
	| { step: "idle" }
	| { step: "busy"; message: string }
	| {
			step: "preview";
			entries: InstructionsEntry[];
			plan: InstructionsImportPlan;
	  }
	| { step: "done"; result: InstructionsImportResult }
	| { step: "error"; message: string };

function describeError(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * The included-instructions flow (ADR-0024): reads the shipped file, previews
 * what it would do, and on confirm asks for persistent storage and writes in
 * one transaction. Nothing is written before confirm.
 */
export function useInstructionsImport() {
	const [state, setState] = useState<InstructionsImportState>({ step: "idle" });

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
		/** Reads the shipped instructions and shows what importing does. */
		choose: () =>
			run("Reading the instructions…", async () => {
				const parsed = parseInstructionsFile(await readBundledInstructions());
				if (!parsed.ok) throw new Error(parsed.errors.join(" "));
				const plan = await planInstructionsImport(parsed.entries);
				setState({ step: "preview", entries: parsed.entries, plan });
			}),
		/** Saves the previewed instructions. */
		confirm: (entries: InstructionsEntry[]) =>
			run("Importing…", async () => {
				await requestPersistentStorage(navigator.storage);
				const result = await importInstructions(entries);
				setState({ step: "done", result });
			}),
		reset: () => setState({ step: "idle" }),
	};
}
