import { getEl, getText, isBuild, readVitePrebundleMetadata } from '~utils';

test('compiles components with the compiler option', async () => {
	expect(await getText('#component')).toBe('custom compiler');
});

test('compiles modules with the compiler option', async () => {
	expect(await getText('#module')).toBe('custom compiler');
});

test('preprocesses with the compiler option', async () => {
	expect(await getText('#preprocess')).toBe('custom preprocess');
});

test('compiles dependencies with the compiler option', async () => {
	const [shared, local] = await Promise.all([
		getEl('button:nth-of-type(1)'),
		getEl('button:nth-of-type(2)')
	]);
	expect(await getText(local)).toBe('local count from custom compiler is 0');
	await shared.click();
	await expect.poll(() => getText(shared)).toBe('shared count is 10');
});

test.skipIf(isBuild)('prebundles the dependency', () => {
	const metadata = JSON.parse(readVitePrebundleMetadata());
	expect(Object.keys(metadata.optimized)).toContain('e2e-test-dep-svelte-module');
});
