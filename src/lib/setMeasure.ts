import { SET_MEASURES } from "../db/constants";
import type { MeasureField, SetMeasure, WeightUnit } from "../db/types";
import { formatWeightValue, roundForDisplay } from "./units";
import {
	METRES_PER_KM,
	readDistanceField,
	readKilometresField,
	readMinutesField,
	readRepsField,
	readSecondsField,
	readWeightField,
	SECONDS_PER_MINUTE,
	type SetFieldInput,
} from "./workoutLog";

/**
 * What a set records, per exercise (ADR-0012). The exercise's measure picks
 * which set fields the set row, the Previous column and template planned sets
 * show; the other fields are kept as stored, only hidden. Resolving an
 * exercise's measure (resolveMeasure) lives in src/db/workoutLog.ts, since
 * the writes need it too.
 */

/** Decimal places of a distance in kilometres: whole metres. */
const KM_DECIMALS = 3;

/**
 * Whether a measure shows time in minutes and distance in kilometres, as
 * cardio is, instead of seconds and metres. Storage is the same either way.
 */
function usesCardioUnits(measure: SetMeasure): boolean {
	return measure === "time-distance";
}

/** Whether a value (such as a select's) names a measure. */
export function isSetMeasure(value: unknown): value is SetMeasure {
	return SET_MEASURES.some((measure) => measure === value);
}

/** How the library names a measure. */
export function describeMeasure(measure: SetMeasure): string {
	switch (measure) {
		case "weight-reps":
			return "Weight and reps";
		case "reps":
			return "Reps only";
		case "seconds":
			return "Time (seconds)";
		case "distance":
			return "Distance (metres)";
		case "time-distance":
			return "Time and distance (min, km)";
	}
}

/**
 * A set's time: "45 s" under a minute, else "1:35". Fractional seconds (a
 * Strong import can hold them) are rounded first, so 59.6 shows "1:00".
 */
export function formatSetSeconds(stored: number): string {
	const seconds = Math.round(stored);
	if (seconds < SECONDS_PER_MINUTE) return `${seconds} s`;
	return formatClock(seconds);
}

/** Whole seconds as minutes and seconds, e.g. "1:35". */
function formatClock(seconds: number): string {
	const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
	const rest = seconds % SECONDS_PER_MINUTE;
	return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** A cardio time as its input shows it: "30" for whole minutes, else "32:30". */
function formatMinutesValue(stored: number): string {
	const seconds = Math.round(stored);
	return seconds % SECONDS_PER_MINUTE === 0
		? String(seconds / SECONDS_PER_MINUTE)
		: formatClock(seconds);
}

/** A cardio time, e.g. "30 min" or "32:30". */
export function formatMinutes(stored: number): string {
	const text = formatMinutesValue(stored);
	return text.includes(":") ? text : `${text} min`;
}

function formatKilometresValue(metres: number): string {
	return String(roundForDisplay(metres / METRES_PER_KM, KM_DECIMALS));
}

/** A cardio distance, e.g. "5.2 km". */
export function formatKilometres(metres: number): string {
	return `${formatKilometresValue(metres)} km`;
}

/** A set's distance in metres, e.g. "400 m". */
export function formatDistance(metres: number): string {
	return `${roundForDisplay(metres)} m`;
}

/** A field's column heading in a set grid, e.g. "kg", "Reps", "Sec", "Min". */
export function describeFieldColumn(
	field: MeasureField,
	unit: WeightUnit,
	measure: SetMeasure,
): string {
	switch (field) {
		case "weightKg":
			return unit;
		case "reps":
			return "Reps";
		case "seconds":
			return usesCardioUnits(measure) ? "Min" : "Sec";
		case "distanceM":
			return usesCardioUnits(measure) ? "km" : "m";
	}
}

/** What a field's input is called after the set's name, e.g. "weight (kg)". */
export function describeFieldInput(
	field: MeasureField,
	unit: WeightUnit,
	measure: SetMeasure,
): string {
	switch (field) {
		case "weightKg":
			return `weight (${unit})`;
		case "reps":
			return "reps";
		case "seconds":
			return usesCardioUnits(measure) ? "time (minutes)" : "time (seconds)";
		case "distanceM":
			return usesCardioUnits(measure) ? "distance (km)" : "distance (m)";
	}
}

/** A stored value as an input shows it: weight in the user's unit, time and distance in the measure's. */
export function formatFieldInput(
	field: MeasureField,
	value: number | undefined,
	unit: WeightUnit,
	measure: SetMeasure,
): string {
	if (value === undefined) return "";
	switch (field) {
		case "weightKg":
			return formatWeightValue(value, unit);
		case "distanceM":
			return usesCardioUnits(measure)
				? formatKilometresValue(value)
				: String(roundForDisplay(value));
		case "reps":
			return String(value);
		case "seconds":
			if (usesCardioUnits(measure)) return formatMinutesValue(value);
			// Whole seconds, the only form readSecondsField takes back.
			return String(Math.round(value));
	}
}

/** Reads what was typed into a field's input; weight is typed in the user's unit. */
export function readFieldInput(
	field: MeasureField,
	text: string,
	unit: WeightUnit,
	measure: SetMeasure,
): SetFieldInput {
	switch (field) {
		case "weightKg":
			return readWeightField(text, unit);
		case "reps":
			return readRepsField(text);
		case "seconds":
			return usesCardioUnits(measure)
				? readMinutesField(text)
				: readSecondsField(text);
		case "distanceM":
			return usesCardioUnits(measure)
				? readKilometresField(text)
				: readDistanceField(text);
	}
}
