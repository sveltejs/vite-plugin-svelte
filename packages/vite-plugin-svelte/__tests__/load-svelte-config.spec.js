import fs from 'node:fs';
import path from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';
import { loadSvelteConfig } from '../src/index.js';
import { log } from '../src/utils/log.js';

function createRoot() {
	const root = fs.mkdtempSync(path.resolve('config-test-'));
	onTestFinished(() => fs.rmSync(root, { recursive: true }));
	return root;
}

it('loads the Svelte config without evaluating the Vite config', async () => {
	const root = createRoot();
	const configFile = path.join(root, 'svelte.config.js');
	fs.writeFileSync(
		path.join(root, 'vite.config.js'),
		`
		import fs from 'node:fs';
		fs.writeFileSync(new URL('./vite-loaded', import.meta.url), 'x');
		export default {};
	`
	);
	fs.writeFileSync(configFile, 'export default { vitePlugin: { emitCss: false } }');
	expect(await loadSvelteConfig({ root })).toEqual({ configFile, vitePlugin: { emitCss: false } });

	fs.writeFileSync(configFile, 'export default { vitePlugin: { emitCss: true } }');
	fs.utimesSync(configFile, 1, 1);
	expect(await loadSvelteConfig({ root })).toEqual({ configFile, vitePlugin: { emitCss: true } });
	expect(fs.existsSync(path.join(root, 'vite-loaded'))).toBe(false);
});

it('treats a custom filename as a Svelte config and evaluates it only once', async () => {
	const root = createRoot();
	const configFile = path.join(root, 'custom.mjs');
	fs.writeFileSync(
		configFile,
		`
		import fs from 'node:fs';
		fs.appendFileSync(new URL('./loads', import.meta.url), 'x');
		export default { extensions: ['.custom'] };
	`
	);
	expect(await loadSvelteConfig({ root }, { configFile: 'custom.mjs' })).toEqual({
		configFile,
		extensions: ['.custom']
	});
	expect(fs.readFileSync(path.join(root, 'loads'), 'utf8')).toBe('x');
});

it.each(['svelte.config.mjs', 'custom.mjs'])('awaits a promised config in %s', async (file) => {
	const root = createRoot();
	const configFile = path.join(root, file);
	fs.writeFileSync(configFile, 'export default Promise.resolve({ extensions: [".svx"] });');
	expect(await loadSvelteConfig({ root }, { configFile })).toEqual({
		configFile,
		extensions: ['.svx']
	});
});

it('propagates errors from the shared config loader', async () => {
	const root = createRoot();
	const error = vi.spyOn(log, 'error').mockImplementation(() => {});
	onTestFinished(() => error.mockRestore());
	fs.writeFileSync(path.join(root, 'svelte.config.mjs'), 'export const foo = 1;');
	await expect(loadSvelteConfig({ root })).rejects.toThrow('export default config');
});
