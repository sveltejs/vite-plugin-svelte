import type { Warning } from 'svelte/compiler';

export interface LogFn extends SimpleLogFn {
	(message: string, payload?: unknown, namespace?: string): void;

	enabled: boolean;
	once: SimpleLogFn;
}

export interface SimpleLogFn {
	(message: string, payload?: unknown, namespace?: string): void;
}

export type SvelteWarningsMessage = {
	id: string;
	filename: string;
	normalizedFilename: string;
	timestamp: number;
	warnings: Warning[]; // warnings passed to defaultHandler, or allWarnings if onwarn is not set
	allWarnings: Warning[]; // includes warnings filtered by onwarn and our extra vite plugin svelte warnings
	rawWarnings: Warning[]; // raw compiler output
};

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
