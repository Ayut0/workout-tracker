/**
 * The animation file the app ships (ADR-0022), as text for
 * `parseAnimationFile`. Loaded on demand, so it is a separate chunk: it stays
 * out of the start-up bundle, and the service worker precaches it like any
 * other JS chunk, so it imports offline.
 */
export async function readBundledAnimations(): Promise<string> {
	const module = await import("../assets/exercise-animations.json?raw");
	return module.default;
}
