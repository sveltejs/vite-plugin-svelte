import { describe, it, expect } from 'vitest';
import {
	removeLangSuffix,
	mapToRelative,
	chainSourcemap,
	chainInjectedCssSourcemap
} from '../src/utils/sourcemaps.js';
import { lang_sep } from '../src/preprocess.js';
import { normalizePath } from 'vite';
import fs from 'node:fs/promises';
import os from 'node:os';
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

describe('chainSourcemap', () => {
	// the input has two lines prepended to the original
	const inputMap = {
		version: 3,
		sources: ['original.txt'],
		names: [],
		mappings: ';;AAAA;AACA;AACA'
	};
	// the output has one line prepended to the input
	const outputMap = () => ({
		version: 3,
		sources: ['input.txt'],
		sourcesContent: ['x\ny\na\nb\nc\n'],
		names: [],
		mappings: ';AAAA;AACA;AACA;AACA;AACA'
	});

	it('traces a map through the map of its input', () => {
		const map = outputMap();
		chainSourcemap(map, inputMap);
		expect(map.sources).toStrictEqual(['original.txt']);
		expect(map.sourcesContent).toStrictEqual([null]);
		// line 4 of the output is line 1 of the original
		expect(map.mappings).toBe(';;;AAAA;AACA;AACA');
	});

	it('leaves the map alone without an input map', () => {
		const map = outputMap();
		chainSourcemap(map, undefined);
		expect(map).toStrictEqual(outputMap());
	});

	it('leaves a map with multiple sources alone', () => {
		const map = outputMap();
		map.sources.push('other.txt');
		const expected = structuredClone(map);
		chainSourcemap(map, inputMap);
		expect(map).toStrictEqual(expected);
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

	it('only adds the content of the component itself for dependencies', async () => {
		const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'vps-sourcemaps-'));
		try {
			const dir = path.join(tmp, 'node_modules', 'demo');
			await fs.mkdir(dir, { recursive: true });
			await fs.writeFile(path.join(dir, 'Plain.svelte'), 'original');
			await fs.writeFile(path.join(tmp, 'secret.txt'), 'secret');
			const code = inline({
				version: 3,
				sources: ['Plain.svelte'],
				sourcesContent: ['preprocessed'],
				names: [],
				mappings: 'AAAA;AACA'
			});
			const getInputMap = () => ({
				version: 3,
				sources: ['Plain.svelte', '../../secret.txt'],
				names: [],
				mappings: 'AAAA;ACAA'
			});
			const result = await chainInjectedCssSourcemap(
				code,
				'preprocessed',
				getInputMap,
				normalizePath(path.join(dir, 'Plain.svelte'))
			);
			const map = JSON.parse(
				Buffer.from(result.match(/base64,(\S+)/)[1], 'base64').toString('utf-8')
			);
			expect(map.sources).toStrictEqual(['Plain.svelte', '../../secret.txt']);
			expect(map.sourcesContent).toStrictEqual(['original', null]);
		} finally {
			await fs.rm(tmp, { recursive: true, force: true });
		}
	});
});
