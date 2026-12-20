import { describe, it, expect } from 'vitest';
import { setupOptimizer } from '../src/plugins/setup-optimizer.js';

/**
 * @param {Record<string, unknown>} options
 */
function setup(options) {
	const api = /** @type {any} */ ({});
	const plugin = /** @type {any} */ (setupOptimizer(api));
	const { optimizeDeps } = plugin.configEnvironment('client', { consumer: 'client' });
	api.options = options;
	return { plugin, names: () => optimizeDeps.rolldownOptions.plugins.map((p) => p.name) };
}

describe('setupOptimizer', () => {
	it('names the prebundle plugins after a custom compiler, which keys each environment cache', () => {
		const compiler = { compile() {}, compileModule() {}, preprocess() {} };
		expect(setup({}).names()).toEqual([
			'vite-plugin-svelte:optimize',
			'vite-plugin-svelte:optimize-module'
		]);
		expect(setup({ compiler }).names()).toEqual([
			'vite-plugin-svelte:optimize:custom-compiler',
			'vite-plugin-svelte:optimize-module:custom-compiler'
		]);
	});

	it('prebundles again with a custom compiler even without prebundleSvelteLibraries', async () => {
		const compiler = { compile() {}, compileModule() {}, preprocess() {} };
		const { plugin } = setup({ compiler, prebundleSvelteLibraries: false });
		const config = {
			optimizeDeps: {},
			environments: { client: { optimizeDeps: {} }, ssr: { optimizeDeps: {} } }
		};
		plugin.configResolved(config);
		await plugin.buildStart();
		expect(config.optimizeDeps).toEqual({ force: true });
		expect(config.environments.client.optimizeDeps).toEqual({ force: true });
		expect(config.environments.ssr.optimizeDeps).toEqual({ force: true });
	});
});
