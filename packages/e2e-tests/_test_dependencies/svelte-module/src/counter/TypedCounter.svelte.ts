import { Step, TypedCounter } from './types.ts';

export function createTypedCounter(n: number = 0, step: Step = Step.Two): TypedCounter {
	let count: number = $state(n);
	return {
		get count() {
			return count;
		},
		step,
		increment() {
			count += step;
		}
	};
}
