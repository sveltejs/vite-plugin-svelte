/** @import { Code } from '../types/compile.js' */
/** @import { ResolvedOptions } from '../types/options.js' */
/** @import { PluginAPI } from '../types/plugin-api.js' */
/** @import { StatCollection } from '../types/vite-plugin-svelte-stats.js' */
/** @import { CompileOptions } from 'svelte/compiler' */
/** @import { Plugin, Rolldown, UserConfig } from 'vite' */

import { createHash, randomUUID } from 'node:crypto';
import * as svelte from 'svelte/compiler';
import { transformWithOxc } from 'vite';
import { log } from '../utils/log.js';
import { toRollupError } from '../utils/error.js';
import { SVELTE_IMPORTS, TYPE_ATTRIBUTE_ID_REGEX } from '../utils/constants.js';
import { isDepExcluded } from 'vitefu';
import { filterNonModuleCompilerOptions } from './compile-module.js';

/**
 * @typedef {NonNullable<Rolldown.Plugin>} RollupPlugin
 */

/**
 * options prebundling may read, changing any other would keep serving stale dependencies
 * `compiler` is not in the list because it has its own cache key
 * @typedef {Pick<ResolvedOptions, typeof PREBUNDLE_SENSITIVE_OPTIONS[number] | 'compiler'>} PrebundleOptions
 */

const optimizeSveltePluginName = 'vite-plugin-svelte:optimize';
const optimizeSvelteModulePluginName = 'vite-plugin-svelte:optimize-module';
const optimizeSvelteModuleTypeScriptPluginName = 'vite-plugin-svelte:optimize-module-typescript';

/**
 * @param {PluginAPI} api
 * @returns {Plugin}
 */
export function setupOptimizer(api) {
	/**
	 * changes with the Svelte options, or on every start with a custom compiler, which has no reliable key
	 * @type {string | undefined}
	 */
	let optionsCacheKey;

	return {
		name: 'vite-plugin-svelte:setup-optimizer',
		apply: 'serve',
		configEnvironment(name, config) {
			// fall back to vite behavior when consumer isn't set
			const consumer = (config.consumer ?? name === 'client') ? 'client' : 'server';
			/** @type {UserConfig['optimizeDeps']} */
			const optimizeDeps = {
				// Experimental Vite API to allow these extensions to be scanned and prebundled
				extensions: ['.svelte']
			};

			// Add optimizer plugins to prebundle Svelte files.
			/** @type {() => string | undefined} */
			const cacheKey = () => optionsCacheKey;
			optimizeDeps.rolldownOptions = {
				plugins: [
					rolldownOptimizerPlugin(api, name, consumer, true, cacheKey),
					// we need to compile any typescript files to javascript before it
					// reaches `svelte.compileModule` (which only parses js)
					rolldownOptimizerTypeScriptPlugin(),
					rolldownOptimizerPlugin(api, name, consumer, false, cacheKey)
				]
			};

			if (consumer === 'server' && !isDepExcluded('svelte', config.optimizeDeps?.exclude ?? [])) {
				optimizeDeps.include = [...SVELTE_IMPORTS];
			}

			return { optimizeDeps };
		},
		configResolved() {
			const { options } = api;
			if (options.compiler) {
				optionsCacheKey = `custom-compiler-${randomUUID().slice(0, 8)}`;
			} else if (options.prebundleSvelteLibraries) {
				optionsCacheKey = `options-${hashOptions(options)}`;
			} else {
				optionsCacheKey = undefined;
			}
		}
	};
}

/**
 * @param {import('../types/plugin-api.d.ts').PluginAPI} api
 * @param {string} environmentName
 * @param {'server'|'client'} consumer
 * @param {boolean} components
 * @param {() => string | undefined} cacheKey
 * @return {Rolldown.Plugin}
 */
function rolldownOptimizerPlugin(api, environmentName, consumer, components, cacheKey) {
	const name = components ? optimizeSveltePluginName : optimizeSvelteModulePluginName;
	const statsName = components ? 'prebundle library components' : 'prebundle library modules';
	const includeRe = components ? /^[^?#]+\.svelte(?:[?#]|$)/ : /^[^?#]+\.svelte\.[jt]s(?:[?#]|$)/;
	const generate = consumer === 'server' ? 'server' : 'client';
	/** @type {StatCollection | undefined} */
	let statsCollection;

	/**@type {Rolldown.Plugin}*/
	const plugin = {
		// Vite puts these names in the optimizer cache key, which also versions the prebundled urls
		// `optimizeDeps.force` keeps the old urls, so browsers would show their stale cached copy
		get name() {
			const key = cacheKey();
			return key ? `${name}:${key}` : name;
		}
	};

	plugin.options = (opts) => {
		if (isScanner(opts)) {
			delete plugin.buildStart;
			delete plugin.transform;
			delete plugin.buildEnd;
		} else {
			plugin.transform = {
				filter: { id: { include: includeRe, exclude: TYPE_ATTRIBUTE_ID_REGEX } },
				/**
				 * @param {string} code
				 * @param {string} filename
				 */
				async handler(code, filename) {
					try {
						const environment =
							/**
							 * Given the order of plugin execution, we can be sure that the environment is already there.
							 * @type {import("vite").Environment}
							 */ (api.options.server?.environments[environmentName]);
						if (components) {
							return await compileSvelte(
								api.options,
								{ filename, code },
								generate,
								environment,
								statsCollection
							);
						}
						return await compileSvelteModule(
							api.options,
							{ filename, code },
							generate,
							environment,
							statsCollection
						);
					} catch (e) {
						throw toRollupError(e, api.options);
					}
				}
			};
			plugin.buildStart = () => {
				statsCollection = api.options.stats?.startCollection(statsName, {
					logResult: (c) => c.stats.length > 1
				});
			};
			plugin.buildEnd = () => {
				statsCollection?.finish();
			};
		}
	};

	return plugin;
}

/**
 * Transpiles `.svelte.ts` modules to JavaScript before they reach `svelte.compileModule`.
 * Rolldown only does this after plugin transforms, which is too late for us
 * @return {Rolldown.Plugin}
 */
function rolldownOptimizerTypeScriptPlugin() {
	/** @type {Rolldown.Plugin} */
	const plugin = {
		name: optimizeSvelteModuleTypeScriptPluginName
	};

	plugin.options = (opts) => {
		if (isScanner(opts)) {
			delete plugin.transform;
		} else {
			plugin.transform = {
				filter: {
					id: { include: /^[^?#]+\.svelte\.ts(?:[?#]|$)/, exclude: TYPE_ATTRIBUTE_ID_REGEX }
				},
				/**
				 * @param {string} code
				 * @param {string} filename
				 */
				async handler(code, filename) {
					const { code: js, map } = await transformWithOxc(code, filename, {
						lang: 'ts',
						target: 'esnext'
					});
					return { code: js, map, moduleType: 'js' };
				}
			};
		}
	};

	return plugin;
}

/**
 * Checks if we're currently in the `optimizeDeps` scanner phase so that we can
 * potentially skip unnecessary work.
 * @param {Rolldown.InputOptions} opts
 * @returns {boolean}
 */
function isScanner(opts) {
	return /** @type {Plugin[]} */ (opts.plugins).some(
		(/** @type {{ name: string; } | undefined} */ p) => p?.name === 'vite:dep-scan:resolve'
	);
}

/**
 * @param {PrebundleOptions} options
 * @param {{ filename: string, code: string }} input
 * @param {'client'|'server'} generate
 * @param {import('vite').Environment} environment
 * @param {StatCollection} [statsCollection]
 * @returns {Promise<Code>}
 */
async function compileSvelte(options, { filename, code }, generate, environment, statsCollection) {
	let css = options.compilerOptions.css;
	if (css !== 'injected') {
		// TODO ideally we'd be able to externalize prebundled styles too, but for now always put them in the js
		css = 'injected';
	}
	/** @type {CompileOptions} */
	const compileOptions = {
		dev: true, // default to dev: true because prebundling is only used in dev
		...options.compilerOptions,
		css,
		filename,
		generate
	};

	let preprocessed;

	if (options.preprocess) {
		try {
			preprocessed = await (options.compiler ?? svelte).preprocess(code, options.preprocess, {
				filename
			});
		} catch (e) {
			e.message = `Error while preprocessing ${filename}${e.message ? ` - ${e.message}` : ''}`;
			throw e;
		}
		if (preprocessed.map) compileOptions.sourcemap = preprocessed.map;
	}

	const finalCode = preprocessed ? preprocessed.code : code;

	let dynamicCompileOptions;
	if (options.dynamicCompileOptions) {
		dynamicCompileOptions = await options.dynamicCompileOptions({
			filename,
			code: finalCode,
			compileOptions,
			environment
		});
	}

	if (dynamicCompileOptions && log.debug.enabled) {
		log.debug(
			`dynamic compile options for  ${filename}: ${JSON.stringify(dynamicCompileOptions)}`,
			undefined,
			'compile'
		);
	}

	const finalCompileOptions = dynamicCompileOptions
		? {
				...compileOptions,
				...dynamicCompileOptions
			}
		: compileOptions;
	const endStat = statsCollection?.start(filename);
	const compiled = (options.compiler ?? svelte).compile(finalCode, finalCompileOptions);
	if (endStat) {
		endStat();
	}
	return {
		...compiled.js,
		moduleType: 'js'
	};
}

/**
 * @param {PrebundleOptions} options
 * @param {{ filename: string; code: string }} input
 * @param {'client'|'server'} generate
 * @param {import('vite').Environment} environment
 * @param {StatCollection} [statsCollection]
 * @returns {Promise<Code>}
 */
async function compileSvelteModule(
	options,
	{ filename, code },
	generate,
	environment,
	statsCollection
) {
	/** @type {CompileOptions} */
	const compileOptions = {
		...options.compilerOptions,
		dev: options.compilerOptions?.dev ?? true, // default to dev: true because prebundling is only used in dev
		filename,
		generate
	};
	const dynamicCompileOptions = await options.dynamicCompileOptions?.({
		filename,
		code,
		compileOptions,
		environment
	});
	const endStat = statsCollection?.start(filename);
	const compiled = (options.compiler ?? svelte).compileModule(
		code,
		filterNonModuleCompilerOptions({ ...compileOptions, ...dynamicCompileOptions })
	);
	if (endStat) {
		endStat();
	}
	return {
		...compiled.js,
		moduleType: 'js'
	};
}

// List of options that changes the prebundling result
const PREBUNDLE_SENSITIVE_OPTIONS = /** @type {const} */ ([
	'compilerOptions',
	'configFile',
	'dynamicCompileOptions',
	'experimental',
	'extensions',
	'preprocess'
]);

/**
 * @param {PrebundleOptions} options
 * @returns {string}
 */
function hashOptions(options) {
	const values = PREBUNDLE_SENSITIVE_OPTIONS.map((key) => options[key]);
	const json = JSON.stringify(values, (_, value) => {
		// Handle preprocessors and dynamicCompileOptions
		return typeof value === 'function' ? value.toString() : value;
	});
	return createHash('sha256').update(json).digest('hex').slice(0, 8);
}
