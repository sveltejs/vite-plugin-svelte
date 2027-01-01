import { describe, expect, it } from 'vitest';
import { compile } from 'svelte/compiler';
import { isSideEffectFree } from '../src/utils/side-effects.js';

/** @param {string} code */
function check(code) {
	return isSideEffectFree(compile(code, { filename: 'Test.svelte', modernAst: true }));
}

describe('isSideEffectFree', () => {
	it.each([
		['no styles', '<p>a</p>'],
		['scoped styles', '<p>a</p><style>p { color: red }</style>'],
		['scoped styles in @media', '<p>a</p><style>@media print { p { color: red } }</style>'],
		['scoped :global()', '<p>a</p><style>p :global(b) { color: red }</style>'],
		['scoped parent of :global()', '<p>a</p><style>p > :global(b) { color: red }</style>'],
		['scoped :where()', '<p>a</p><style>:where(p) { color: red }</style>'],
		['tailwind', '<p>a</p><style>@reference "a"; p { @apply font-bold; }</style>'],
		['imports', '<script>import A from "./A.svelte";</script><A />'],
		['module exports', '<script module>export const a = 1;</script>']
	])('is true for %s', (_, code) => {
		expect(check(code)).toBe(true);
	});

	it.each([
		[':global()', ':global(p) { color: red }'],
		[':global block', ':global { p { color: red } }'],
		[':global() in :where()', ':where(:global(p)) { color: red }'],
		[':global() with nested @media', ':global(p) { @media print { color: red } }'],
		[':root with nested @media', ':root { @media print { color: red } }'],
		['@font-face', '@font-face { font-family: a; src: url(a.woff2) }'],
		['@property', '@property --a { syntax: "*"; inherits: false }']
	])('is false for %s', (_, css) => {
		expect(check(`<p>a</p><style>${css}</style>`)).toBe(false);
	});

	it.each([
		['side-effect imports', '<script>import "./a.css";</script>'],
		['re-exports', '<script module>export { default as A } from "./A.svelte";</script>'],
		[
			're-exported imports',
			'<script module>import A from "./A.svelte"; import B from "./B.svelte"; A.B = B; export { A };</script>'
		]
	])('is false for %s', (_, code) => {
		expect(check(code)).toBe(false);
	});

	it('is false for scoped styles without a modern ast', () => {
		const compiled = compile('<p>a</p><style>p { color: red }</style>', { modernAst: false });
		expect(isSideEffectFree(compiled)).toBe(false);
	});
});
