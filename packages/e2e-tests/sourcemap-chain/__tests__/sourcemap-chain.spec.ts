import { TraceMap, originalPositionFor } from '@jridgewell/trace-mapping';
import path from 'node:path';
import { expect } from 'vitest';
import { findAssetFile, getColor, getText, isBuild, page, readFileContent, testDir } from '~utils';

function sourceLine(needle: string, file = 'App.svelte') {
	const lines = readFileContent(path.resolve(testDir, 'src', file)).split('\n');
	return lines.findIndex((line) => line.includes(needle)) + 1;
}

function trace(code: string, map: string, needle: string) {
	const lines = code.split('\n');
	const line = lines.findIndex((l) => l.includes(needle));
	expect(line, `"${needle}" in generated code`).toBeGreaterThan(-1);
	return originalPositionFor(new TraceMap(map), {
		line: line + 1,
		column: lines[line].indexOf(needle)
	});
}

function inlineMap(code: string) {
	const match = code.match(
		/sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)/
	);
	expect(match, 'inline sourcemap').toBeTruthy();
	return Buffer.from(match![1], 'base64').toString('utf-8');
}

test('should render', async () => {
	expect(await getText('.foo')).toBe('hello');
	expect(await getColor('.foo')).toBe('red');
});

test('should map js to the untransformed source', async () => {
	let code: string, map: string;
	if (isBuild) {
		code = findAssetFile(/index-.*\.js$/);
		map = findAssetFile(/index-.*\.js\.map$/);
	} else {
		// eslint-disable-next-line n/no-unsupported-features/node-builtins
		code = await (await fetch(new URL('/src/App.svelte', page.url()))).text();
		map = inlineMap(code);
	}
	const position = trace(code, map, 'console.error');
	expect(position.source).toMatch(/App\.svelte$/);
	expect(position.line).toBe(sourceLine('console.error'));
});

if (!isBuild) {
	// the css map was already correct when the compiler chained it, this guards the plugin's own chaining
	test('should map css to the untransformed source', async () => {
		const style = await getText('style[data-vite-dev-id*="App.svelte"]');
		const position = trace(style, inlineMap(style), 'color: red');
		expect(position.source).toMatch(/App\.svelte$/);
		expect(position.line).toBe(sourceLine('color: red'));
	});

	test('should map css injected by js to the untransformed source', async () => {
		const style = await getText('style[id^="svelte-"]');
		const map = inlineMap(style);
		const position = trace(style, map, 'color: green');
		expect(position.source).toBe('Injected.svelte');
		expect(position.line).toBe(sourceLine('color: green', 'Injected.svelte'));
		expect(JSON.parse(map).sourcesContent).toStrictEqual([
			readFileContent(path.resolve(testDir, 'src/Injected.svelte'))
		]);
	});
}
