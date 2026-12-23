import { describe, expect, it } from "vitest";
import { MEASURE_FIELDS } from "../db/constants";
import { resolveMeasure } from "../db/workoutLog";
import {
	describeFieldColumn,
	describeFieldInput,
	describeMeasure,
	formatDistance,
	formatFieldInput,
	formatSetSeconds,
	isSetMeasure,
	readFieldInput,
} from "./setMeasure";

describe("resolveMeasure", () => {
	it("is weight and reps when the exercise stores none", () => {
		expect(resolveMeasure({})).toBe("weight-reps");
		expect(resolveMeasure(undefined)).toBe("weight-reps");
	});

	it("is the exercise's own measure", () => {
		expect(resolveMeasure({ measure: "seconds" })).toBe("seconds");
		expect(resolveMeasure({ measure: "distance" })).toBe("distance");
		expect(resolveMeasure({ measure: "reps" })).toBe("reps");
	});
});

describe("MEASURE_FIELDS", () => {
	it("names the set fields each measure shows", () => {
		expect(MEASURE_FIELDS["weight-reps"]).toEqual(["weightKg", "reps"]);
		expect(MEASURE_FIELDS.reps).toEqual(["reps"]);
		expect(MEASURE_FIELDS.seconds).toEqual(["seconds"]);
		expect(MEASURE_FIELDS.distance).toEqual(["distanceM"]);
		expect(MEASURE_FIELDS["time-distance"]).toEqual(["seconds", "distanceM"]);
	});
});

describe("isSetMeasure", () => {
	it("accepts only the known measures", () => {
		expect(isSetMeasure("weight-reps")).toBe(true);
		expect(isSetMeasure("distance")).toBe(true);
		expect(isSetMeasure("calories")).toBe(false);
		expect(isSetMeasure(undefined)).toBe(false);
	});
});

describe("describeMeasure", () => {
	it("labels every measure", () => {
		expect(describeMeasure("weight-reps")).toBe("Weight and reps");
		expect(describeMeasure("reps")).toBe("Reps only");
		expect(describeMeasure("seconds")).toBe("Time (seconds)");
		expect(describeMeasure("distance")).toBe("Distance (metres)");
		expect(describeMeasure("time-distance")).toBe(
			"Time and distance (min, km)",
		);
	});
});

describe("formatSetSeconds", () => {
	it("shows seconds under a minute, else minutes and seconds", () => {
		expect(formatSetSeconds(45)).toBe("45 s");
		expect(formatSetSeconds(0)).toBe("0 s");
		expect(formatSetSeconds(60)).toBe("1:00");
		expect(formatSetSeconds(95)).toBe("1:35");
	});

	it("rounds fractional seconds, carrying into the minute", () => {
		expect(formatSetSeconds(65.5)).toBe("1:06");
		expect(formatSetSeconds(59.6)).toBe("1:00");
		expect(formatSetSeconds(44.4)).toBe("44 s");
	});
});

describe("set field inputs", () => {
	it("head each column for the user's unit", () => {
		expect(describeFieldColumn("weightKg", "lb", "weight-reps")).toBe("lb");
		expect(describeFieldColumn("reps", "kg", "reps")).toBe("Reps");
		expect(describeFieldColumn("seconds", "kg", "seconds")).toBe("Sec");
		expect(describeFieldColumn("distanceM", "kg", "distance")).toBe("m");
		expect(describeFieldInput("weightKg", "kg", "weight-reps")).toBe(
			"weight (kg)",
		);
		expect(describeFieldInput("seconds", "kg", "seconds")).toBe(
			"time (seconds)",
		);
		expect(describeFieldInput("distanceM", "kg", "distance")).toBe(
			"distance (m)",
		);
	});

	it("show stored values, weight in the user's unit", () => {
		expect(formatFieldInput("weightKg", 100, "lb", "weight-reps")).toBe(
			"220.5",
		);
		expect(formatFieldInput("reps", 8, "kg", "reps")).toBe("8");
		expect(formatFieldInput("seconds", 90, "kg", "seconds")).toBe("90");
		expect(formatFieldInput("distanceM", 20.25, "kg", "distance")).toBe("20.3");
		expect(formatFieldInput("seconds", undefined, "kg", "seconds")).toBe("");
	});

	it("show fractional seconds as a whole number the field reads back", () => {
		for (const stored of [65.5, 59.6, 0.4, 90]) {
			const shown = formatFieldInput("seconds", stored, "kg", "seconds");
			expect(shown).toBe(String(Math.round(stored)));
			expect(readFieldInput("seconds", shown, "kg", "seconds")).toEqual({
				ok: true,
				value: Math.round(stored),
			});
		}
	});

	it("read typed text with each field's rules", () => {
		expect(readFieldInput("weightKg", "10", "kg", "weight-reps")).toEqual({
			ok: true,
			value: 10,
		});
		expect(readFieldInput("reps", "8.5", "kg", "reps")).toEqual({ ok: false });
		expect(readFieldInput("seconds", "1:30", "kg", "seconds")).toEqual({
			ok: true,
			value: 90,
		});
		expect(readFieldInput("distanceM", "40,5", "kg", "distance")).toEqual({
			ok: true,
			value: 40.5,
		});
		expect(readFieldInput("distanceM", "", "kg", "distance")).toEqual({
			ok: true,
			value: undefined,
		});
	});
});

describe("formatDistance", () => {
	it("shows metres, to one decimal place at most", () => {
		expect(formatDistance(400)).toBe("400 m");
		expect(formatDistance(20.25)).toBe("20.3 m");
	});
});

describe("time and distance (cardio)", () => {
	const M = "time-distance";

	it("heads and names the fields in minutes and kilometres", () => {
		expect(describeFieldColumn("seconds", "kg", M)).toBe("Min");
		expect(describeFieldColumn("distanceM", "kg", M)).toBe("km");
		expect(describeFieldInput("seconds", "kg", M)).toBe("time (minutes)");
		expect(describeFieldInput("distanceM", "kg", M)).toBe("distance (km)");
	});

	it.each([
		["30", 1800],
		["32.5", 1950],
		["32,5", 1950],
		["32:30", 1950],
		["90", 5400],
		["1440", 86_400],
		["", undefined],
	])("reads the time %j as %s seconds", (text, value) => {
		expect(readFieldInput("seconds", text, "kg", M)).toEqual({
			ok: true,
			value,
		});
	});

	it.each(["1441", "32:5", "abc", "-1", "9".repeat(400)])(
		"rejects the time %j",
		(text) => {
			expect(readFieldInput("seconds", text, "kg", M)).toEqual({ ok: false });
		},
	);

	it.each([
		["5", 5000],
		["5.25", 5250],
		["5,123", 5123],
		["1000", 1_000_000],
		["", undefined],
	])("reads the distance %j as %s metres", (text, value) => {
		expect(readFieldInput("distanceM", text, "kg", M)).toEqual({
			ok: true,
			value,
		});
	});

	it.each(["1001", "5 km", "9".repeat(400)])(
		"rejects the distance %j",
		(text) => {
			expect(readFieldInput("distanceM", text, "kg", M)).toEqual({
				ok: false,
			});
		},
	);

	it("shows stored values in a form the inputs read back", () => {
		for (const [field, stored, shown] of [
			["seconds", 1200, "20"],
			["seconds", 1950, "32:30"],
			["seconds", 45, "0:45"],
			["distanceM", 5250, "5.25"],
			["distanceM", 5123, "5.123"],
		] as const) {
			expect(formatFieldInput(field, stored, "kg", M)).toBe(shown);
			expect(readFieldInput(field, shown, "kg", M)).toEqual({
				ok: true,
				value: stored,
			});
		}
	});
});
