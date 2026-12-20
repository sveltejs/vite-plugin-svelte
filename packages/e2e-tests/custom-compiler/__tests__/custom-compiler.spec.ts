import { getText } from '~utils';

test('compiles components with the compiler option', async () => {
	expect(await getText('#component')).toBe('custom compiler');
});

test('compiles modules with the compiler option', async () => {
	expect(await getText('#module')).toBe('custom compiler');
});
