/** @import { Code } from '../types/compile.js' */
/** @import { BundledDevCss } from '../types/plugin-api.js' */
/** @import { Environment } from 'vite' */

/**
 * @param {Environment} environment
 * @returns {boolean}
 */
export function isBundledDev(environment) {
	return environment.config.command === 'serve' && !!environment.config.isBundled;
}

/**
 * css of the last compile per environment and component
 * bundled dev loads the virtual css module before its changed component is compiled so `get` waits for that compile
 * a component also counts as changed when a file its preprocessors read has changed
 *
 * @returns {BundledDevCss}
 */
export function createBundledDevCss() {
	/** @type {Map<string, Code>} */
	const css = new Map();
	/** @type {Map<string, { promise: Promise<void>, resolve: () => void }>} */
	const compiling = new Map();
	/**
	 * files the preprocessors read per environment and component
	 * @type {Map<string, string[]>}
	 */
	const dependencies = new Map();

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	const key = (environment, filename) => `${environment.name}:${filename}`;

	return {
		changed(environment, filename) {
			const changed = key(environment, filename);
			const keys = [changed];
			for (const [k, files] of dependencies) {
				if (k.startsWith(`${environment.name}:`) && files.includes(filename)) {
					keys.push(k);
				}
			}
			for (const k of keys) {
				if (css.has(k) && !compiling.has(k)) {
					/** @type {() => void} */
					let resolve = () => {};
					const promise = new Promise((r) => (resolve = () => r(undefined)));
					compiling.set(k, { promise, resolve });
				}
			}
		},
		preprocessed(environment, filename, files) {
			const k = key(environment, filename);
			if (files.length > 0) {
				dependencies.set(k, files);
			} else {
				dependencies.delete(k);
			}
		},
		dependencies(environment, filename) {
			return dependencies.get(key(environment, filename)) ?? [];
		},
		compiled(environment, filename, code) {
			const k = key(environment, filename);
			if (code) {
				css.set(k, code);
			}
			compiling.get(k)?.resolve();
			compiling.delete(k);
		},
		has(environment, filename) {
			return css.has(key(environment, filename));
		},
		async get(environment, filename) {
			const k = key(environment, filename);
			await compiling.get(k)?.promise;
			return css.get(k);
		}
	};
}
