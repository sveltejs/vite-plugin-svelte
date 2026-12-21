// setup and test utils for e2e tests
// vitest runs this as the setup file, and any e2e test can import from it as '~utils', e.g.
// `import { getColor } from '~utils'`
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import colors from 'css-color-names';
import { chromium, type ElementHandle, type Page } from 'playwright-core';
import { beforeAll, onTestFailed, type RunnerTestFile } from 'vitest';

import { VERSION } from 'svelte/compiler';
import sveltePkg from 'svelte/package.json' with { type: 'json' };

export const SVELTE_DEPENDS_ON_CLSX = 'clsx' in sveltePkg.dependencies;

const [SVELTE_MAJOR, SVELTE_MINOR] = VERSION.split('.').map(Number);
// TODO remove once the svelte peer dependency is 5.59 or higher
export const HAS_SVELTE_CUSTOM_RENDERER =
	SVELTE_MAJOR > 5 || (SVELTE_MAJOR === 5 && SVELTE_MINOR >= 59);

export const isWin = process.platform === 'win32';
export const isCI = !!process.env.CI;

export const isBuildWatch = !!process.env.TEST_BUILD_WATCH;
export const isBuild = isBuildWatch || !!process.env.TEST_BUILD;
export const testMode = isBuildWatch ? 'build:watch' : process.env.TEST_BUILD ? 'build' : 'serve';
/**
 * Path to the test folder
 */
export let testDir: string;

export const browserLogs: string[] = [];

export let page: Page = undefined!;
export let e2eServer: E2EServer;

export interface E2EServer {
	port: number;
	logs: {
		server?: { out: string[]; err: string[] };
		build?: { out: string[]; err: string[] };
		watch?: { out: string[]; err: string[] };
	};
	close: () => Promise<void>;
}

let tempDir: string;
let err: Error;

const onConsole = (msg) => {
	browserLogs.push(msg.text());
};

export const hmrUpdateTimeout = 10000;

const hexToNameMap: Record<string, string> = {};
Object.keys(colors).forEach((color) => {
	hexToNameMap[colors[color]] = color;
});

function componentToHex(c: number): string {
	const hex = c.toString(16);
	return hex.length == 1 ? '0' + hex : hex;
}

function rgbToHex(rgb: string): string {
	const match = rgb.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
	if (match) {
		const [_, rs, gs, bs] = match;
		return (
			'#' +
			componentToHex(parseInt(rs, 10)) +
			componentToHex(parseInt(gs, 10)) +
			componentToHex(parseInt(bs, 10))
		);
	} else {
		return '#000000';
	}
}

const timeout = (n: number) => new Promise((r) => setTimeout(r, n));

async function toEl(el: string | ElementHandle): Promise<ElementHandle> {
	if (typeof el === 'string') {
		return await page.$(el, { strict: true });
	}
	return el;
}

export async function getColor(el: string | ElementHandle) {
	el = await toEl(el);
	if (el == null) {
		return null;
	}
	const rgb = await el.evaluate((el) => getComputedStyle(el as Element).color);
	return hexToNameMap[rgbToHex(rgb)] || rgb;
}

export async function getPseudoContent(
	el: string | ElementHandle,
	pseudoElement: 'before' | 'after'
) {
	el = await toEl(el);
	return el == null
		? null
		: el.evaluate(
				(el, pseudoEl) => getComputedStyle(el as Element, pseudoEl).content,
				pseudoElement
			);
}

export function readFileContent(filename: string) {
	filename = path.resolve(testDir, filename);
	return fs.readFileSync(filename, 'utf-8');
}

export function editFile(filename: string, replacer: (str: string) => string) {
	if (testMode === 'build') return;
	filename = path.resolve(testDir, filename);
	const content = fs.readFileSync(filename, 'utf-8');
	const modified = replacer(content);
	fs.writeFileSync(filename, modified);
	return modified;
}

export function addFile(filename: string, content: string) {
	fs.writeFileSync(path.resolve(testDir, filename), content);
}

export function removeFile(filename: string) {
	fs.unlinkSync(path.resolve(testDir, filename));
}

export function findAssetFile(match: string | RegExp, base = '') {
	const assetsDir = path.join(testDir, 'dist', base, 'assets');
	const files = fs.readdirSync(assetsDir);
	const file = files.find((file) => {
		return file.match(match);
	});
	return file ? fs.readFileSync(path.resolve(assetsDir, file), 'utf-8') : '';
}

/**
 * Poll a getter until the value it returns includes the expected value.
 */
export async function untilMatches(
	getValue: () => string | Promise<string>,
	matches: string,
	msg: string
) {
	if (testMode === 'build') return;

	const maxTries = process.env.CI ? 100 : 20;
	for (let tries = 0; tries < maxTries; tries++) {
		const current = await getValue();
		if (current != null && typeof current !== 'string') {
			throw new Error('getValue must return a string, received: ' + typeof current);
		}
		if (current?.includes(matches) || tries === maxTries - 1) {
			expect(current, msg).toMatch(matches);
			break;
		} else {
			await timeout(50);
		}
	}
}

export async function sleep(n: number) {
	return timeout(n);
}

export async function getEl(selector: string) {
	return toEl(selector);
}

export async function getText(el: string | ElementHandle, immediate?: boolean) {
	el = await toEl(el);
	if (!immediate) {
		// svelte5 introduced more asynchronicity in https://github.com/sveltejs/svelte/pull/11706
		// await with the same implementation to stick as close as possible to the update timing
		await page.evaluate(async () => {
			await new Promise((fulfil) => {
				requestAnimationFrame(() => {
					setTimeout(fulfil, 0);
				});
			});
		});
	}
	return el ? el.textContent() : null;
}

export async function hmrUpdateComplete(file, timeout) {
	let id;
	let pageConsoleListener;
	const timerPromise = new Promise(
		(_, reject) =>
			(id = setTimeout(() => {
				reject(`timeout for ${file} after ${timeout}`);
			}, timeout))
	);
	const pagePromise = new Promise((resolve) => {
		pageConsoleListener = (data) => {
			const text = data.text();
			if (text.indexOf(file) > -1) {
				resolve(file);
			}
		};
		page.on('console', pageConsoleListener);
	});

	return Promise.race([timerPromise, pagePromise]).finally(() => {
		page.off('console', pageConsoleListener);
		clearTimeout(id);
	});
}

export async function editFileAndWaitForHmrComplete(file, replacer, fileUpdateToWaitFor?) {
	const newContent = editFile(file, replacer);
	if (!fileUpdateToWaitFor) {
		fileUpdateToWaitFor = file;
	}
	try {
		await hmrUpdateComplete(fileUpdateToWaitFor, hmrUpdateTimeout);
	} catch (e) {
		const maxTries = isCI && isWin ? 3 : 1;
		let lastErr;
		for (let i = 1; i <= maxTries; i++) {
			try {
				console.log(`retry #${i} of hmr update for ${file}`);
				editFile(file, () => newContent + '\n'.repeat(i));
				await hmrUpdateComplete(fileUpdateToWaitFor, hmrUpdateTimeout);
				return;
			} catch (e) {
				lastErr = e;
			}
		}
		await saveScreenshot(`failed_update_${file}`);
		throw lastErr;
	}
}

export async function editFileAndWaitForBuildWatchComplete(file, replacer) {
	// edits are cumulative, so a retry would apply them on top of the failed attempt
	const original = readFileContent(file);
	onTestFailed(async () => {
		if (readFileContent(file) === original) {
			await reloadPage();
			return;
		}
		editFile(file, () => original);
		await waitForBuildWatchAndPageReload(hmrUpdateTimeout);
	});
	const newContent = editFile(file, replacer);

	try {
		await waitForBuildWatchAndPageReload(hmrUpdateTimeout);
	} catch (e) {
		const maxTries = isCI && isWin ? 3 : 1;
		let lastErr;
		for (let i = 1; i <= maxTries; i++) {
			try {
				console.log(`retry #${i} of build:watch update for ${file}`);
				editFile(file, () => newContent + '\n'.repeat(i));
				await waitForBuildWatchAndPageReload(hmrUpdateTimeout);
				return;
			} catch (e) {
				lastErr = e;
			}
		}
		await saveScreenshot(`failed_update_${file}`);
		throw lastErr;
	}
}

export function hmrCount(file) {
	return browserLogs.filter((line) => line.includes('hot updated') && line.includes(file)).length;
}

export async function saveScreenshot(name: string) {
	if (!page) {
		return;
	}
	const filename = `${new Date().toISOString().replace(/\D/g, '')}_${name
		.toLowerCase()
		.replace(/[^a-z]/g, '_')}.jpeg`;
	const fullpath = path.resolve(testDir, 'screenshots', filename);
	try {
		await page.screenshot({
			fullPage: true,
			type: 'jpeg',
			quality: 70,
			timeout: 2000,
			path: fullpath
		});
	} catch (e) {
		console.log('failed to take screenshot', e);
	}
}

export async function editViteConfig(replacer: (str: string) => string) {
	editFile('vite.config.js', replacer);
	if (testMode === 'serve') {
		await waitForServerRestartAndPageReload();
	}
}

export async function waitForBuildWatchAndPageReload(timeout = 10000) {
	const logs = e2eServer.logs.watch.out;
	const startIdx = logs.length;
	let timeleft = timeout;
	const pollInterval = 50;
	let completed = false;
	while (timeleft > 0) {
		await sleep(pollInterval);
		// vite logs built in on BUNDLE_END after writing, it empties outDir after modules transformed
		// only a build started after the edit includes it, and none may still be running
		const events = logs
			.slice(startIdx)
			.filter((text) => /built in \d+ms\.|build started\.\.\./.test(text));
		const started = events.findLastIndex((text) => text.includes('build started...'));
		if (started !== -1 && started < events.length - 1) {
			completed = true;
			break;
		}
		timeleft -= pollInterval;
	}
	if (!completed) {
		console.log('logs', logs.slice(startIdx));
		throw new Error(`watch rebuild did not finish after ${timeout}ms`);
	}

	await page.reload({ waitUntil: 'load' });
}

export async function waitForServerRestartAndPageReload(timeout = 10000) {
	const logs = e2eServer.logs.server.out;
	const startIdx = logs.length;
	let timeleft = timeout;
	const pollInterval = 50;
	let restarted = false;
	while (timeleft > 0) {
		await sleep(pollInterval);
		if (logs.some((text, i) => i > startIdx && text.endsWith('server restarted.'))) {
			restarted = true;
			break;
		}
		timeleft -= pollInterval;
	}
	if (!restarted) {
		throw new Error(`server did not restart after ${timeout}ms`);
	}
	// wait for vite auto-refresh and connect
	await waitForViteConnect(page);
	// wait for page to completely load
	await page.waitForLoadState();
}

export async function reloadPage() {
	await Promise.all([page.reload(), waitForViteConnect(page)]);
}

export async function fetchPageText() {
	const url = page.url();
	// eslint-disable-next-line n/no-unsupported-features/node-builtins
	const res = await fetch(url);
	if (res.ok) {
		return res.text();
	} else {
		throw new Error(`request to ${url} failed with ${res.status} - ${res.statusText}.`);
	}
}

export function readVitePrebundleMetadata() {
	const metadataPaths = [
		'node_modules/.vite/_metadata.json',
		'node_modules/.vite/deps/_metadata.json' // vite 2.9
	];
	for (const metadataPath of metadataPaths) {
		try {
			const vitePrebundleMetadata = path.resolve(testDir, metadataPath);
			const metadataFile = fs.readFileSync(vitePrebundleMetadata, 'utf8');
			return metadataFile;
		} catch {
			// ignore
		}
	}
	throw new Error('Unable to find vite prebundle metadata');
}

export function getServerErrors() {
	return filterMessages(e2eServer.logs.server.err);
}

export function getWatchErrors() {
	return filterMessages(e2eServer.logs.watch.err);
}
function filterMessages(arr) {
	if (arr.length === 0) {
		return arr;
	}
	const excludes = [];
	excludes.push(
		'`optimizeDeps.esbuildOptions`' //TODO: remove after sveltekit is updated
	);
	// pnpm 11+ prints the `$ <script>` banner to stderr
	return arr.filter((m) => !m.startsWith('$ ') && !excludes.some((e) => m.includes(e)));
}

/**
 * return a unique port for serving this e2e test.
 * dev ports   3500+
 * build ports 5500+
 *
 * needed to avoid port clashes on parallel
 *
 * @param testRoot
 * @param testName
 * @param testMode
 */
const getUniqueTestPort = async (testRoot, testName, testMode) => {
	const testDirs = await fsPromises.readdir(testRoot, { withFileTypes: true });
	const idx = testDirs
		.filter((f) => f.isDirectory())
		.map((d) => d.name)
		.indexOf(testName);
	if (idx < 0) {
		throw new Error(`failed to find ${testName} in ${testRoot}`);
	}
	const basePort = testMode === 'build:watch' ? 7500 : testMode === 'build' ? 5500 : 3500;
	return basePort + idx;
};

const DIR = path.join(os.tmpdir(), 'vitest_playwright_global_setup');

beforeAll(
	// eslint-disable-next-line no-empty-pattern -- The 1st argument inside a fixture must use object destructuring pattern, e.g. ({ task } => {}). so we cannot use _ to signal that it's unused
	async ({}, s) => {
		const suite = s as RunnerTestFile;
		if (!suite.filepath.includes('e2e-tests')) {
			return;
		}

		const segments = suite.filepath.split('/');
		const testName = segments.includes('e2e-tests')
			? segments[segments.indexOf('e2e-tests') + 1]
			: null;

		try {
			const wsEndpoint = fs.readFileSync(path.join(DIR, 'wsEndpoint'), 'utf-8');
			if (!wsEndpoint) {
				throw new Error('wsEndpoint not found');
			}

			const browser = await chromium.connect(wsEndpoint);
			page = await browser.newPage();

			// if this is a test placed under e2e-tests/xxx/__tests__
			// start a vite server in that directory.
			if (testName) {
				page.on('console', onConsole);
				const e2eTestsRoot = path.dirname(fileURLToPath(import.meta.url));

				const srcDir = path.resolve(e2eTestsRoot, testName);

				tempDir = path.resolve(e2eTestsRoot, '../../temp', testMode.replaceAll(':', '_'), testName);
				const directoriesToIgnore = [
					'node_modules',
					'__tests__',
					'dist',
					'build',
					'.svelte',
					'.svelte-kit',
					'logs'
				];
				testDir = tempDir;
				const isIgnored = (file) => {
					const segments = file.split(path.sep);
					return segments.some((segment) => directoriesToIgnore.includes(segment));
				};
				// eslint-disable-next-line n/no-unsupported-features/node-builtins -- cp is available in Node 20 and we only use it for test setup anyway
				await fsPromises.cp(srcDir, tempDir, {
					dereference: true,
					recursive: true,
					filter(file) {
						return !isIgnored(file);
					}
				});

				const e2e_tests_node_modules = path.join(srcDir, 'node_modules');
				const temp_node_modules = path.join(tempDir, 'node_modules');
				if (fs.existsSync(temp_node_modules)) {
					console.error('temp node_modules already exist', temp_node_modules);
				}
				await fsPromises.symlink(e2e_tests_node_modules, temp_node_modules, 'dir');
				const stat = fs.lstatSync(temp_node_modules);
				if (!stat.isSymbolicLink()) {
					console.error(`failed to symlink ${e2e_tests_node_modules} to ${temp_node_modules}`);
				}
				// ensure there is no leftover vite cache
				const tempViteCache = path.join(temp_node_modules, '.vite');
				if (fs.existsSync(tempViteCache)) {
					await fsPromises.rm(tempViteCache, { force: true, recursive: true });
				}
				const logsDir = path.join(tempDir, 'logs');
				if (fs.existsSync(logsDir)) {
					fs.rmSync(logsDir, { recursive: true, force: true });
				}
				// remove strip types flag for node < 22, it doesn't work there
				// TODO: remove once node20 is no longer part of CI
				if (Number(process.versions.node?.split('.', 1)[0]) < 22) {
					const pkgFile = path.join(tempDir, 'package.json');
					const pkgContent = fs.readFileSync(pkgFile, 'utf-8');
					const newContent = pkgContent.replaceAll(
						'NODE_OPTIONS=\\"--experimental-strip-types\\" ',
						''
					);
					fs.writeFileSync(pkgFile, newContent, 'utf-8');
				}
				await fsPromises.mkdir(logsDir);
				const { serve } = await import(path.resolve(e2eTestsRoot, 'e2e-server.js'));
				const port = await getUniqueTestPort(e2eTestsRoot, testName, testMode);
				e2eServer = await serve(tempDir, testMode, port);
				const url = `http://localhost:${port}`;
				await (testMode !== 'serve' ? page.goto(url) : goToUrlAndWaitForViteWSConnect(page, url));
			}
		} catch (e) {
			console.error(`beforeAll failed for ${testName}.`, e);
			// tests are still executed so close page to shorten
			try {
				await page.close();
			} catch (e2) {
				console.error('failed to close page on error', e2);
			}
			throw e;
		}

		return async () => {
			try {
				if (page) {
					page.off('console', onConsole);
					await page.close();
				}
			} catch (e) {
				console.error('failed to close test page', e);
				if (!err) {
					err = e;
				}
			}
			try {
				await e2eServer?.close();
			} catch (e) {
				console.error('failed to close test server', e);
				if (!err) {
					err = e;
				}
			}
			if (tempDir) {
				// unlink node modules to prevent removal of linked modules on cleanup
				const temp_node_modules = path.join(tempDir, 'node_modules');
				try {
					await fsPromises.unlink(temp_node_modules);
				} catch (e) {
					console.error(`failed to unlink ${temp_node_modules}`);
					if (!err) {
						err = e;
					}
				}
				const logDir = path.join(tempDir, 'logs');
				const logFile = path.join(logDir, 'browser.log');
				try {
					await fsPromises.writeFile(logFile, browserLogs.join('\n'));
				} catch (e) {
					console.error(`failed to write browserlogs in ${logFile}`, e);
					if (!err) {
						err = e;
					}
				}
			}

			if (err) {
				throw err;
			}
		};
	},
	isCI ? (isWin ? 60000 : 30000) : 20000
);

async function goToUrlAndWaitForViteWSConnect(page: Page, url: string) {
	return Promise.all([page.goto(url), waitForViteConnect(page, 15000)]);
}

export async function waitForViteConnect(page: Page, timeoutMS = 10000) {
	if (testMode !== 'serve') {
		return Promise.resolve(); // no vite websocket on build
	}
	let timerId;
	let pageConsoleListener;
	const timeoutPromise = new Promise(
		(_, reject) =>
			(timerId = setTimeout(() => {
				reject(`vite client not connected after ${timeoutMS}ms. url: ${page.url()}`);
			}, timeoutMS))
	);
	const connectedPromise = new Promise<void>((resolve) => {
		pageConsoleListener = (data) => {
			const text = data.text();
			if (text.indexOf('[vite] connected.') > -1) {
				resolve();
			}
		};
		page.on('console', pageConsoleListener);
	});

	return Promise.race([connectedPromise, timeoutPromise]).finally(() => {
		page.off('console', pageConsoleListener);
		clearTimeout(timerId);
	});
}
