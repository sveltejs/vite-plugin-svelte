import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

	it.each([
		['compilerOptions', { dev: true }, { dev: false }],
		['dynamicCompileOptions', () => ({ dev: true }), () => ({ dev: false })]
	])('prebundles again in every environment when %s changes', async (key, before, after) => {
		const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vite-plugin-svelte-'));
		/** @param {unknown} value */
		const start = async (value) => {
			const api = /** @type {any} */ ({});
			const plugin = /** @type {any} */ (setupOptimizer(api));
			api.options = { prebundleSvelteLibraries: true, [key]: value };
			const config = {
				cacheDir,
				optimizeDeps: {},
				environments: { client: { optimizeDeps: {} }, ssr: { optimizeDeps: {} } }
			};
			plugin.configResolved(config);
			await plugin.buildStart();
			return [config.environments.client, config.environments.ssr].map((e) => e.optimizeDeps);
		};
		try {
			expect(await start(before)).toEqual([{ force: true }, { force: true }]);
			expect(await start(before)).toEqual([{}, {}]);
			expect(await start(after)).toEqual([{ force: true }, { force: true }]);
		} finally {
			fs.rmSync(cacheDir, { recursive: true, force: true });
		}
	});

	const async = { experimental: { async: true } };
	it.each([
		{ compilerOptions: async },
		{ compilerOptions: {}, dynamicCompileOptions: () => ({ runes: true, ...async }) }
	])('passes experimental.async to prebundled `.svelte.[jt]s` modules', async (options) => {
		const api = /** @type {any} */ ({});
		const plugin = /** @type {any} */ (setupOptimizer(api));
		const { optimizeDeps } = plugin.configEnvironment('client', { consumer: 'client' });
		api.options = options;
		plugin.configResolved({ optimizeDeps: {}, environments: {} });
		const modulePlugin = optimizeDeps.rolldownOptions.plugins.find(
			(/** @type {any} */ p) => p.name === 'vite-plugin-svelte:optimize-module'
		);
		modulePlugin.options({ plugins: [] });
		const result = await modulePlugin.transform.handler(
			'const x = $derived(await Promise.resolve(1));\nexport function get() {\n\treturn x;\n}',
			'/node_modules/dep/async.svelte.js'
		);
		expect(result.code).toContain('$.async_derived');
	});
});
