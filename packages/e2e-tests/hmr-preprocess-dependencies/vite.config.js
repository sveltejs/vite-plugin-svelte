import { fileURLToPath } from 'node:url';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const importedCss = fileURLToPath(new URL('./src/imported.css', import.meta.url));

export default defineConfig(() => {
	return {
		plugins: [
			svelte({
				preprocess: [
					vitePreprocess(),
					// without the delay the component usually recompiles before its css is requested
					{ markup: () => new Promise((resolve) => setTimeout(resolve, 300)) }
				]
			})
		],
		css: {
			postcss: {
				plugins: [
					{
						// makes the file a dependency of the compiled css too, not only of the preprocessor
						postcssPlugin: 'shared-dependency',
						Once(_, { result }) {
							result.messages.push({ type: 'dependency', file: importedCss });
						}
					}
				]
			}
		},
		build: {
			minify: false,
			target: 'esnext'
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
