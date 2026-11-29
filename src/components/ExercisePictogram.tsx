import { useEffect, useRef, useState } from "react";
import type { ExerciseAnimation } from "../db/types";
import {
	advanceElapsed,
	buildPictogramScene,
	getPhase,
	type PictogramScene,
	type PictogramShape,
	type PictogramToken,
} from "../lib/pictogram";

const TOKEN_COLORS: Record<PictogramToken, string> = {
	ink: "var(--pict-ink)",
	far: "var(--pict-far)",
	prop: "var(--pict-prop)",
	env: "var(--pict-env)",
	line: "var(--pict-line)",
	surface: "var(--surface)",
	none: "none",
};

const SPEEDS = [0.5, 1] as const;

function renderShape(shape: PictogramShape, index: number) {
	switch (shape.kind) {
		case "line":
			return (
				<line
					key={index}
					x1={shape.x1}
					y1={shape.y1}
					x2={shape.x2}
					y2={shape.y2}
					stroke={TOKEN_COLORS[shape.stroke]}
					strokeWidth={shape.strokeWidth}
					strokeLinecap={shape.linecap}
					opacity={shape.opacity}
				/>
			);
		case "polygon":
			return (
				<polygon
					key={index}
					points={shape.points.map((p) => p.join(",")).join(" ")}
					fill={TOKEN_COLORS[shape.fill]}
					stroke={TOKEN_COLORS[shape.stroke]}
					strokeWidth={shape.strokeWidth}
					strokeLinejoin={shape.linejoin}
				/>
			);
		case "rect":
			return (
				<rect
					key={index}
					x={shape.x}
					y={shape.y}
					width={shape.w}
					height={shape.h}
					rx={shape.rx}
					fill={TOKEN_COLORS[shape.fill]}
				/>
			);
		case "circle":
			return (
				<circle
					key={index}
					cx={shape.cx}
					cy={shape.cy}
					r={shape.r}
					fill={TOKEN_COLORS[shape.fill]}
					stroke={shape.stroke ? TOKEN_COLORS[shape.stroke] : undefined}
					strokeWidth={shape.strokeWidth}
				/>
			);
	}
}

/** One frame of a pictogram as SVG. Has no hooks, so it can be called directly in tests. */
export function PictogramFigure({
	scene,
	label,
}: {
	scene: PictogramScene;
	label: string;
}) {
	const [x, y, w, h] = scene.viewBox;
	return (
		<svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={label}>
			{scene.shapes.map(renderShape)}
		</svg>
	);
}

function checkPrefersReducedMotion(): boolean {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A looping pictogram of the exercise with play/pause, speed and equipment controls. */
export function ExercisePictogram({
	animation,
	exerciseName,
}: {
	animation: ExerciseAnimation;
	exerciseName: string;
}) {
	const [playing, setPlaying] = useState(() => !checkPrefersReducedMotion());
	const [speed, setSpeed] = useState<number>(1);
	const [showProps, setShowProps] = useState(true);
	const [phase, setPhase] = useState(0);
	const elapsedRef = useRef(0);
	const { exerciseId, durationMs } = animation;
	const loadedRef = useRef(exerciseId);

	useEffect(() => {
		if (loadedRef.current !== exerciseId) {
			loadedRef.current = exerciseId;
			elapsedRef.current = 0;
			setPhase(0);
		}
		if (!playing) return;
		let last: number | null = null;
		let frame = requestAnimationFrame(function tick(now) {
			elapsedRef.current = advanceElapsed(
				elapsedRef.current,
				last === null ? 0 : now - last,
				{ playing, speed },
			);
			last = now;
			setPhase(getPhase(elapsedRef.current, durationMs));
			frame = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(frame);
	}, [exerciseId, durationMs, playing, speed]);

	const scene = buildPictogramScene(animation, phase, { showProps });

	return (
		<div className="pictogram-view">
			<div className="pictogram">
				<PictogramFigure scene={scene} label={`${exerciseName} animation`} />
			</div>
			<div className="pictogram-controls">
				<button
					type="button"
					className={playing ? "chip on" : "chip"}
					aria-pressed={playing}
					onClick={() => setPlaying(!playing)}
				>
					{playing ? "Pause" : "Play"}
				</button>
				{SPEEDS.map((s) => (
					<button
						key={s}
						type="button"
						className={speed === s ? "chip on" : "chip"}
						aria-pressed={speed === s}
						onClick={() => setSpeed(s)}
					>
						{s}×
					</button>
				))}
				<button
					type="button"
					className={showProps ? "chip on" : "chip"}
					aria-pressed={showProps}
					onClick={() => setShowProps(!showProps)}
				>
					Equipment
				</button>
			</div>
		</div>
	);
}
