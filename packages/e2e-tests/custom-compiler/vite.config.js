import { svelte } from '@sveltejs/vite-plugin-svelte';
import * as svelteCompiler from 'svelte/compiler';
import { defineConfig } from 'vite';

/** @param {string} source */
const mark = (source) => source.replaceAll('__COMPILER__', 'custom compiler');

/** @type {import('@sveltejs/vite-plugin-svelte').Options['compiler']} */
const compiler = {
	compile: (source, options) => svelteCompiler.compile(mark(source), options),
	compileModule: (source, options) => svelteCompiler.compileModule(mark(source), options),
	preprocess: svelteCompiler.preprocess
};

export default defineConfig(() => {
	return {
		plugins: [svelte({ compiler })],
		build: {
			// make build faster by skipping transforms and minification
			target: 'esnext',
			minify: false
		},
		server: {
			watch: {
				// During tests we edit the files too fast and sometimes chokidar
				// misses change events, so enforce polling for consistency
				usePolling: true,
				interval: 100
			}
		}
	};
});
