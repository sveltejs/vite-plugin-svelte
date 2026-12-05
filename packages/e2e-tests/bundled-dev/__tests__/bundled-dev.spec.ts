import { editFile, getColor, isBuild, page, reloadPage, sleep } from '~utils';

const getBackgroundColor = () =>
	page.$eval('#css-value', (el) => getComputedStyle(el).backgroundColor);
// one for App.svelte and one for Dependency.svelte
const STYLE_COUNT = 2;
const getStyleCount = () => page.$$eval('style', (styles) => styles.length);
const getStyleContent = () =>
	page.$$eval('style', (styles) => styles.map((style) => style.textContent).join(''));

const updateDeclaration = (from: string, to: string) => {
	editFile('src/App.svelte', (content) => content.replace(from, to));
};

test('should render App', async () => {
	await expect.poll(() => getColor('#css-value')).toBe('red');
	await expect.poll(() => getColor('#dependency-value')).toBe('red');
});

if (!isBuild) {
	describe('hmr', () => {
		test('should apply a changed css value', async () => {
			updateDeclaration('color: red', 'color: blue');
			await expect.poll(() => getColor('#css-value')).toBe('blue');
			expect(await getStyleCount()).toBe(STYLE_COUNT);
		});

		test('should apply a replaced css declaration', async () => {
			updateDeclaration('color: blue', 'background-color: yellow');
			await expect.poll(getBackgroundColor).toBe('rgb(255, 255, 0)');
			expect(await getColor('#css-value')).toBe('black');
			expect(await getStyleCount()).toBe(STYLE_COUNT);
		});

		test('should keep css changes after a reload', async () => {
			await reloadPage();
			await expect.poll(getBackgroundColor).toBe('rgb(255, 255, 0)');
			expect(await getStyleCount()).toBe(STYLE_COUNT);
		});

		test('should apply css that was already used before', async () => {
			updateDeclaration('background-color: yellow', 'color: red');
			await expect.poll(() => getColor('#css-value')).toBe('red');
			expect(await getBackgroundColor()).toBe('rgba(0, 0, 0, 0)');
			expect(await getStyleCount()).toBe(STYLE_COUNT);
		});

		test('should remove css when the style block is removed', async () => {
			let style = '';
			editFile('src/App.svelte', (content) =>
				content.replace(/<style>[^]*<\/style>/, (match) => {
					style = match;
					return '';
				})
			);
			await expect.poll(getStyleContent).not.toContain('#css-value');
			editFile('src/App.svelte', (content) => content + style);
			await expect.poll(() => getColor('#css-value')).toBe('red');
			expect(await getStyleCount()).toBe(STYLE_COUNT);
		});

		test('should apply css after a compile error', async () => {
			editFile('src/App.svelte', (content) => content.replace('<div', '{#if}<div'));
			await expect.poll(() => page.$$eval('vite-error-overlay', (els) => els.length)).toBe(1);
			editFile('src/App.svelte', (content) =>
				content.replace('{#if}', '').replace('color: red', 'color: blue')
			);
			await expect.poll(() => getColor('#css-value')).toBe('blue');
		});

		test('should apply a change to a file imported by a style block', async () => {
			editFile('src/imported.css', (content) => content.replace('color: red', 'color: blue'));
			await expect.poll(() => getColor('#dependency-value')).toBe('blue');
			expect(await getStyleCount()).toBe(STYLE_COUNT);
		});

		test('should apply css after an error in an imported file', async () => {
			editFile('src/imported.css', (content) => content.replace('color: blue;', 'color: blue; {'));
			await expect.poll(() => page.$$eval('vite-error-overlay', (els) => els.length)).toBe(1);
			editFile('src/imported.css', (content) => content.replace('color: blue; {', 'color: green;'));
			await expect.poll(() => getColor('#dependency-value')).toBe('green');
		});

		test('should ignore a file that a style block no longer imports', async () => {
			editFile('src/Dependency.svelte', (content) =>
				content.replace("@import './imported.css';", '#dependency-value { color: red; }')
			);
			await expect.poll(() => getColor('#dependency-value')).toBe('red');
			editFile('src/imported.css', (content) => content.replace('color: green', 'color: blue'));
			editFile('src/Dependency.svelte', (content) =>
				content.replace('color: red', 'color: purple')
			);
			await expect.poll(() => getColor('#dependency-value')).toBe('purple');
		});
	});
}
