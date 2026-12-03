export interface TypedCounter {
	readonly count: number;
	readonly step: Step;
	increment(): void;
}

export enum Step {
	One = 1,
	Two = 2
}
