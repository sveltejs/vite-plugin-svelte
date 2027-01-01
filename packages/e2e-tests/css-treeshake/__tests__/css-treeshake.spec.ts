import { browserLogs, findAssetFile, getColor, getEl, getText, isBuild, page } from '~utils';
import { version as viteVersion } from 'vite';
import { expect } from 'vitest';

describe('css-treeshake', () => {
	test('should not have failed requests', async () => {
		browserLogs.forEach((msg) => {
			expect(msg).not.toMatch('404');
		});
	});

	test('should apply css from used components', async () => {
		expect(await getText('#app')).toBe('App');
		expect(await getColor('#app')).toBe('blue');
		expect(await getText('#a')).toBe('A');
		expect(await getColor('#a')).toBe('red');
	});

	test('should apply css from unused components that contain global styles', async () => {
		expect(await getEl('head style[src]'));
		expect(await getColor('#test')).toBe('green'); // from B.svelte
	});

	test('should not render unused components', async () => {
		expect(await getEl('#b')).toBeNull();
		expect(await getEl('#c')).toBeNull();
	});

	if (isBuild) {
		test('should include unscoped global styles from unused components', async () => {
			const cssOutput = findAssetFile(/index-.*\.css/);
			expect(cssOutput).toContain('#test{color:green}'); // from B.svelte
		});
		test('should not include scoped styles from unused components', async () => {
			const cssOutput = findAssetFile(/index-.*\.css/);
			// from C.svelte
			expect(cssOutput).not.toContain('.unused');
		});
		// vite 8.0 keeps these in the entry chunk
		test.skipIf(viteVersion.startsWith('8.0.'))(
			'should not include scoped styles from components only used by another chunk',
			async () => {
				const cssOutput = findAssetFile(/index-.*\.css/);
				const jsOutput = findAssetFile(/index-.*\.js/);
				expect(cssOutput).not.toContain('.lazy-only');
				expect(jsOutput).not.toContain('lazy-only');
			}
		);
	}

	test('should run setup code of a component when only its re-export is used', async () => {
		expect(await getText('#menu-item')).toBe('menu item');
	});

	test('should apply :global blocks before the lazy chunk using them is loaded', async () => {
		expect(await getColor('#load-global')).toBe('purple');
	});

	test('should apply css from components only used by a lazily loaded chunk', async () => {
		await page.click('#load-lazy');
		await page.waitForSelector('#d');
		expect(await getText('#d')).toBe('D');
		expect(await getColor('#d')).toBe('orange');
	});

	test('should register custom elements imported only for their side effect', async () => {
		expect(await page.evaluate(() => !!customElements.get('custom-element'))).toBe(true);
	});
});
