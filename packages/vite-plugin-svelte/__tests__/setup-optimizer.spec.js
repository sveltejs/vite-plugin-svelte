import { describe, it, expect } from 'vitest';
import { setupOptimizer } from '../src/plugins/setup-optimizer.js';

const compiler = { compile() {}, compileModule() {}, preprocess() {} };

/**
 * The names of the prebundle plugins, which Vite puts in each environment's optimizer cache key,
 * after the config is resolved with `options`
 * @param {Record<string, unknown>} options
 */
function names(options) {
	const api = /** @type {any} */ ({});
	const plugin = /** @type {any} */ (setupOptimizer(api));
	const { optimizeDeps } = plugin.configEnvironment('ssr', { consumer: 'server' });
	api.options = options;
	plugin.configResolved({ optimizeDeps: {}, environments: {} });
	return optimizeDeps.rolldownOptions.plugins.map((/** @type {any} */ p) => p.name);
}

describe('setupOptimizer', () => {
	it('keeps the prebundle cache key without a custom compiler', () => {
		expect(names({})).toEqual([
			'vite-plugin-svelte:optimize',
			'vite-plugin-svelte:optimize-module'
		]);
		expect(names({ prebundleSvelteLibraries: false })).toEqual(names({}));
	});

	it('changes the prebundle cache key on every start with a custom compiler', () => {
		for (const prebundleSvelteLibraries of [true, false]) {
			const first = names({ compiler, prebundleSvelteLibraries });
			const second = names({ compiler, prebundleSvelteLibraries });
			expect(first).not.toEqual(names({}));
			expect(second).not.toEqual(first);
		}
	});
});
