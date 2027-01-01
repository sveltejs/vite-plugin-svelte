/** @import { CompileSvelte } from '../types/compile.js' */
/** @import { ResolvedOptions } from '../types/options.js' */
/** @import { PluginAPI } from '../types/plugin-api.js' */
/** @import { Plugin } from 'vite' */

import { toRollupError } from '../utils/error.js';
import { logCompilerWarnings } from '../utils/log.js';

// svelte reports `hasGlobal: false` for `:global {...}` blocks and comments out their wrapper,
// without this check their styles would only apply once a lazy chunk using the component loads
const GLOBAL_BLOCK_RE = /\/\* :global\s*\{\*\//;

// imports like `import './menu.css'`, except those added by svelte or this plugin.
// Without this check they'd be lost if only a re-export of the component's module is used
const SIDE_EFFECT_IMPORT_RE = /^import\s*['"](?!svelte\/internal\/|.*[?&]svelte&type=style)/m;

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
					compileData = await compileSvelte(
						svelteRequest,
						code,
						options,
						this.environment,
						this.getCombinedSourcemap()
					);
				} catch (e) {
					throw toRollupError(e, options);
				}
				if (compileData.compiled?.warnings) {
					logCompilerWarnings(svelteRequest, compileData.compiled.warnings, options);
				}

				const { js, css } = compileData.compiled;
				// a component whose css is absent or fully scoped can be dropped when unused,
				// unless it registers a custom element, which can be imported only for that side effect
				const sideEffectFree =
					(!css || (css.hasGlobal === false && !GLOBAL_BLOCK_RE.test(css.code))) &&
					!SIDE_EFFECT_IMPORT_RE.test(js.code) &&
					!js.code.includes('customElements.define(');

				return {
					...js,
					...(sideEffectFree ? { moduleSideEffects: false } : {}),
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
