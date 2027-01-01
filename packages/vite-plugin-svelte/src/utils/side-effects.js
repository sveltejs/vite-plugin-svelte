/** @import { AST, CompileResult } from 'svelte/compiler' */

import { parseAst } from 'vite';

// imports added by svelte or this plugin
const GENERATED_IMPORT_RE = /^svelte\/internal\/|[?&]svelte&type=style/;

const CONDITIONAL_AT_RULES = ['media', 'supports', 'container', 'starting-style'];
const UNSCOPED_PSEUDO_RE = /^(?:root|host|view-transition.*)$/;
const SCOPED_AT_RULES = ['keyframes', 'reference']; // `@reference` is from tailwind

/**
 * svelte reports `hasGlobal: false` for some unscoped styles, such as `:global {...}` blocks or
 * `:root {@media {...}}`. Without this check they'd only apply once a lazy chunk loads.
 *
 * @param {{ children: AST.CSS.Node[] }} parent
 * @returns {boolean}
 */
function hasGlobalStyles(parent) {
	return parent.children.some((node) => {
		if (node.type === 'Rule') return !node.prelude.children.every(isScoped);
		if (node.type !== 'Atrule') return false;
		if (CONDITIONAL_AT_RULES.includes(node.name))
			return !!node.block && hasGlobalStyles(node.block);
		return !SCOPED_AT_RULES.includes(node.name);
	});
}

/**
 * Whether svelte adds the scope class to a selector
 *
 * @param {AST.CSS.ComplexSelector} selector
 * @returns {boolean}
 */
function isScoped({ children }) {
	for (const { selectors } of children) {
		// everything after `:global` without arguments is unscoped
		if (selectors.some((s) => s.type === 'PseudoClassSelector' && s.name === 'global' && !s.args)) {
			return false;
		}
		if (
			selectors.some(
				(s) => s.type.startsWith('Pseudo') && 'name' in s && UNSCOPED_PSEUDO_RE.test(s.name)
			)
		) {
			continue;
		}
		if (selectors.some((s) => !s.type.startsWith('Pseudo'))) {
			return true;
		}
		const isPseudoScoped = selectors.every((s) => {
			if (s.type !== 'PseudoClassSelector') return true;
			if (s.name === 'is' || s.name === 'where') return !!s.args?.children.every(isScoped);
			return s.name !== 'global';
		});
		if (isPseudoScoped) {
			return true;
		}
	}
	return false;
}

/**
 * Whether a component can be dropped from the bundle when its exports are unused.
 *
 * @param {CompileResult} compiled result of compiling with `modernAst: true`
 * @returns {boolean}
 */
export function isSideEffectFree({ js, css, ast }) {
	if (css) {
		// a custom compiler might not return a modern ast
		const stylesheet = ast?.type === 'Root' && ast.css;
		if (css.hasGlobal !== false || !stylesheet || hasGlobalStyles(stylesheet)) {
			return false;
		}
	}

	// a custom element can be imported only to register it
	if (js.code.includes('customElements.define(')) {
		return false;
	}

	const { body } = parseAst(js.code);
	/** @type {Set<string>} */
	const imported = new Set();
	for (const node of body) {
		if (node.type !== 'ImportDeclaration') continue;
		if (node.specifiers.length === 0 && !GENERATED_IMPORT_RE.test(node.source.value)) {
			return false; // e.g. `import './global.css'`
		}
		for (const specifier of node.specifiers) {
			imported.add(specifier.local.name);
		}
	}

	// importing a re-export skips this module, which would lose code like `Menu.Item = Item`
	return !body.some(
		(node) =>
			node.type === 'ExportAllDeclaration' ||
			(node.type === 'ExportNamedDeclaration' &&
				(node.source ||
					node.specifiers.some(
						({ local }) => local.type === 'Identifier' && imported.has(local.name)
					)))
	);
}
