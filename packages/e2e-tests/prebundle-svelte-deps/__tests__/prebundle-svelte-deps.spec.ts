import {
	browserLogs,
	editFile,
	getColor,
	getText,
	isBuild,
	page,
	readVitePrebundleMetadata,
	SVELTE_DEPENDS_ON_CLSX,
	waitForServerRestartAndPageReload
} from '~utils';

async function expectPageToWork() {
	browserLogs.forEach((msg) => {
		expect(msg).not.toMatch('404');
		expect(msg).not.toMatch('Unknown word <script>');
		expect(msg).not.toMatch('failed to load virtual css module');
	});
	expect(await getText('#hybrid .label')).toBe('dependency-import');
	expect(await getColor('#hybrid #sticky-dep')).toBe('purple');
	expect(await getText('#nested #message')).toBe('nested');
	expect(await getText('#nested #cjs-and-esm')).toBe('esm');
	expect(await getText('#api-only')).toBe('api loaded: true');
	expect(await getText('#simple .label')).toBe('dependency-import');
	expect(await getText('#exports-simple .label')).toBe('dependency-import');
	expect(await getText('#module button:first-child')).toBe('count is 0');
	expect(await getText('#module-ts button')).toBe('typed count is 1');
	await page.click('#module-ts button');
	expect(await getText('#module-ts button')).toBe('typed count is 3');
}

test('passes the current environment while compiling a Svelte dependency', async () => {
	expect(await getText('#optimizer-environment')).toBe('    optimizer environment');
});

if (!isBuild) {
	test('page works with pre-bundling enabled', async () => {
		await expectPageToWork();
	});
	test('should optimize svelte dependencies', () => {
		const metadataFile = readVitePrebundleMetadata();
		const metadata = JSON.parse(metadataFile);
		const optimizedPaths = Object.keys(metadata.optimized);
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-simple');
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-exports-simple');
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-api-only');
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-nested');
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-module');
		expect(optimizedPaths).toContain('svelte');
		expect(optimizedPaths.includes('svelte > clsx')).toBe(SVELTE_DEPENDS_ON_CLSX);
	});

	test('should not optimize excluded svelte dependencies', () => {
		const metadataFile = readVitePrebundleMetadata();
		const metadata = JSON.parse(metadataFile);
		const optimizedPaths = Object.keys(metadata.optimized);
		expect(optimizedPaths).not.toContain('e2e-test-dep-scss-only');
		expect(optimizedPaths).not.toContain('e2e-test-dep-svelte-hybrid');
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-hybrid > e2e-test-dep-cjs-only');
	});

	test('dependency styles requested before their component', async () => {
		const url =
			'/node_modules/e2e-test-dep-svelte-simple/src/components/Dependency.svelte?direct&svelte&type=style&lang.css';
		const response = await page.request.get(new URL(url, page.url()).href);
		expect(await response.text()).toContain('.label.svelte-');
	});

	test('page works with pre-bundling disabled', async () => {
		editFile('svelte.config.js', (c) =>
			c.replace('prebundleSvelteLibraries: true', 'prebundleSvelteLibraries: false')
		);
		await waitForServerRestartAndPageReload();
		await expectPageToWork();
		const metadataFile = readVitePrebundleMetadata();
		const metadata = JSON.parse(metadataFile);
		const optimizedPaths = Object.keys(metadata.optimized);
		expect(optimizedPaths).not.toContain('e2e-test-dep-svelte-simple');
		expect(optimizedPaths).not.toContain('e2e-test-dep-svelte-hybrid');

		// this is a bit surprising, we always include js-libraries using svelte
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-api-only');

		expect(optimizedPaths).toContain('e2e-test-dep-svelte-hybrid > e2e-test-dep-cjs-only');
		expect(optimizedPaths).toContain('e2e-test-dep-svelte-simple > e2e-test-dep-cjs-only');
		expect(optimizedPaths).toContain(
			'e2e-test-dep-svelte-nested > e2e-test-dep-svelte-simple > e2e-test-dep-cjs-only'
		);
	});
} else {
	test('page works', async () => {
		await expectPageToWork();
	});
}
