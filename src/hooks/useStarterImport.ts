import { useState } from "react";
import {
	addStarterExercises,
	parseStarterExercises,
	planStarterImport,
} from "../db/starterExercises";
import type {
	StarterExercise,
	StarterImportPlan,
	StarterImportResult,
} from "../db/types";
import { readBundledStarterExercises } from "../lib/bundledStarterExercises";
import { requestPersistentStorage } from "../lib/persistentStorage";

/** Where the starter import is: idle → preview → done. */
export type StarterImportState =
	| { step: "idle" }
	| { step: "busy"; message: string }
	| { step: "preview"; starters: StarterExercise[]; plan: StarterImportPlan }
	| { step: "done"; result: StarterImportResult }
	| { step: "error"; message: string };

function describeError(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * The starter exercise flow (ADR-0023): reads the shipped list, previews what
 * it would add, and on confirm asks for persistent storage and writes in one
 * transaction. Nothing is written before confirm.
 */
export function useStarterImport() {
	const [state, setState] = useState<StarterImportState>({ step: "idle" });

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
		/** Reads the shipped list and shows what adding it does. */
		choose: () =>
			run("Reading the exercise list…", async () => {
				const starters = parseStarterExercises(
					await readBundledStarterExercises(),
				);
				const plan = await planStarterImport(starters);
				setState({ step: "preview", starters, plan });
			}),
		/** Adds the previewed exercises the library still lacks. */
		confirm: (starters: StarterExercise[]) =>
			run("Adding…", async () => {
				await requestPersistentStorage(navigator.storage);
				const result = await addStarterExercises(starters);
				setState({ step: "done", result });
			}),
		reset: () => setState({ step: "idle" }),
	};
}
