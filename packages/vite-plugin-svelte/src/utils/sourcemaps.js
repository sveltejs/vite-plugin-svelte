/** @import { Warning } from 'svelte/compiler' */
import path from 'node:path';
import process from 'node:process';

const IS_WINDOWS = process.platform === 'win32';

/**
 * https://tc39.es/ecma426/#sec-source-map-format
 * @typedef {{
 *  file?: string;
 *  sources?: (string | null)[];
 *  sourceRoot?: string;
 * }} SourceMapFileRefs
 */

/**
 * convert absolute paths in sourcemap file refs to their relative equivalents to avoid leaking fs info
 *
 * map is modified in place.
 *
 * @param {SourceMapFileRefs | undefined} map sourcemap
 * @param {string} filename absolute path to file the sourcemap is for
 */
export function mapToRelative(map, filename) {
	if (!map) {
		return;
	}
	const sourceRoot = map.sourceRoot;
	const dirname = path.dirname(filename);

	/** @type {(s: string | null) => string | null} */
	const toRelative = (s) => {
		if (!s) {
			return s;
		}
		/** @type {string} */
		let sourcePath;
		if (s.startsWith('file:///')) {
			// windows has file:///C:/foo and posix has file:///foo, so we have to remove one extra on windows
			sourcePath = s.slice(IS_WINDOWS ? 8 : 7);
		} else if (sourceRoot) {
			const sep = sourceRoot[sourceRoot.length - 1] === '/' || s[0] === '/' ? '' : '/';
			sourcePath = `${sourceRoot}${sep}${s}`;
		} else {
			sourcePath = s;
		}
		return path.isAbsolute(sourcePath) ? path.relative(dirname, sourcePath) : sourcePath;
	};

	if (map.file) {
		map.file = path.basename(filename);
	}
	if (map.sources) {
		map.sources = map.sources.map(toRelative);
	}
	if (map.sourceRoot) {
		// we have prepended sourceRoot and computed relative paths from it
		// remove it here to avoid downstream processing prepending it again
		delete map.sourceRoot;
	}
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * decode the mappings of a sourcemap
 *
 * @param {string} mappings
 * @returns {number[][][]} segments of each generated line: [generatedColumn, sourceIndex, sourceLine, sourceColumn, nameIndex?]
 */
function decodeMappings(mappings) {
	// each field is relative to the previous segment, the generated column only within a line
	const fields = [0, 0, 0, 0, 0];
	return mappings.split(';').map((line) => {
		fields[0] = 0;
		return line
			.split(',')
			.filter(Boolean)
			.map((vlq) => {
				/** @type {number[]} */
				const segment = [];
				let value = 0;
				let shift = 0;
				for (const char of vlq) {
					const digit = BASE64.indexOf(char);
					value += (digit & 31) << shift;
					if (digit & 32) {
						shift += 5;
					} else {
						const i = segment.length;
						fields[i] += value & 1 ? -(value >>> 1) : value >>> 1;
						segment.push(fields[i]);
						value = shift = 0;
					}
				}
				return segment;
			});
	});
}

/**
 * map the positions of compiler warnings through the sourcemap of the code they were reported for,
 * so that they point to the source file and not to the output of earlier transforms like typescript
 *
 * warnings are modified in place
 *
 * @param {Warning[]} warnings
 * @param {string} code the code the warnings were reported for
 * @param {{ sources: (string | null)[]; sourcesContent?: (string | null)[]; mappings: string }} map sourcemap of the transforms that turned the source into code
 */
export function mapWarningsToSource(warnings, code, map) {
	const source = map.sourcesContent?.[0];
	// only a map with a single source can be traced back to the file the warnings are for,
	// and if no transform changed the code, the positions are already correct
	if (map.sources.length !== 1 || source == null || source === code) {
		return;
	}
	const lines = decodeMappings(map.mappings);
	const lineStarts = [0];
	for (let i = source.indexOf('\n'); i !== -1; i = source.indexOf('\n', i + 1)) {
		lineStarts.push(i + 1);
	}
	/** @type {(location: NonNullable<Warning['start']>) => Warning['start']} */
	const toSource = ({ line, column }) => {
		// the last segment at or before the column
		let found;
		for (const segment of lines[line - 1] ?? []) {
			if (segment[0] > column) {
				break;
			}
			found = segment;
		}
		if (found && found.length >= 4) {
			const [, , sourceLine, sourceColumn] = found;
			return {
				line: sourceLine + 1,
				column: sourceColumn,
				character: lineStarts[sourceLine] + sourceColumn
			};
		}
	};
	for (const warning of warnings) {
		const start = warning.start && toSource(warning.start);
		if (!start) {
			continue;
		}
		const end = (warning.end && toSource(warning.end)) ?? start;
		warning.start = start;
		warning.end = end;
		warning.position = [start.character, end.character];
		// the frame shows the transformed code
		delete warning.frame;
	}
}

/**
 * vitePreprocess uses an extra lang extension to tell vite about the type of preprocessor to use
 * This function removes it afterwards to get back working file refs
 *
 * map is modified in place.
 *
 * @param {SourceMapFileRefs | undefined} map the output sourcemap
 * @param {string} suffix the suffix to remove
 */
export function removeLangSuffix(map, suffix) {
	if (!map) {
		return;
	}
	/** @type {(s: string) => string} */
	const removeSuffix = (s) => (s?.endsWith(suffix) ? s.slice(0, -1 * suffix.length) : s);
	if (map.file) {
		map.file = removeSuffix(map.file);
	}
	if (map.sources) {
		map.sources = map.sources.map((s) => (s ? removeSuffix(s) : s));
	}
}
