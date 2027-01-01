/** @import { Warning } from 'svelte/compiler' */
/** @import { Rollup } from 'vite' */

import fs from 'node:fs';
import { SourceMap } from 'node:module';

/**
 * Svelte compiles modules after vite stripped their types, so its warnings and errors point into that
 * code. Move them to the matching position in the file, in place.
 *
 * @param {Rollup.TransformPluginContext} context
 * @param {Array<Warning & { frame?: string }>} diagnostics
 * @param {string} code the code svelte compiled
 * @param {string} filename
 * @returns {boolean} whether the positions now refer to the file
 */
export function mapToSourceFile(context, diagnostics, code, filename) {
	if (!diagnostics.some((d) => d.start) || !fs.existsSync(filename)) {
		return false;
	}
	const source = fs.readFileSync(filename, 'utf-8');
	if (source === code) {
		return true;
	}
	/** @type {any} */
	const map = context.getCombinedSourcemap();
	const sourceMap = new SourceMap(map);
	const lines = source.split('\n');

	/** @param {{ line: number, column: number }} position */
	const toSource = ({ line, column }) => {
		const entry = sourceMap.findEntry(line - 1, column);
		if ('originalLine' in entry && lines[entry.originalLine] !== undefined) {
			const before = lines.slice(0, entry.originalLine).join('\n').length;
			return {
				line: entry.originalLine + 1,
				column: entry.originalColumn,
				character: before + (entry.originalLine && 1) + entry.originalColumn
			};
		}
	};

	let mapped = true;
	for (const diagnostic of diagnostics) {
		const start = diagnostic.start && toSource(diagnostic.start);
		if (!start) {
			mapped = false;
			continue;
		}
		const end = (diagnostic.end && toSource(diagnostic.end)) || start;
		Object.assign(diagnostic, { start, end, position: [start.character, end.character] });
		diagnostic.frame = codeFrame(lines, start);
	}
	return mapped;
}

/**
 * same format as the frames of svelte
 *
 * @param {string[]} lines
 * @param {{ line: number, column: number }} start
 */
function codeFrame(lines, { line, column }) {
	const first = Math.max(0, line - 3);
	const width = String(line + 2).length;
	const frame = lines
		.slice(first, line + 2)
		.map((text, i) => `${String(first + i + 1).padStart(width)}: ${text.replaceAll('\t', '  ')}`);
	const indent = lines[line - 1].slice(0, column).replaceAll('\t', '  ').length;
	frame.splice(line - first, 0, ' '.repeat(width + 2 + indent) + '^');
	return frame.join('\n');
}
