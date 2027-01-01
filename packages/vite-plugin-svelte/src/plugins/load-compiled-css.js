/** @import { PluginAPI } from '../types/plugin-api.js' */
/** @import { Plugin } from 'vite' */

import { log } from '../utils/log.js';
import { SVELTE_VIRTUAL_STYLE_ID_REGEX } from '../utils/constants.js';
import { isBundledDev } from '../utils/bundled-dev-css.js';

const filter = { id: SVELTE_VIRTUAL_STYLE_ID_REGEX };

/**
 * @param {PluginAPI} api
 * @returns {Plugin}
 */
export function loadCompiledCss(api) {
	let useLocalCache = false;

	/** @type{Map<string,any>} */
	const buildWatchCssCache = new Map();
	return {
		name: 'vite-plugin-svelte:load-compiled-css',

		configResolved(c) {
			const isDev = c.command === 'serve';
			const isBuildWatch = !!c.build?.watch;
			useLocalCache = isDev || isBuildWatch;
		},

		resolveId: {
			filter, // same filter in load to ensure minimal work
			handler(id) {
				log.debug(`resolveId resolved virtual css module ${id}`, undefined, 'resolve');
				return id;
			}
		},
		load: {
			filter,
			async handler(id) {
				const ssr = this.environment.config.consumer === 'server';
				const svelteRequest = api.idParser(id, ssr);
				if (!svelteRequest) {
					return;
				}

				if (isBundledDev(this.environment)) {
					const { filename } = svelteRequest;
					// The bundler currently doesn't reload a ?query module when its file
					// changes, so we need to track them manually for now
					// see https://github.com/rolldown/rolldown/issues/10962
					this.addWatchFile(filename);
					// The bundler loads the css while the component recompiles, so without
					// waiting for the component the page would get the previous css
					await this.load({ id: filename });
					for (const dep of api.bundledDevCss.dependencies(this.environment, filename)) {
						this.addWatchFile(dep);
					}
				} else if (this.environment.mode === 'dev') {
					// A shared dependency can invalidate both modules. Wait for the
					// component transform before reading its CSS from module metadata.
					const mod = this.environment.moduleGraph.getModuleById(svelteRequest.filename);
					if (mod && !mod.transformResult) {
						await this.environment.transformRequest(mod.url);
					}
				}

				let cachedCss = this.getModuleInfo(svelteRequest.filename)?.meta.svelte?.css;
				// vite drops css scoped to a module that is not in the bundle
				const scopeToComponent = !!cachedCss;
				let componentId = svelteRequest.filename;
				if (!cachedCss) {
					// some module IDs have a ?v=... query string suffix in addition to the
					// filename. We can retrieve this by running resolve again
					const resolvedId = await this.resolve(svelteRequest.filename);
					if (resolvedId?.id) {
						componentId = resolvedId.id;
						cachedCss = this.getModuleInfo(componentId)?.meta.svelte?.css;
					}
				}

				// without this, styles go missing for components only imported with a query or attributes
				if (!cachedCss) {
					for (const moduleId of this.getModuleIds()) {
						if (moduleId.startsWith(`${svelteRequest.filename}?`)) {
							cachedCss = this.getModuleInfo(moduleId)?.meta.svelte?.css;
							if (cachedCss) break;
						}
					}
				}

				// in `build --watch` or dev ssr reloads getModuleInfo only returns changed module data.
				// To ensure virtual css is loaded unchanged, we cache it here separately
				if (useLocalCache) {
					if (cachedCss) {
						buildWatchCssCache.set(svelteRequest.filename, cachedCss);
					} else {
						cachedCss = buildWatchCssCache.get(svelteRequest.filename);
					}
				}

				// css requested before its component would otherwise be the raw svelte source
				if (!cachedCss && this.environment.mode === 'dev') {
					await this.environment.transformRequest(svelteRequest.filename);
					cachedCss = this.getModuleInfo(componentId)?.meta.svelte?.css;
				}

				if (cachedCss) {
					const { hasGlobal, ...css } = cachedCss;
					if (hasGlobal === false && scopeToComponent) {
						// hasGlobal was added in svelte 5.26.0, so make sure it is boolean false
						css.meta ??= {};
						css.meta.vite ??= {};
						css.meta.vite.cssScopeTo = [svelteRequest.filename, 'default'];
					}
					css.moduleType = 'css';
					return css;
				} else {
					log.warn(`failed to load virtual css module ${id}`, undefined, 'load');
				}
			}
		}
	};
}
