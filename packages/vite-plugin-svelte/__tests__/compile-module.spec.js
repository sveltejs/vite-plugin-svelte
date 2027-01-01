import { createServer } from 'vite';
import { describe, it, expect } from 'vitest';
import { svelte } from '../src/index.js';

const id = '/virtual.svelte.ts';

/** @param {string | { code: string, map: any }} code */
async function compile(code) {
	/** @type {any[]} */
	const warnings = [];
	/** @type {any} */
	let error;
	const server = await createServer({
		configFile: false,
		logLevel: 'silent',
		server: { middlewareMode: true, ws: false },
		optimizeDeps: { noDiscovery: true },
		plugins: [
			{
				name: 'virtual-module',
				enforce: 'pre',
				resolveId: (source) => (source === id ? id : undefined),
				load: (source) => (source === id ? code : undefined)
			},
			svelte({ configFile: false, onwarn: (warning) => warnings.push(warning) })
		]
	});
	await server.environments.client.transformRequest(id).catch((e) => (error = e));
	await server.close();
	return { warnings, error };
}

describe('compileModule', () => {
	it('reports warnings at their position before types were stripped', async () => {
		const code = `interface Options {
	start: number;
}
export function create(options: Options) { return new (class {
	count = $state(options.start);
})(); }`;
		const { warnings } = await compile(code);
		expect(warnings).toHaveLength(1);
		expect(code.slice(...warnings[0].position)).toMatch(/^new \(class/);
		expect(warnings[0].start).toMatchObject({ line: 4, column: 50 });
	});

	it('reports the whole range of warnings', async () => {
		const code = `type Count = number;
export let count: Count = $state(0);
export const copy = count;`;
		const { warnings } = await compile(code);
		expect(warnings).toHaveLength(1);
		expect(code.slice(...warnings[0].position)).toBe('count');
		expect(warnings[0].end).toMatchObject({ line: 3, column: 25 });
	});

	it('reports errors at their position before types were stripped', async () => {
		const { error } = await compile(`interface Options {
	start: number;
}
export const read = (options: Options) => String($state(options.start));
export const a = 1;
export const b = 2;
export const c = 3;
export const d = 4;`);
		expect(error.message).toContain('virtual.svelte.ts:4:49 ');
		expect(error.frame).toContain(' 4 |  export const read = (options: Options) =>');
		expect(error.loc).toEqual({ file: id, line: 4, column: 49 });
	});

	it('links errors of prebuilt modules to their own source', async () => {
		const { error } = await compile({
			code: 'export const read = (options) => String($state(options.start));',
			map: {
				version: 3,
				sources: ['/src/read.svelte.ts'],
				sourcesContent: [
					'\n\n\nexport const read = (options: Options) => String($state(options.start));'
				],
				names: [],
				mappings: 'AAGA,wCAAiD'
			}
		});
		expect(error.message).toContain('virtual.svelte.ts:1:40 ');
		expect(error.loc).toEqual({ file: '/src/read.svelte.ts', line: 4, column: 49 });
	});
});
