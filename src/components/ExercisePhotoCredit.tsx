/** Names where the bundled photos came from (ADR-0025). Both are Unlicense, so this is courtesy. */
export function ExercisePhotoCredit() {
	return (
		<p className="lead">
			Photos of exercises without an animation come from{" "}
			<a
				href="https://github.com/yuhonas/free-exercise-db"
				target="_blank"
				rel="noopener noreferrer"
			>
				free-exercise-db
			</a>
			, which builds on{" "}
			<a
				href="https://github.com/wrkout/exercises.json"
				target="_blank"
				rel="noopener noreferrer"
			>
				wrkout/exercises.json
			</a>
			.
		</p>
	);
}
