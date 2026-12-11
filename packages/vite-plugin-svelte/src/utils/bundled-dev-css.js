/** @import { Code } from '../types/compile.js' */
/** @import { Environment } from 'vite' */

/**
 * @param {Environment} environment
 * @returns {boolean}
 */
export function isBundledDev(environment) {
	return environment.config.command === 'serve' && environment.config.isBundled;
}

/**
 * @param {Environment} environment
 * @param {string} filename
 */
const key = (environment, filename) => `${environment.name}:${filename}`;

/**
 * Stores the CSS of the last compile, per environment and component.
 *
 * Bundled dev loads the virtual css module before its changed component is
 * compiled, so `get` waits for that compile.
 *
 * A component also counts as changed when a file its preprocessors read has changed.
 */
export class BundledDevCss {
	/** @type {Map<string, Code>} */
	#css = new Map();

	/** @type {Map<string, { promise: Promise<void>, resolve: () => void }>} */
	#compiling = new Map();

	/**
	 * files the preprocessors read per environment and component
	 * @type {Map<string, string[]>}
	 */
	#dependencies = new Map();

	/**
	 * @param {Environment} environment
	 * @param {string} filename a component or a file one was preprocessed with
	 */
	changed(environment, filename) {
		const changed = key(environment, filename);
		const keys = [changed];
		for (const [k, files] of this.#dependencies) {
			if (k.startsWith(`${environment.name}:`) && files.includes(filename)) {
				keys.push(k);
			}
		}
		for (const k of keys) {
			if (this.#css.has(k) && !this.#compiling.has(k)) {
				/** @type {() => void} */
				let resolve = () => {};
				const promise = new Promise((r) => (resolve = () => r(undefined)));
				this.#compiling.set(k, { promise, resolve });
			}
		}
	}

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 * @param {string[]} files normalized files the preprocessors read for the component
	 */
	preprocessed(environment, filename, files) {
		const k = key(environment, filename);
		if (files.length > 0) {
			this.#dependencies.set(k, files);
		} else {
			this.#dependencies.delete(k);
		}
	}

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	dependencies(environment, filename) {
		return this.#dependencies.get(key(environment, filename)) ?? [];
	}

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 * @param {Code} [code] omitted when the compile failed or the component has no CSS
	 */
	compiled(environment, filename, code) {
		const k = key(environment, filename);
		if (code) {
			this.#css.set(k, code);
		}
		this.#compiling.get(k)?.resolve();
		this.#compiling.delete(k);
	}

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	has(environment, filename) {
		return this.#css.has(key(environment, filename));
	}

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	async get(environment, filename) {
		const k = key(environment, filename);
		await this.#compiling.get(k)?.promise;
		return this.#css.get(k);
	}
}
