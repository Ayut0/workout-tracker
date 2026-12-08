import { useEffect, useState } from "react";

/** Measures the heights iOS reports, to find why the tab bar sits too high. */
function readViewport(): string {
	const probe = document.createElement("div");
	probe.style.cssText =
		"position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom)";
	document.body.appendChild(probe);
	const safeBottom = getComputedStyle(probe).paddingBottom;
	const heights = ["100vh", "100dvh", "100svh", "100lvh"].map((unit) => {
		probe.style.height = unit;
		return `${unit}=${probe.getBoundingClientRect().height}`;
	});
	probe.remove();
	const standalone = "standalone" in navigator && navigator.standalone === true;
	return [
		`inner=${window.innerWidth}x${window.innerHeight}`,
		`visual=${Math.round(window.visualViewport?.height ?? 0)}`,
		`screen=${window.screen.width}x${window.screen.height}`,
		`client=${document.documentElement.clientHeight}`,
		...heights,
		`safeBottom=${safeBottom}`,
		`standalone=${standalone}`,
	].join("\n");
}

/** Shown only with `?debug=1`; remove once the tab bar position is fixed. */
export function ViewportDebug() {
	const [text, setText] = useState("");

	useEffect(() => {
		const update = () => setText(readViewport());
		update();
		window.addEventListener("resize", update);
		return () => window.removeEventListener("resize", update);
	}, []);

	return (
		<pre
			style={{
				position: "fixed",
				top: 40,
				left: 8,
				zIndex: 99,
				margin: 0,
				padding: 6,
				font: "11px/1.3 monospace",
				color: "#fff",
				background: "rgba(0,0,0,0.75)",
				pointerEvents: "none",
			}}
		>
			{text}
		</pre>
	);
}
