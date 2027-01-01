/** @import { ModuleIdParser } from '../types/id.js' */
/** @import { ResolvedOptions } from '../types/options.js' */
/** @import { PluginAPI } from '../types/plugin-api.js' */
/** @import { CompileOptions, ModuleCompileOptions } from 'svelte/compiler' */
/** @import { Plugin } from 'vite' */

import { buildModuleIdFilter, buildModuleIdParser } from '../utils/id.js';
import * as svelteCompiler from 'svelte/compiler';
import { log, logCompilerWarnings } from '../utils/log.js';
import { toRollupError } from '../utils/error.js';
import { mapToSourceFile } from '../utils/module-positions.js';

/**
 * @param {PluginAPI} api
 * @returns {Plugin}
 */
export function compileModule(api) {
	/**
	 * @type {ResolvedOptions}
	 */
	let options;
	/**
	 * @type {ModuleIdParser}
	 */
	let idParser;

	/**
	 * @type {ModuleCompileOptions}
	 */
	let staticModuleCompileOptions;

	/** @type {Plugin} */
	const plugin = {
		name: 'vite-plugin-svelte:compile-module',
		enforce: 'post',
		async configResolved() {
			options = api.options;
			//@ts-expect-error transform defined below but filter not in type
			plugin.transform.filter = buildModuleIdFilter(options);
			idParser = buildModuleIdParser(options);
			staticModuleCompileOptions = filterNonModuleCompilerOptions(options.compilerOptions);
		},
		transform: {
			async handler(code, id) {
				const ssr = this.environment.config.consumer === 'server';
				const moduleRequest = idParser(id, ssr);
				if (!moduleRequest) {
					return;
				}
				const filename = moduleRequest.filename;
				/** @type {CompileOptions} */
				const compileOptions = {
					...staticModuleCompileOptions,
					dev: !this.environment.config.isProduction,
					generate: ssr ? 'server' : 'client',
					filename
				};
				const dynamicCompileOptions = await options?.dynamicCompileOptions?.({
					filename,
					code,
					compileOptions,
					environment: this.environment
				});
				if (dynamicCompileOptions && log.debug.enabled) {
					log.debug(
						`dynamic compile options for  ${filename}: ${JSON.stringify(dynamicCompileOptions)}`,
						undefined,
						'compileModule'
					);
				}
				const finalCompileOptions = dynamicCompileOptions
					? {
							...compileOptions,
							...dynamicCompileOptions
						}
					: compileOptions;
				if (dynamicCompileOptions?.experimental) {
					finalCompileOptions.experimental = {
						...compileOptions.experimental,
						...dynamicCompileOptions.experimental
					};
				}
				const finalModuleCompileOptions = filterNonModuleCompilerOptions(finalCompileOptions);
				if (log.debug.enabled) {
					log.debug(
						`final ModuleCompileOptions for  ${filename}: ${JSON.stringify(finalModuleCompileOptions)}`,
						undefined,
						'compileModule'
					);
				}
				let compileResult;
				try {
					compileResult = (options.compiler ?? svelteCompiler).compileModule(
						code,
						finalModuleCompileOptions
					);
				} catch (e) {
					const mapped = mapToSourceFile(this, [e], code, filename);
					const error = toRollupError(e, options);
					if (mapped) {
						// without this vite maps the position twice
						error.pluginCode = code;
						error.plugin = plugin.name;
						if (error.loc) {
							error.loc.file = filename;
						}
					}
					throw error;
				}
				try {
					mapToSourceFile(this, compileResult.warnings, code, filename);
					logCompilerWarnings(moduleRequest, compileResult.warnings, options);
				} catch (e) {
					throw toRollupError(e, options);
				}
				return compileResult.js;
			}
		}
	};
	return plugin;
}

/**
 *
 * @param {CompileOptions} compilerOptions
 * @return {ModuleCompileOptions}
 */
export function filterNonModuleCompilerOptions(compilerOptions) {
	/** @type {Array<keyof ModuleCompileOptions>} */
	const knownModuleCompileOptionNames = [
		'dev',
		'generate',
		'filename',
		'rootDir',
		'warningFilter',
		'experimental'
	];
	// not typed but this is temporary until svelte itself ignores CompileOptions passed to compileModule
	const experimentalModuleCompilerOptionNames = ['async'];

	/** @type {ModuleCompileOptions} */
	const filtered = filterByPropNames(compilerOptions, knownModuleCompileOptionNames);
	if (filtered.experimental) {
		filtered.experimental = filterByPropNames(
			filtered.experimental,
			experimentalModuleCompilerOptionNames
		);
	}
	return filtered;
}

/**
 *
 * @param {object} o
 * @param {string[]} names
 * @returns {object}
 */
function filterByPropNames(o, names) {
	return Object.fromEntries(Object.entries(o).filter(([name]) => names.includes(name)));
}
