/**
 * The starter exercise list the app ships (ADR-0023), as text for
 * `parseStarterExercises`. Loaded on demand like the bundled animations, so
 * it stays out of the start-up bundle and the service worker precaches it.
 */
export async function readBundledStarterExercises(): Promise<string> {
	const module = await import("../assets/starter-exercises.json?raw");
	return module.default;
}
