import { defineConfig } from 'vite';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import MagicString from 'magic-string';

/** @returns {import('vite').Plugin} */
function injectLinesBeforeSvelte() {
	return {
		name: 'inject-lines',
		enforce: 'pre',
		transform(code, id) {
			if (!id.endsWith('App.svelte')) {
				return;
			}
			const s = new MagicString(code);
			s.appendRight(code.indexOf('>') + 1, '\n\tlet injected = 1;\n\tlet alsoInjected = 2;');
			return { code: s.toString(), map: s.generateMap({ hires: true }) };
		}
	};
}

export default defineConfig({
	plugins: [injectLinesBeforeSvelte(), svelte({ preprocess: [vitePreprocess({ script: true })] })],
	css: { devSourcemap: true },
	build: { sourcemap: true }
});
