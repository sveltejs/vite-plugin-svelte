import { describe, expect, it } from 'vitest';
import { compile } from 'svelte/compiler';
import { isSideEffectFree } from '../src/utils/side-effects.js';

/** @param {string} code */
function check(code) {
	return isSideEffectFree(compile(code, { filename: 'Test.svelte' }));
}

describe('isSideEffectFree', () => {
	it.each([
		['no styles', '<p>a</p>'],
		['scoped styles', '<p>a</p><style>p { color: red }</style>'],
		['imports', '<script>import A from "./A.svelte";</script><A />'],
		['module exports', '<script module>export const a = 1;</script>']
	])('is true for %s', (_, code) => {
		expect(check(code)).toBe(true);
	});

	it.each([
		['global styles', '<p>a</p><style>:global(p) { color: red }</style>'],
		['side-effect imports', '<script>import "./a.css";</script>'],
		['re-exports', '<script module>export { default as A } from "./A.svelte";</script>'],
		[
			're-exported imports',
			'<script module>import A from "./A.svelte"; import B from "./B.svelte"; A.B = B; export { A };</script>'
		]
	])('is false for %s', (_, code) => {
		expect(check(code)).toBe(false);
	});
});
