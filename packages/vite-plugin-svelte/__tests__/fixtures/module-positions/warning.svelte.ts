interface Options {
	start: number;
}

export function createCounter(options: Options) {
	return () => {
		/* inline */ class Counter {
			count = $state(options.start);
		}
		return new Counter();
	};
}
