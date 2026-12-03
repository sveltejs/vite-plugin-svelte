import type { ResolvedOptions } from './options.d.ts';
import type { IdFilter, IdParser } from './id.d.ts';
import type { Code, CompileSvelte } from './compile.d.ts';
import type { Environment } from 'vite';

export interface PluginAPI {
	options: ResolvedOptions;
	filter: IdFilter;
	idParser: IdParser;
	compileSvelte: CompileSvelte;
	bundledDevCss: BundledDevCss;
}

export interface BundledDevCss {
	/** `filename` is a component or a file one was preprocessed with */
	changed(environment: Environment, filename: string): void;
	/** `dependencies` are the normalized files the preprocessors read for the component */
	preprocessed(environment: Environment, filename: string, dependencies: string[]): void;
	dependencies(environment: Environment, filename: string): string[];
	/** `code` is omitted when the compile failed or the component has no css */
	compiled(environment: Environment, filename: string, code?: Code): void;
	has(environment: Environment, filename: string): boolean;
	/** waits for a compile in progress */
	get(environment: Environment, filename: string): Promise<Code | undefined>;
}
