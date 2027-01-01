import { describe, it, expect } from 'vitest';
import {
	mapDiagnosticsToSource,
	removeLangSuffix,
	mapToRelative,
	chainInjectedCssSourcemap
} from '../src/utils/sourcemaps.js';
import { lang_sep } from '../src/preprocess.js';
import { normalizePath } from 'vite';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fixtureDir = normalizePath(
	path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'preprocess')
);
const filename = 'File.svelte';

describe('removeLangSuffix', () => {
	it('removes suffix', () => {
		const suffix = `${lang_sep}.scss`;
		const map = {
			file: `${fixtureDir}/${filename}${suffix}`,
			sources: ['foo.scss', `${fixtureDir}/${filename}${suffix}`],
			sourceRoot: fixtureDir
		};
		removeLangSuffix(map, suffix);
		expect(map.file).toBe(`${fixtureDir}/${filename}`);
		expect(map.sourceRoot).toBe(fixtureDir);
		expect(map.sources[0]).toBe('foo.scss');
		expect(map.sources[1]).toBe(`${fixtureDir}/${filename}`);
	});
});

describe('mapToRelative', () => {
	it('converts absolute to relative', () => {
		const file = `${fixtureDir}/File.svelte`;
		const map = {
			file,
			sources: [`${fixtureDir}/foo.scss`, file]
		};
		mapToRelative(map, file);
		expect(map.file).toBe('File.svelte');
		expect(map.sources[0]).toBe('foo.scss');
		expect(map.sources[1]).toBe('File.svelte');
	});

	it('accounts for sourceRoot', () => {
		const file = `${fixtureDir}/File.svelte`;
		const sourceRoot = normalizePath(path.resolve(fixtureDir, '..'));
		const rootedBase = fixtureDir.replace(sourceRoot, '');
		const map = {
			file,
			sourceRoot,
			sources: [
				`${rootedBase}/foo.scss`,
				`${rootedBase}/File.svelte`,
				`${pathToFileURL(`${fixtureDir}/bar.scss`)}`
			]
		};
		mapToRelative(map, file);
		expect(map.file).toBe('File.svelte');
		expect(map.sources[0]).toBe('foo.scss');
		expect(map.sources[1]).toBe('File.svelte');
		expect(map.sources[2]).toBe('bar.scss');
		expect(map.sources.length).toBe(3);
		expect(map.sourceRoot).not.toBeDefined();
	});

	it('accounts for relative sourceRoot', () => {
		const file = `${fixtureDir}/File.svelte`;
		const map = {
			file,
			sourceRoot: './some-path/..',
			sources: ['foo.scss', 'File.svelte', `${pathToFileURL(`${fixtureDir}/bar.scss`)}`]
		};
		mapToRelative(map, file);
		expect(map.file).toBe('File.svelte');
		expect(map.sources[0]).toBe('./some-path/../foo.scss');
		expect(map.sources[1]).toBe('./some-path/../File.svelte');
		expect(map.sources[2]).toBe('bar.scss');
		expect(map.sources.length).toBe(3);
		expect(map.sourceRoot).not.toBeDefined();
	});
});

describe('chainInjectedCssSourcemap', () => {
	const inline = (map) =>
		`/*# sourceMappingURL=data:application/json;charset=utf-8;base64,${Buffer.from(JSON.stringify(map)).toString('base64')} */`;

	it('leaves css strings of the application alone', async () => {
		const code = `const css = "${inline({ version: 3, sources: ['theme.css'], names: [], mappings: 'AAAA' })}"`;
		const getInputMap = () => ({ sources: ['App.svelte'], names: [], mappings: 'AAAA' });
		expect(
			await chainInjectedCssSourcemap(code, '<p>hello</p>', getInputMap, '/src/App.svelte')
		).toBe(code);
	});
});

describe('mapDiagnosticsToSource', () => {
	it('keeps positions in code that is not in the source', async () => {
		const diagnostic = /** @type {any} */ ({
			start: { line: 1, column: 4, character: 4 },
			end: { line: 1, column: 5, character: 5 }
		});
		const expected = structuredClone(diagnostic);
		const map = {
			sources: ['/a.svelte.ts'],
			sourcesContent: ['foo'],
			names: [],
			mappings: 'AAAA,I;'
		};
		expect(await mapDiagnosticsToSource([diagnostic], map, 'foo bar', '/a.svelte.ts')).toBe(false);
		expect(diagnostic).toEqual(expected);
	});

	it.each(['/src/a.svelte.ts', '/src/a.svelte.ts?v=1', 'a.svelte.ts'])(
		'maps positions when the source is %s',
		async (source) => {
			const diagnostic = /** @type {any} */ ({
				start: { line: 1, column: 0, character: 0 },
				end: { line: 1, column: 3, character: 3 }
			});
			const map = {
				sources: [source],
				sourcesContent: ['type A = 1;\nfoo'],
				names: [],
				mappings: 'AACA'
			};
			expect(await mapDiagnosticsToSource([diagnostic], map, 'foo', '/src/a.svelte.ts')).toBe(true);
			expect(diagnostic.position).toEqual([12, 15]);
		}
	);
});
