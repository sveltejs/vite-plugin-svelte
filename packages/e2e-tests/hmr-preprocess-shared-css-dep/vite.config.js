import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const colorFile = fileURLToPath(new URL('./src/color.txt', import.meta.url));

/**
 * replaces `from-file` values with the content of src/color.txt and reports the file as a
 * dependency of every stylesheet, like `@csstools/postcss-global-data` does. This makes it a
 * dependency of both the preprocessed component and its virtual style module.
 *
 * @type {import('postcss').Plugin}
 */
const colorFromFile = {
	postcssPlugin: 'color-from-file',
	Once(root, { result }) {
		result.messages.push({
			type: 'dependency',
			plugin: 'color-from-file',
			file: colorFile,
			parent: result.opts.from
		});
		const color = fs.readFileSync(colorFile, 'utf-8').trim();
		root.walkDecls((decl) => {
			if (decl.value === 'from-file') {
				decl.value = color;
			}
		});
	}
};

export default defineConfig(() => {
	return {
		plugins: [
			svelte({
				preprocess: [
					vitePreprocess(),
					{
						name: 'slow',
						// keep the component busy long enough that the browser requests its style module
						// mid-recompile
						async markup() {
							await new Promise((resolve) => setTimeout(resolve, 300));
						}
					}
				]
			})
		],
		css: {
			postcss: {
				plugins: [colorFromFile]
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
