import {
	isBuild,
	getText,
	editFileAndWaitForHmrComplete,
	e2eServer,
	readFileContent
} from '~utils';

test('should render App', async () => {
	expect(await getText('#hello')).toBe('Hello world');
	expect(await getText('#foobar')).toBe('foobar');
	expect(await getText('#count')).toBe('0');
});

if (!isBuild) {
	test('should log module warnings at their position in the typescript source', async () => {
		const lines = readFileContent('src/counter.svelte.ts').split('\n');
		const line = lines.findIndex((l) => l.includes('new (class'));
		const position = `src/counter.svelte.ts:${line + 1}:${lines[line].indexOf('new')}`;
		await expect
			.poll(() => e2eServer.logs.server.out.find((log) => log.includes('src/counter.svelte.ts:')))
			.toContain(position);
	});

	describe('hmr', () => {
		const updateApp = editFileAndWaitForHmrComplete.bind(null, 'src/App.svelte');

		test('should update App', async () => {
			expect(await getText('#hello')).toBe('Hello world');
			await updateApp((content) => content.replace('world', 'foo'));
			expect(await getText('#hello')).toBe('Hello foo');
		});
	});
}
