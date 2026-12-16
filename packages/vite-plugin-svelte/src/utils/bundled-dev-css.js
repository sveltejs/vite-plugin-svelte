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
 * Keeps track of which components have CSS and which files their preprocessors read
 */
export class BundledDevCss {
	/**
	 * components that have had CSS, per environment
	 * @type {Set<string>}
	 */
	#css = new Set();

	/**
	 * files the preprocessors read per environment and component
	 * @type {Map<string, string[]>}
	 */
	#dependencies = new Map();

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 * @param {string[]} files files the preprocessors read for the component
	 */
	preprocessed(environment, filename, files) {
		this.#dependencies.set(key(environment, filename), files);
	}

	/**
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	dependencies(environment, filename) {
		return this.#dependencies.get(key(environment, filename)) ?? [];
	}

	/**
	 * Marks the component as having CSS
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	add(environment, filename) {
		this.#css.add(key(environment, filename));
	}

	/**
	 * Whether the component has had CSS
	 * @param {Environment} environment
	 * @param {string} filename
	 */
	has(environment, filename) {
		return this.#css.has(key(environment, filename));
	}
}
