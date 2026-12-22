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

	it.each([false, true])('does not print warnings by default (isBuild: %s)', (isBuild) => {
		logCompilerWarnings(request, [warning], { isBuild });
		expect(log.info).not.toHaveBeenCalled();
		expect(log.warn).not.toHaveBeenCalled();
	});

	it.each([false, true])('lets onwarn opt into printing warnings (isBuild: %s)', (isBuild) => {
		const dependency = { ...warning, filename: 'node_modules/lib/App.svelte' };
		logCompilerWarnings(request, [warning, dependency], {
			isBuild,
			onwarn: (w, defaultHandler) => defaultHandler(w)
		});
		if (isBuild) {
			expect(log.warn).toHaveBeenCalledExactlyOnceWith(
				'App.svelte Missing alt attribute',
				warning.frame
			);
		} else {
			expect(log.info).toHaveBeenCalledOnce();
		}
	});

	it('sends warnings to the browser without printing them', () => {
		const send = vi.fn();
		logCompilerWarnings(request, [warning], {
			isBuild: false,
			experimental: { sendWarningsToBrowser: true },
			server: { ws: { send } }
		});
		expect(send).toHaveBeenCalledWith(
			'svelte:warnings',
			expect.objectContaining({ warnings: [warning] })
		);
		expect(log.info).not.toHaveBeenCalled();
	});

	it('keeps warnings filtered by onwarn out of the terminal and browser warnings list', () => {
		const send = vi.fn();
		logCompilerWarnings(request, [warning], {
			isBuild: false,
			onwarn: () => {},
			experimental: { sendWarningsToBrowser: true },
			server: { ws: { send } }
		});
		expect(send).toHaveBeenCalledWith(
			'svelte:warnings',
			expect.objectContaining({
				warnings: [],
				allWarnings: [warning],
				rawWarnings: [warning]
			})
		);
		expect(log.info).not.toHaveBeenCalled();
	});
});
