interface Options {
	start: number;
}

export const read = (options: Options) => String($state(options.start));

// the line of the error has to exist in the stripped code too
export const a = 1;
export const b = 2;
export const c = 3;
export const d = 4;
