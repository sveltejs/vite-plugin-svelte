import * as svelteCompiler from 'svelte/compiler';

/** @param {string} source */
const mark = (source) =>
	source
		.replaceAll('__COMPILER__', 'custom compiler')
		// in e2e-test-dep-svelte-module, which is prebundled during dev
		.replaceAll('local count is', 'local count from custom compiler is')
		.replaceAll('count++', 'count += 10');

/** @type {import('@sveltejs/vite-plugin-svelte').Options['compiler']} */
const compiler = {
	compile: (source, options) => svelteCompiler.compile(mark(source), options),
	compileModule: (source, options) => svelteCompiler.compileModule(mark(source), options),
	preprocess: (source, preprocessors, options) =>
		svelteCompiler.preprocess(
			source
				.replaceAll('__PREPROCESS__', 'custom preprocess')
				.replaceAll('count is {counter.count}', 'shared count is {counter.count}'),
			preprocessors,
			options
		)
};

/** @type {import('@sveltejs/vite-plugin-svelte').SvelteConfig} */
export default {
	// the plugin preprocesses only when there is a preprocessor
	preprocess: [{ name: 'noop' }],
	vitePlugin: { compiler }
};
