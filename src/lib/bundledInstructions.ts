/**
 * The instructions file the app ships (ADR-0024), as text for
 * `parseInstructionsFile`. Loaded on demand, so it is a separate chunk: it
 * stays out of the start-up bundle, and the service worker precaches it like
 * any other JS chunk, so it imports offline.
 */
export async function readBundledInstructions(): Promise<string> {
	const module = await import("../assets/exercise-instructions.json?raw");
	return module.default;
}
