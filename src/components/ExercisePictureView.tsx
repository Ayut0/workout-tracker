import type { ExercisePicture } from "../lib/exercisePicture";
import { ExercisePhotos } from "./ExercisePhotos";
import { ExercisePictogram } from "./ExercisePictogram";

/** Draws an exercise's pictogram or photos, whichever `useExercisePicture` found. */
export function ExercisePictureView({
	picture,
	exerciseName,
}: {
	picture: ExercisePicture;
	exerciseName: string;
}) {
	return picture.kind === "animation" ? (
		<ExercisePictogram
			animation={picture.animation}
			exerciseName={exerciseName}
		/>
	) : (
		<ExercisePhotos paths={picture.paths} exerciseName={exerciseName} />
	);
}
