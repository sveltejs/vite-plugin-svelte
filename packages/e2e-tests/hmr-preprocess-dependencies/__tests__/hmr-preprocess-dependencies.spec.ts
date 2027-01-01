import { isBuild, getColor, editFile, hmrUpdateTimeout } from '~utils';

test('should render App', async () => {
	expect(await getColor('#label')).toBe('blue');
});

if (!isBuild) {
	describe('hmr', () => {
		test('should apply updates when editing a file imported by a style block', async () => {
			// vite reports the imported file with forward slashes while the watcher reports it with
			// native separators, so this only fails on windows if the two are not normalized
			editFile('src/imported.css', (c) => c.replace('color: blue', 'color: magenta'));
			await expect.poll(() => getColor('#label'), { timeout: hmrUpdateTimeout }).toBe('magenta');
		});
	});
}
