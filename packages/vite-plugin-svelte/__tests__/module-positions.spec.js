import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, createServer, normalizePath } from 'vite';
import { describe, it, expect } from 'vitest';
import { svelte } from '../src/index.js';

const root = normalizePath(fileURLToPath(new URL('./fixtures/module-positions', import.meta.url)));

/**
 * @param {string} file
 * @param {boolean | undefined} sourcemap undefined to use the dev server
 */
async function compile(file, sourcemap) {
	/** @type {any[]} */
	const warnings = [];
	/** @type {any} */
	let error;
	const id = `${root}/${file}`;
	/** @type {import('vite').InlineConfig} */
	const config = {
		root,
		configFile: false,
		logLevel: 'silent',
		plugins: [svelte({ configFile: false, onwarn: (w) => warnings.push(w) })]
	};
	if (sourcemap === undefined) {
		const server = await createServer({
			...config,
			server: { middlewareMode: true, ws: false },
			optimizeDeps: { noDiscovery: true }
		});
		await server.environments.client.transformRequest(`/${file}`).catch((e) => (error = e));
		await server.close();
	} else {
		await build({
			...config,
			build: { write: false, sourcemap, rollupOptions: { input: id } }
		}).catch((e) => (error = e.errors?.[0] ?? e));
	}
	return { id, warnings, error, source: fs.readFileSync(id, 'utf-8') };
}

describe.each([
	['dev', undefined],
	['build with sourcemap', true]
])('positions in .svelte.ts modules in %s', (_, sourcemap) => {
	it('reports warnings at their position in the source file', async () => {
		const { warnings, source } = await compile('warning.svelte.ts', sourcemap);
		expect(warnings).toHaveLength(1);
		const [{ start, position, frame }] = warnings;
		expect(start).toMatchObject({ line: 7, column: 15 });
		expect(source.slice(...position)).toMatch(/^class Counter \{/);
		expect(frame).toContain('7:     /* inline */ class Counter {\n                    ^');
	});

	it('reports errors at their position in the source file', async () => {
		const { id, error } = await compile('error.svelte.ts', sourcemap);
		expect(error.message).toContain('error.svelte.ts:5:49 ');
		expect(error.loc).toEqual({ file: id, line: 5, column: 49 });
		expect(error.frame).toContain('5 |  export const read = (options: Options) =>');
	});
});
