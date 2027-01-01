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

	it('prebundles again in every environment when the Svelte options change', async () => {
		const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vite-plugin-svelte-'));
		/** @param {Record<string, unknown>} compilerOptions */
		const start = async (compilerOptions) => {
			const api = /** @type {any} */ ({});
			const plugin = /** @type {any} */ (setupOptimizer(api));
			api.options = { prebundleSvelteLibraries: true, compilerOptions };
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
			expect(await start({ dev: true })).toEqual([{ force: true }, { force: true }]);
			expect(await start({ dev: true })).toEqual([{}, {}]);
			expect(await start({ dev: false })).toEqual([{ force: true }, { force: true }]);
		} finally {
			fs.rmSync(cacheDir, { recursive: true, force: true });
		}
	});

	it.each([
		['compilerOptions', { compilerOptions: { css: 'external', experimental: { async: true } } }],
		[
			'dynamicCompileOptions',
			{
				compilerOptions: { css: 'external' },
				dynamicCompileOptions: () => ({ runes: true, experimental: { async: true } })
			}
		]
	])(
		'passes experimental.async from %s to prebundled `.svelte.[jt]s` modules',
		async (_, options) => {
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
		}
	);
});
