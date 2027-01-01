/** @import { Options, SvelteConfig } from '../public.js' */
/** @import { UserConfig } from 'vite' */

import path from 'node:path';
import process from 'node:process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '@sveltejs/load-config';
import { log } from './log.js';

export const knownSvelteConfigNames = ['js', 'ts', 'mjs', 'mts'].map(
	(ext) => `svelte.config.${ext}`
);

/**
 * @param {UserConfig} [viteConfig]
 * @param {Partial<Options>} [inlineOptions]
 * @returns {Promise<Partial<SvelteConfig> | undefined>}
 */
export async function loadSvelteConfig(viteConfig, inlineOptions) {
	if (inlineOptions?.configFile === false) {
		return;
	}
	const configFile = findConfigToLoad(viteConfig, inlineOptions);
	if (!configFile) {
		return;
	}

	try {
		const stat = fs.statSync(configFile);
		if (!stat.isFile()) {
			throw new Error(`expected a svelte config file at ${configFile}`);
		}

		// Only svelte.config.* paths are loaded directly. Passing a directory or any
		// other filename to loadConfig would resolve Vite again from its own config hook.
		let defaultExport;
		if (path.basename(configFile).startsWith('svelte.config.')) {
			const result = await loadConfig(configFile, {
				version: String(stat.mtimeMs),
				traverse: false // don't search parent directories if the file disappeared
			});
			if (result && 'error' in result) {
				throw result.error;
			}
			defaultExport = result?.config;
		} else {
			defaultExport = (await import(`${pathToFileURL(configFile).href}?t=${stat.mtimeMs}`)).default;
		}
		const config = await defaultExport;
		if (config == null) {
			throw new Error(`invalid export in ${configFile}`);
		}
		return { ...config, configFile };
	} catch (e) {
		log.error(`failed to import config ${configFile}`, e);
		throw e;
	}
}

/**
 * @param {UserConfig | undefined} viteConfig
 * @param {Partial<Options> | undefined} inlineOptions
 * @returns {string | undefined}
 */
function findConfigToLoad(viteConfig, inlineOptions) {
	const root = viteConfig?.root || process.cwd();
	if (inlineOptions?.configFile) {
		const absolutePath = path.resolve(root, inlineOptions.configFile);
		if (!fs.existsSync(absolutePath)) {
			throw new Error(`failed to find svelte config file ${absolutePath}.`);
		}
		return absolutePath;
	} else {
		const existingKnownConfigFiles = knownSvelteConfigNames
			.map((candidate) => path.resolve(root, candidate))
			.filter((file) => fs.existsSync(file));
		if (existingKnownConfigFiles.length === 0) {
			log.info(`no Svelte config found at ${root} - using default configuration.`);
			return;
		} else if (existingKnownConfigFiles.length > 1) {
			log.warn(
				`found more than one svelte config file, using ${existingKnownConfigFiles[0]}. you should only have one!`,
				existingKnownConfigFiles
			);
		}
		return existingKnownConfigFiles[0];
	}
}
