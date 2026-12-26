import type { ChangeEvent } from "react";
import type { AnimationImportPlan, AnimationInfo } from "../db/types";
import { useAnimationImport } from "../hooks/useAnimationImport";
import { formatQuantity } from "../lib/quantity";

const FIELD_LABELS: Record<keyof AnimationInfo, string> = {
	primaryMuscles: "muscles",
	secondaryMuscles: "muscles",
	movementPattern: "movement pattern",
	category: "category",
	equipment: "equipment",
	instructions: "instructions",
	instructionsUrl: "link",
};

/** The labels of the fields a match gains, each once, in order. */
function listGainedFields(fields: readonly (keyof AnimationInfo)[]): string[] {
	return [...new Set(fields.map((field) => FIELD_LABELS[field]))];
}

/** The preview's wording for a plan. */
export function describeAnimationPlan(plan: AnimationImportPlan) {
	const replaced = plan.matched.filter((m) => m.replacesAnimation).length;
	const matchedText = `${formatQuantity(plan.matched.length, "exercise", "exercises")} matched`;
	const summary =
		replaced === 0
			? matchedText
			: `${matchedText} (${formatQuantity(replaced, "already has an animation", "already have an animation")}, which is replaced)`;
	return {
		summary,
		matched: plan.matched.map((match) => {
			const gained = listGainedFields(match.filledFields);
			const adds = gained.length > 0 ? ` — adds: ${gained.join(", ")}` : "";
			const archived = match.archived ? " (archived)" : "";
			return {
				key: match.exerciseId,
				text: `${match.exerciseName}${archived}${adds}`,
			};
		}),
		unmatched:
			plan.unmatched.length > 0
				? `Not in your library (skipped): ${plan.unmatched.join(", ")}`
				: undefined,
	};
}

/** Settings → Exercise animations: the included file or a picked JSON, preview, confirm. */
export function AnimationImport() {
	const { state, chooseFile, chooseBundled, confirm, reset } =
		useAnimationImport();

	function pick(e: ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		// Clear it so choosing the same file again fires a change.
		e.target.value = "";
		if (file) chooseFile(file);
	}

	return (
		<div className="stack animation-import">
			<p className="lead">
				Import the included animations, or your own file, to show a pictogram
				for each exercise. Empty muscles, instructions and other details are
				filled in; what you wrote is kept.
			</p>
			{state.step === "idle" && (
				<>
					<button type="button" className="primary" onClick={chooseBundled}>
						Import included animations
					</button>
					<label className="secondary file-pick">
						Import from a file
						<input
							type="file"
							accept=".json,application/json"
							className="visually-hidden"
							onChange={pick}
						/>
					</label>
				</>
			)}
			{state.step === "busy" && (
				<p className="lead" role="status">
					{state.message}
				</p>
			)}
			{state.step === "invalid" && (
				<>
					<p className="error" role="alert">
						This animation file cannot be imported. Fix these problems and try
						again:
					</p>
					<ul className="import-list program-errors">
						{state.errors.map((error) => (
							<li key={error}>{error}</li>
						))}
					</ul>
					<button type="button" className="secondary" onClick={reset}>
						Try another file
					</button>
				</>
			)}
			{state.step === "preview" && (
				<AnimationPreview
					plan={state.plan}
					onConfirm={() => confirm(state.entries)}
					onCancel={reset}
				/>
			)}
			{state.step === "done" && (
				<>
					<p className="notice" role="status">
						Saved{" "}
						{formatQuantity(
							state.result.animationsSaved,
							"animation",
							"animations",
						)}
						.
						{state.result.unmatched.length > 0 &&
							` Skipped ${formatQuantity(state.result.unmatched.length, "name", "names")} not in your library.`}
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
						Try another file
					</button>
				</>
			)}
		</div>
	);
}

type AnimationPreviewProps = {
	plan: AnimationImportPlan;
	onConfirm: () => void;
	onCancel: () => void;
};

/** What the import would do; nothing is written until Confirm. */
function AnimationPreview({
	plan,
	onConfirm,
	onCancel,
}: AnimationPreviewProps) {
	const text = describeAnimationPlan(plan);
	const count = plan.matched.length;
	return (
		<div className="stack">
			<p className="lead">{text.summary}</p>
			{count > 0 && (
				<ul className="import-list">
					{text.matched.map((line) => (
						<li key={line.key}>{line.text}</li>
					))}
				</ul>
			)}
			{text.unmatched && (
				<>
					<p className="warn">{text.unmatched}</p>
					<p className="lead">
						Add the exercise in Exercises with the right measure, or rename it,
						then import again.
					</p>
				</>
			)}
			<button
				type="button"
				className="primary"
				disabled={count === 0}
				onClick={onConfirm}
			>
				Save {formatQuantity(count, "animation", "animations")}
			</button>
			<button type="button" className="secondary" onClick={onCancel}>
				Cancel
			</button>
		</div>
	);
}
