import process from 'node:process';
import { describe, it, expect, vi } from 'vitest';
import * as svelte from 'svelte/compiler';
import { createCompileSvelte } from '../src/utils/compile.js';
/** @type {import('../../types/options.d.ts').ResolvedOptions} */
const options = {
	compilerOptions: {
		dev: false,
		format: 'esm',
		css: 'external'
	},
	isBuild: false,
	isDebug: false,
	isProduction: false,
	isServe: false,
	root: process.cwd()
};

describe('createCompileSvelte', () => {
	it('returns function', () => {
		const compileSvelte = createCompileSvelte(options);
		expect(typeof compileSvelte).toBe('function');
	});

	describe('compileSvelte', async () => {
		it('passes the current environment to dynamicCompileOptions', async () => {
			const dynamicCompileOptions = vi.fn();
			const environment = /** @type {import('vite').Environment} */ (
				/** @type {unknown} */ ({ name: 'client' })
			);
			const compileSvelte = createCompileSvelte(options);

			await compileSvelte(
				{
					cssId: 'svelte-xxxxx',
					query: {},
					raw: false,
					ssr: false,
					timestamp: Date.now(),
					id: 'id',
					filename: '/some/File.svelte',
					normalizedFilename: 'some/File.svelte'
				},
				'<div />',
				{ dynamicCompileOptions },
				environment
			);

			expect(dynamicCompileOptions).toHaveBeenCalledWith(expect.objectContaining({ environment }));
		});

		it('compiles with the compiler option instead of svelte/compiler', async () => {
			const compile = vi.fn(() => ({ js: { code: 'export default 1;' }, css: null, warnings: [] }));
			const compileSvelte = createCompileSvelte(options);
			const output = await compileSvelte(
				{
					cssId: 'svelte-xxxxx',
					query: {},
					raw: false,
					ssr: false,
					timestamp: Date.now(),
					id: 'id',
					filename: '/some/File.svelte',
					normalizedFilename: 'some/File.svelte'
				},
				'<div />',
				{ ...options, compiler: { compile } }
			);

			expect(compile).toHaveBeenCalledWith(
				'<div />',
				expect.objectContaining({ filename: '/some/File.svelte', generate: 'client' })
			);
			expect(output.compiled.js.code).toBe('export default 1;');
		});

		it('chains the map of injected css when the compiler changes the code', async () => {
			const compileSvelte = createCompileSvelte(options);
			const { compiled } = await compileSvelte(
				{
					cssId: 'svelte-xxxxx',
					query: {},
					raw: false,
					ssr: false,
					timestamp: Date.now(),
					id: 'id',
					filename: '/some/File.svelte',
					normalizedFilename: 'some/File.svelte'
				},
				'<p>before</p><style>p { color: red; }</style>',
				{
					compilerOptions: { dev: true, css: 'injected' },
					compiler: {
						compile: (code, compileOptions) =>
							svelte.compile(code.replace('before', 'after'), compileOptions)
					}
				},
				undefined,
				() => ({ version: 3, sources: ['foo.scss'], names: [], mappings: 'AAAA' })
			);
			const encoded = compiled.js.code.match(/base64,([\w+/=]+)/)[1];
			const map = JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'));
			expect(map.sources).toStrictEqual(['foo.scss']);
		});

		it('removes dangling pure annotations', async () => {
			const code = `<script>
				const x=1;
				console.log('something',/* @__PURE__ */ new Date());
        console.log('something else');
        </script>
				<div>{x}</div>`;
			const compileSvelte = createCompileSvelte(options);
			const output = await compileSvelte(
				{
					cssId: 'svelte-xxxxx',
					query: {},
					raw: false,
					ssr: false,
					timestamp: Date.now(),
					id: 'id',
					filename: '/some/File.svelte',
					normalizedFilename: 'some/File.svelte'
				},
				code,
				{}
			);
			expect(output.compiled.js.code).not.toContain('/* @__PURE__ */\n');
		});

		it('detects script lang', async () => {
			const code = `<!-- this file uses typescript -->
			<!--
			<script lang="foo">
			</script>-->
			<script lang="ts" generics="T">
				const x = 1;
				console.log('something',/* @__PURE__ */ new Date());
				console.log('something else');
			</script>
			<div>{x}</div>`;

			const compileSvelte = createCompileSvelte(options);
			const output = await compileSvelte(
				{
					cssId: 'svelte-xxxxx',
					query: {},
					raw: false,
					ssr: false,
					timestamp: Date.now(),
					id: 'id',
					filename: '/some/File.svelte',
					normalizedFilename: 'some/File.svelte'
				},
				code,
				{}
			);

			expect(output.lang).toBe('ts');
		});

		it('does not hang on a style tag without >', { timeout: 2000 }, async () => {
			const code = `<style
				.card {
					display: flex;
					gap: 1rem;
				}
			</style>`;

			const compileSvelte = createCompileSvelte(options);
			await expect(
				compileSvelte(
					{
						cssId: 'svelte-xxxxx',
						query: {},
						raw: false,
						ssr: false,
						timestamp: Date.now(),
						id: 'id',
						filename: '/some/File.svelte',
						normalizedFilename: 'some/File.svelte'
					},
					code,
					{}
				)
			).rejects.toMatchObject({ code: 'expected_token' });
		});
	});
});
