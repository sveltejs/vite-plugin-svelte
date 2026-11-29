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
						api.bundledDevCss.compiled(this.environment, svelteRequest.filename);
					}
					throw toRollupError(e, options);
				}
				if (bundledDev) {
					const { compiled, filename, cssId } = compileData;
					let css = compiled.css?.code.trim() ? compiled.css : undefined;
					if (!css && api.bundledDevCss.has(this.environment, filename)) {
						// the browser keeps the css of a module that is no longer imported
						css = compiled.css = { code: '', map: /** @type {any} */ (null), hasGlobal: false };
						compiled.js.code += `\nimport ${JSON.stringify(cssId)};\n`;
					}
					api.bundledDevCss.compiled(this.environment, filename, css);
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
