import type { ResolvedOptions } from './options.d.ts';
import type { IdFilter, IdParser } from './id.d.ts';
import type { CompileSvelte } from './compile.d.ts';
import type { BundledDevCss } from '../utils/bundled-dev-css.js';

/** Data shared between our plugins */
export interface PluginAPI {
	options: ResolvedOptions;
	filter: IdFilter;
	idParser: IdParser;
	compileSvelte: CompileSvelte;
	bundledDevCss: BundledDevCss;
}
