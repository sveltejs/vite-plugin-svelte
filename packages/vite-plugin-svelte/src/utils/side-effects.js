/** @import { CompileResult } from 'svelte/compiler' */

import { parseAst } from 'vite';

// imports added by svelte or this plugin
const GENERATED_IMPORT_RE = /^svelte\/internal\/|[?&]svelte&type=style/;

/**
 * Whether a component can be dropped from the bundle when its exports are unused.
 *
 * @param {Pick<CompileResult, 'js' | 'css'>} compiled
 * @returns {boolean}
 */
export function isSideEffectFree({ js, css }) {
	if (css && css.hasGlobal !== false) {
		return false;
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
