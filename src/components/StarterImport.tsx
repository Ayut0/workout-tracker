import type { StarterImportPlan } from "../db/types";
import { useStarterImport } from "../hooks/useStarterImport";

function formatCount(count: number, singular: string, plural: string): string {
	return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

/** The preview's wording for a plan. */
export function describeStarterPlan(plan: StarterImportPlan) {
	const adds = formatCount(plan.toAdd.length, "exercise", "exercises");
	const had = plan.alreadyInLibrary.length.toLocaleString();
	return {
		summary: `Adds ${adds}; ${had} already in your library.`,
		toAdd: plan.toAdd.map((starter) => starter.name),
	};
}

/** Settings → Starter exercises: the included list, preview, confirm. */
export function StarterImport() {
	const { state, choose, confirm, reset } = useStarterImport();

	return (
		<div className="stack">
			<p className="lead">
				Add a ready-made list of exercises, so you do not have to type them.
				Exercises you already have are left as they are.
			</p>
			{state.step === "idle" && (
				<button type="button" className="primary" onClick={choose}>
					Add starter exercises
				</button>
			)}
			{state.step === "busy" && (
				<p className="lead" role="status">
					{state.message}
				</p>
			)}
			{state.step === "preview" && (
				<StarterPreview
					plan={state.plan}
					onConfirm={() => confirm(state.starters)}
					onCancel={reset}
				/>
			)}
			{state.step === "done" && (
				<>
					<p className="notice" role="status">
						Added {formatCount(state.result.added, "exercise", "exercises")}.
						Next, tap “Import included animations” under Exercise animations to
						add the pictograms and fill in muscles and instructions.
					</p>
					<button type="button" className="secondary" onClick={reset}>
						Done
					</button>
				</>
			)}
			{state.step === "error" && (
				<>
					<p className="error" role="alert">
						Could not add the exercises: {state.message}
					</p>
					<button type="button" className="secondary" onClick={reset}>
						Try again
					</button>
				</>
			)}
		</div>
	);
}

type StarterPreviewProps = {
	plan: StarterImportPlan;
	onConfirm: () => void;
	onCancel: () => void;
};

/** What adding would do; nothing is written until Confirm. */
function StarterPreview({ plan, onConfirm, onCancel }: StarterPreviewProps) {
	const text = describeStarterPlan(plan);
	const count = text.toAdd.length;
	return (
		<div className="stack">
			<p className="lead">{text.summary}</p>
			{count > 0 && (
				<ul className="import-list">
					{text.toAdd.map((name) => (
						<li key={name}>{name}</li>
					))}
				</ul>
			)}
			<button
				type="button"
				className="primary"
				disabled={count === 0}
				onClick={onConfirm}
			>
				Add {formatCount(count, "exercise", "exercises")}
			</button>
			<button type="button" className="secondary" onClick={onCancel}>
				Cancel
			</button>
		</div>
	);
}
