/** @import { CompileSvelte } from '../types/compile.js' */
/** @import { ResolvedOptions } from '../types/options.js' */
/** @import { PluginAPI } from '../types/plugin-api.js' */
/** @import { Plugin } from 'vite' */

import { toRollupError } from '../utils/error.js';
import { logCompilerWarnings } from '../utils/log.js';
import { isBundledDev } from '../utils/bundled-dev-css.js';

/**
 * @param {PluginAPI} api
 * @returns {Plugin}
 */
export function compile(api) {
	/**
	 * @type {ResolvedOptions}
	 */
	let options;

	/**
	 * @type {CompileSvelte}
	 */
	let compileSvelte;
	/** @type {Plugin} */
	const plugin = {
		name: 'vite-plugin-svelte:compile',
		configResolved() {
			//@ts-expect-error defined below but filter not in type
			plugin.transform.filter = api.filter;
			options = api.options;
			compileSvelte = api.compileSvelte;
		},
		transform: {
			async handler(code, id) {
				const ssr = this.environment.config.consumer === 'server';
				const svelteRequest = api.idParser(id, ssr);
				if (!svelteRequest || svelteRequest.raw) {
					return;
				}
				const bundledDev = isBundledDev(this.environment);
				let compileData;
				try {
					compileData = await compileSvelte(
						svelteRequest,
						code,
						options,
						this.environment,
						this.getCombinedSourcemap()
					);
				} catch (e) {
					if (bundledDev) {
						// the component failed to compile, so end the wait for its css
						api.bundledDevCss.compiled(this.environment, svelteRequest.filename, false);
					}
					throw toRollupError(e, options);
				}

				if (bundledDev) {
					let hasCss = !!compileData.compiled.css?.code.trim();

					// Vite's bundled dev currently doesn't prune styles when a style block
					// is removed, so we need to handle this ourselves for now.
					// See https://github.com/vitejs/vite/issues/23028 "A module that is no longer imported is not pruned."
					if (!hasCss && api.bundledDevCss.has(this.environment, compileData.filename)) {
						compileData.compiled.css = {
							code: '',
							// @ts-expect-error
							map: null,
							hasGlobal: false
						};
						compileData.compiled.js.code += `\nimport ${JSON.stringify(compileData.cssId)};\n`;
						hasCss = true;
					}

					api.bundledDevCss.compiled(this.environment, compileData.filename, hasCss);
				}

				if (compileData.compiled?.warnings) {
					logCompilerWarnings(svelteRequest, compileData.compiled.warnings, options);
				}

				return {
					...compileData.compiled.js,
					moduleType: 'js',
					meta: {
						vite: {
							lang: compileData.lang
						},
						svelte: {
							css: compileData.compiled.css
						}
					}
				};
			}
		},
		async buildEnd() {
			await options.stats?.finishAll();
		}
	};
	return plugin;
}
