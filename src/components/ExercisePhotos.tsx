const POSITIONS = ["start", "end"];

/** The bundled start and end photos of an exercise (ADR-0025). Has no hooks, so it can be called directly in tests. */
export function ExercisePhotos({
	paths,
	exerciseName,
}: {
	paths: readonly string[];
	exerciseName: string;
}) {
	return (
		<div className="exercise-photos">
			{paths.map((path, index) => (
				<img
					key={path}
					src={path}
					alt={`${exerciseName}, ${POSITIONS[index]} position`}
				/>
			))}
		</div>
	);
}
