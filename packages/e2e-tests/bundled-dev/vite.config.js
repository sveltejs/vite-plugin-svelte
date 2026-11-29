import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig(() => {
	return {
		plugins: [svelte()],
		build: {
			minify: false,
			target: 'esnext'
		},
		experimental: {
			bundledDev: true
		},
		server: {
			watch: {
				// chokidar misses fast edits made by tests without polling
				usePolling: true,
				interval: 100
			}
		}
	};
});
