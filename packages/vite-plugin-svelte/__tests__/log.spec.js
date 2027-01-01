import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log, logCompilerWarnings } from '../src/utils/log.js';

const request = { filename: 'App.svelte' };
const warning = { filename: request.filename, message: 'Missing alt attribute', frame: '<img>' };

describe('logCompilerWarnings', () => {
	beforeEach(() => {
		vi.spyOn(log, 'info').mockImplementation(() => {});
		vi.spyOn(log, 'warn').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('prints warnings by default in dev', () => {
		logCompilerWarnings(request, [warning], { isBuild: false });
		expect(log.info).toHaveBeenCalledExactlyOnceWith('App.svelte Missing alt attribute');
	});

	it('prints warnings with their code frame by default in builds', () => {
		logCompilerWarnings(request, [warning], { isBuild: true });
		expect(log.warn).toHaveBeenCalledExactlyOnceWith(
			'App.svelte Missing alt attribute',
			warning.frame
		);
	});

	it.each([false, true])('lets onwarn silence compiler warnings (isBuild: %s)', (isBuild) => {
		logCompilerWarnings(request, [warning], { isBuild, onwarn() {} });
		expect(log.info).not.toHaveBeenCalled();
		expect(log.warn).not.toHaveBeenCalled();
	});

	it('only prints and forwards warnings passed to the default handler', () => {
		const send = vi.fn();
		const ignored = { filename: request.filename, message: 'Ignored' };
		logCompilerWarnings(request, [warning, ignored], {
			isBuild: false,
			onwarn(w, defaultHandler) {
				if (w !== ignored) defaultHandler(w);
			},
			experimental: { sendWarningsToBrowser: true },
			server: { ws: { send } }
		});
		expect(log.info).toHaveBeenCalledExactlyOnceWith('App.svelte Missing alt attribute');
		expect(send).toHaveBeenCalledWith(
			'svelte:warnings',
			expect.objectContaining({ warnings: [warning], allWarnings: [warning, ignored] })
		);
	});
});
