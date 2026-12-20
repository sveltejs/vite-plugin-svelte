import { isBuild, getColor, editFile, hmrUpdateTimeout } from '~utils';

test('should render App', async () => {
	expect(await getColor('#label')).toBe('blue');
});

if (!isBuild) {
	describe('hmr', () => {
		test('should apply style updates when a dependency shared by preprocessor and compiled css changes', async () => {
			editFile('src/color.txt', () => 'magenta');
			await expect.poll(() => getColor('#label'), { timeout: hmrUpdateTimeout }).toBe('magenta');
		});
	});
}
