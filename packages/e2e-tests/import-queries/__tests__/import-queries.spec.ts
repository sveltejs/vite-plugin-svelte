import { pathToFileURL } from 'node:url';
import { browserLogs, getColor, getText, isBuild, readFileContent, testDir } from '~utils';
import { build, createServer, rolldownVersion, version, ViteDevServer } from 'vite';
import { VERSION } from 'svelte/compiler';

const svelteMajor = VERSION.split('.', 1)[0];
function snapshotFilename(name: string) {
	return `./__snapshots__/svelte-${svelteMajor}/${name}.txt`;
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

test('applies styles of a component only imported with a query', async () => {
	expect(await getColor('#styled')).toBe('red');
});

describe.runIf(!isBuild)('ssrLoadModule', () => {
	let vite: ViteDevServer;
	let ssrLoadDummy;
	beforeAll(async () => {
		vite = await createServer({
			root: testDir + '/',
			appType: 'custom',
			server: { middlewareMode: true, hmr: false },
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

	test('styles requested before their component', async () => {
		const css = (await vite.ssrLoadModule('./src/Styled.svelte?inline&svelte&type=style&lang.css'))
			.default;
		expect(css).toMatch(/^\s*p\.svelte-/);
	});

	// Vite added experimental.importAttributes in 8.5.0.
	const [major, minor] = version.split('.').map(Number);
	test.runIf(major > 8 || minor >= 5)('text import', async () => {
		const { source, raw } = await vite.ssrLoadModule('./src/entry.js');
		expect(source).toBe(raw);
	});
});

// Rolldown added experimental.importAttributes in 1.3.0.
const [major, minor] = rolldownVersion.split('.').map(Number);
const hasImportAttributes = major > 1 || (major === 1 && minor >= 3);

test.runIf(isBuild && hasImportAttributes)(
	'SSR text imports return the unprocessed source',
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
		const { Dummy, source, raw, moduleSource } = await import(
			pathToFileURL(`${testDir}/dist-ssr/entry.js`).href
		);
		expect(typeof Dummy).toBe('function');
		expect(source).toBe(raw);
		expect(source).toBe(readFileContent('src/Dummy.svelte'));
		expect(moduleSource).toBe(readFileContent('src/counter.svelte.js'));
	}
);
