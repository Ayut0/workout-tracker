import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { PROGRAM_LIMITS } from "../db/constants";
import { findFileSizeProblem, parseProgram } from "../db/programFormat";
import {
	deleteProgramBlock,
	importProgram,
	listImportedProgramBlocks,
	previewProgramImport,
} from "../db/programImport";
import type { ProgramFile, ProgramImportPlan } from "../db/types";
import { requestPersistentStorage } from "../lib/persistentStorage";

/** Where the program import is: pick a file → preview → done. */
export type ProgramImportState =
	| { step: "idle" }
	| { step: "busy"; message: string }
	/** The file is not a valid program; every problem found, with its path. */
	| { step: "invalid"; errors: string[] }
	| { step: "preview"; program: ProgramFile; plan: ProgramImportPlan }
	| { step: "done"; templatesCreated: number; exercisesCreated: number }
	| { step: "error"; message: string };

function describeError(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * The program import flow (ADR-0019): reads and checks the file, previews
 * what it would add, and on confirm asks for persistent storage and adds the
 * templates in one transaction. Nothing is written before confirm.
 */
export function useProgramImport() {
	const [state, setState] = useState<ProgramImportState>({ step: "idle" });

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
		/** Reads and checks a program file and shows what importing it adds. */
		chooseFile: (file: File) =>
			run("Reading the program…", async () => {
				// Before the file is read into memory.
				const tooLarge = findFileSizeProblem(
					file.size,
					PROGRAM_LIMITS.maxFileBytes,
					"a program file",
				);
				if (tooLarge) {
					setState({ step: "invalid", errors: [tooLarge] });
					return;
				}
				const parsed = parseProgram(await file.text());
				if (!parsed.ok) {
					setState({ step: "invalid", errors: parsed.errors });
					return;
				}
				const plan = await previewProgramImport(parsed.program);
				setState({ step: "preview", program: parsed.program, plan });
			}),
		/** Adds the previewed program's templates. */
		confirm: (program: ProgramFile) =>
			run("Importing…", async () => {
				await requestPersistentStorage(navigator.storage);
				const result = await importProgram(program);
				if (!result.ok) {
					// Imported elsewhere since the preview: show it as the preview would.
					const plan = await previewProgramImport(program);
					setState({ step: "preview", program, plan });
					return;
				}
				setState({
					step: "done",
					templatesCreated: result.templatesCreated,
					exercisesCreated: result.exercisesCreated,
				});
			}),
		reset: () => setState({ step: "idle" }),
	};
}

/** Imported program blocks, live; undefined while loading. */
export function useImportedProgramBlocks() {
	return useLiveQuery(() => listImportedProgramBlocks(), []);
}

/** Deletes an imported block's templates; resolves to how many went. */
export function removeProgramBlock(
	programId: string,
	block: number,
): Promise<number> {
	return deleteProgramBlock(programId, block);
}
