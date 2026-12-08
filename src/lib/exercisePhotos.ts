import { normalizeExerciseName } from "../db";

/**
 * Block-1 exercise name → free-exercise-db id (ADR-0025). Hand-made, and each
 * photo was looked at: an exercise with no good match is left out, and a near
 * miss (another grip, equipment or movement) goes in only if the owner accepts
 * it. The JPGs are in `public/exercise-photos/<id>/`, copied unchanged from
 * yuhonas/free-exercise-db (Unlicense) at commit 1932bd8.
 */
export const EXERCISE_PHOTO_IDS: Readonly<Record<string, string>> = {
	"Arnold Press (Dumbbell)": "Arnold_Dumbbell_Press",
	"Bench Press (Barbell)": "Barbell_Bench_Press_-_Medium_Grip",
	"Bike Sprint": "Bicycling_Stationary",
	"Broad Jump": "Standing_Long_Jump",
	"Bulgarian Split Squat": "Split_Squat_with_Dumbbells",
	"Chin Up": "Chin-Up",
	"Deadlift (Barbell)": "Barbell_Deadlift",
	"Goblet Squat Hold": "Goblet_Squat",
	"Hammer Curl (Dumbbell)": "Hammer_Curls",
	// Accepted near miss: named a calf stretch, but the pose is ours.
	"Hamstring Stretch": "Standing_Gastrocnemius_Calf_Stretch",
	"Hanging Knee Raise": "Hanging_Leg_Raise",
	"Incline Bench Press (Dumbbell)": "Incline_Dumbbell_Press",
	"Iso-Lateral Row (Machine)": "Leverage_Iso_Row",
	"Lat Pulldown (Cable)": "Wide-Grip_Lat_Pulldown",
	"Lateral Bound": "Lateral_Bound",
	"Lateral Raise (Dumbbell)": "Side_Lateral_Raise",
	"Pallof Press": "Pallof_Press",
	// Accepted near miss: the same ankle hop, with a rope.
	"Pogo Jump": "Rope_Jumping",
	"Preacher Curl (Machine)": "Machine_Preacher_Curls",
	"Reverse Fly (Machine)": "Reverse_Machine_Flyes",
	"Romanian Deadlift (Barbell)": "Romanian_Deadlift",
	"Seated Leg Curl (Machine)": "Seated_Leg_Curl",
	"Side Plank": "Side_Bridge",
	"Single Arm DB Bench Press": "One_Arm_Dumbbell_Bench_Press",
	"Single Arm Row (Dumbbell)": "One-Arm_Dumbbell_Row",
	"Single Leg Glute Bridge": "Single_Leg_Glute_Bridge",
	"Squat (Barbell)": "Barbell_Squat",
	"Triceps Extension": "Triceps_Pushdown",
	"Triceps Extension (Dumbbell)": "Standing_Dumbbell_Triceps_Extension",
	// Accepted near miss: starts in a deeper crouch.
	"Vertical Jump": "Rocket_Jump",
	"World's Greatest Stretch": "Worlds_Greatest_Stretch",
};

const photoIdByKey: ReadonlyMap<string, string> = new Map(
	Object.entries(EXERCISE_PHOTO_IDS).map(([name, id]) => [
		normalizeExerciseName(name),
		id,
	]),
);

/** The two photos (start and end) of the exercise with this name, if any. */
export function findExercisePhotos(
	name: string,
): readonly string[] | undefined {
	const id = photoIdByKey.get(normalizeExerciseName(name));
	if (id === undefined) return undefined;
	return [0, 1].map((frame) => `/exercise-photos/${id}/${frame}.jpg`);
}
