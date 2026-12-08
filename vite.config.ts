import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
	plugins: [
		react(),
		VitePWA({
			strategies: "injectManifest",
			srcDir: "src",
			filename: "sw.ts",
			// The service worker is registered as a classic script, so bundle it as one.
			injectManifest: {
				rollupFormat: "iife",
				// jpg: the exercise photos, so they show offline (ADR-0025).
				globPatterns: ["**/*.{js,css,html,jpg}"],
			},
			registerType: "autoUpdate",
			injectRegister: "auto",
			devOptions: { enabled: true, type: "module" },
			manifest: {
				name: "Workout Tracker",
				short_name: "Workout",
				description: "A personal workout log",
				lang: "en",
				start_url: "/",
				scope: "/",
				display: "standalone",
				orientation: "portrait",
				background_color: "#123c32",
				theme_color: "#123c32",
				icons: [
					{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
					{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
					{
						src: "/icons/maskable-512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "maskable",
					},
				],
			},
		}),
	],
});
