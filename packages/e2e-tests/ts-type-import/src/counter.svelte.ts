export interface Counter {
	readonly count: number;
	increment(): void;
}

export function createCounter(): Counter {
	return new (class {
		count = $state(0);
		increment() {
			this.count += 1;
		}
	})();
}
