import type { InstructionsImportPlan } from "../db/types";
import { useInstructionsImport } from "../hooks/useInstructionsImport";
import { formatQuantity } from "../lib/quantity";

/** The preview's wording for a plan. */
export function describeInstructionsPlan(plan: InstructionsImportPlan) {
	const gaining = plan.matched.filter((m) => m.filledFields.length > 0);
	const kept = plan.matched.length - gaining.length;
	const gainText =
		gaining.length === 0
			? "Nothing to add."
			: `${formatQuantity(gaining.length, "exercise gains", "exercises gain")} instructions.`;
	let keptText = "";
	if (kept > 0) {
		keptText =
			gaining.length === 0
				? ` ${formatQuantity(kept, "already has", "already have")} instructions and ${kept === 1 ? "is" : "are"} kept.`
				: ` ${formatQuantity(kept, "already has them and is", "already have them and are")} kept.`;
	}
	return {
		summary: `${gainText}${keptText}`,
		gaining: gaining.map((match) => ({
			key: match.exerciseId,
			text: `${match.exerciseName}${match.archived ? " (archived)" : ""}`,
		})),
		unmatched:
			plan.unmatched.length > 0
				? `Not in your library (skipped): ${plan.unmatched.join(", ")}`
				: undefined,
	};
}

/** Settings → Exercise instructions: the included file, preview, confirm. */
export function InstructionsImport() {
	const { state, choose, confirm, reset } = useInstructionsImport();

	return (
		<div className="stack">
			<p className="lead">
				Add how-to instructions to the exercises in your library that have none.
				What you wrote is kept.
			</p>
			{state.step === "idle" && (
				<button type="button" className="primary" onClick={choose}>
					Import included instructions
				</button>
			)}
			{state.step === "busy" && (
				<p className="lead" role="status">
					{state.message}
				</p>
			)}
			{state.step === "preview" && (
				<InstructionsPreview
					plan={state.plan}
					onConfirm={() => confirm(state.entries)}
					onCancel={reset}
				/>
			)}
			{state.step === "done" && (
				<>
					<p className="notice" role="status">
						Added instructions to{" "}
						{formatQuantity(
							state.result.exercisesUpdated,
							"exercise",
							"exercises",
						)}
						.
					</p>
					<button type="button" className="secondary" onClick={reset}>
						Done
					</button>
				</>
			)}
			{state.step === "error" && (
				<>
					<p className="error" role="alert">
						Could not import: {state.message}
					</p>
					<button type="button" className="secondary" onClick={reset}>
						Try again
					</button>
				</>
			)}
		</div>
	);
}

type InstructionsPreviewProps = {
	plan: InstructionsImportPlan;
	onConfirm: () => void;
	onCancel: () => void;
};

/** What the import would do; nothing is written until Confirm. */
function InstructionsPreview({
	plan,
	onConfirm,
	onCancel,
}: InstructionsPreviewProps) {
	const text = describeInstructionsPlan(plan);
	const count = text.gaining.length;
	return (
		<div className="stack">
			<p className="lead">{text.summary}</p>
			{count > 0 && (
				<ul className="import-list">
					{text.gaining.map((line) => (
						<li key={line.key}>{line.text}</li>
					))}
				</ul>
			)}
			{text.unmatched && <p className="warn">{text.unmatched}</p>}
			<button
				type="button"
				className="primary"
				disabled={count === 0}
				onClick={onConfirm}
			>
				Add to {formatQuantity(count, "exercise", "exercises")}
			</button>
			<button type="button" className="secondary" onClick={onCancel}>
				Cancel
			</button>
		</div>
	);
}
