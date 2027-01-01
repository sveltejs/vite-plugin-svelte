import { pathToFileURL } from 'node:url';
import { browserLogs, getText, isBuild, readFileContent, testDir } from '~utils';
import { build, createServer, rolldownVersion, version, ViteDevServer } from 'vite';
import { VERSION } from 'svelte/compiler';

const svelteMajor = VERSION.split('.', 1)[0];
function snapshotFilename(name: string) {
	return `./__snapshots__/svelte-${svelteMajor}/${name}.txt`;
}

// Rolldown added experimental.importAttributes in 1.3.0, Vite's dev server in 8.5.0.
const hasImportAttributes = isAtLeast(rolldownVersion, 1, 3);
const hasDevImportAttributes = isAtLeast(version, 8, 5);

function isAtLeast(current: string, major: number, minor: number) {
	const [currentMajor, currentMinor] = current.split('.').map(Number);
	return currentMajor > major || (currentMajor === major && currentMinor >= minor);
}

function expectUnprocessedSources(module: Record<string, any>) {
	const { Dummy, source, raw, bytes, moduleSource } = module;
	expect(typeof Dummy).toBe('function');
	expect(source).toBe(raw);
	expect(source).toBe(readFileContent('src/Dummy.svelte'));
	expect(new TextDecoder().decode(bytes)).toBe(source);
	expect(moduleSource).toBe(readFileContent('src/counter.svelte.js'));
}

describe('raw', () => {
	test('does not have failed requests', async () => {
		browserLogs.forEach((msg) => {
			expect(msg).not.toMatch('404');
		});
	});

	test('Dummy.svelte', async () => {
		expect(await getText('#component button')).toBe('dummy clicks: 0');
	});

	test('Dummy.svelte?raw', async () => {
		const result = await getText('#raw');
		await expect(result).toMatchFileSnapshot(snapshotFilename('raw'));
	});
});

describe.runIf(!isBuild)('ssrLoadModule', () => {
	let vite: ViteDevServer;
	let ssrLoadDummy;
	beforeAll(async () => {
		vite = await createServer({
			root: testDir + '/',
			appType: 'custom',
			server: { middlewareMode: true, hmr: false },
			// @ts-expect-error not typed before Vite 8.5
			experimental: { importAttributes: true }
		});
		// needed to init plugins
		await vite.pluginContainer.buildStart({});
		ssrLoadDummy = async (query) =>
			vite
				.ssrLoadModule('./src/Dummy.svelte' + query, { fixStacktrace: true })
				.then((m) => m.default?.code ?? m.default);
		return async () => {
			await vite.close();
			vite = null;
			ssrLoadDummy = null;
		};
	});

	test('?raw', async () => {
		const result = await ssrLoadDummy('?raw');
		await expect(result).toMatchFileSnapshot(snapshotFilename('ssr-raw'));
	});

	test.runIf(hasDevImportAttributes)(
		'text and bytes imports return the unprocessed source',
		async () => {
			expectUnprocessedSources(await vite.ssrLoadModule('./src/entry.js'));
		}
	);
});

test.runIf(isBuild && hasImportAttributes)(
	'SSR text and bytes imports return the unprocessed source',
	async () => {
		await build({
			root: testDir,
			logLevel: 'silent',
			build: {
				ssr: 'src/entry.js',
				outDir: 'dist-ssr',
				rolldownOptions: { experimental: { importAttributes: true } }
			}
		});
		expectUnprocessedSources(await import(pathToFileURL(`${testDir}/dist-ssr/entry.js`).href));
	}
);
