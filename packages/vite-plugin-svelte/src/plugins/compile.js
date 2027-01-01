/** @import { CompileSvelte } from '../types/compile.js' */
/** @import { ResolvedOptions } from '../types/options.js' */
/** @import { PluginAPI } from '../types/plugin-api.js' */
/** @import { Plugin } from 'vite' */

import { isSideEffectFree } from '../utils/side-effects.js';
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
				let compileData;
				try {
					compileData = await compileSvelte(svelteRequest, code, options, this.environment, () =>
						this.getCombinedSourcemap()
					);
				} catch (e) {
					throw toRollupError(e, options);
				}

				if (isBundledDev(this.environment)) {
					// Vite's bundled dev currently doesn't prune styles when a style block
					// is removed, so we need to handle this ourselves for now.
					// See https://github.com/vitejs/vite/issues/23028 "A module that is no longer imported is not pruned."
					if (compileData.compiled.css?.code.trim()) {
						api.bundledDevCss.add(this.environment, compileData.filename);
					} else if (api.bundledDevCss.has(this.environment, compileData.filename)) {
						compileData.compiled.css = {
							code: '',
							// @ts-expect-error
							map: null,
							hasGlobal: false
						};
						compileData.compiled.js.code += `\nimport ${JSON.stringify(compileData.cssId)};\n`;
					}
				}

				if (compileData.compiled?.warnings) {
					logCompilerWarnings(svelteRequest, compileData.compiled.warnings, options);
				}

				return {
					...compileData.compiled.js,
					...(options.isBuild && isSideEffectFree(compileData.compiled)
						? { moduleSideEffects: false }
						: {}),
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
