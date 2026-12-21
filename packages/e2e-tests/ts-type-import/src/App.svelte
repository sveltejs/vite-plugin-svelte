<script lang="ts">
	import { foobar } from './foobar.js';
	import { createCounter } from './counter.svelte.js';
	const s: string = 'world';
	const counter = createCounter();
</script>

<div id="hello">Hello {s}</div>
<div id="foobar">{foobar()}</div>
<div id="count">{counter.count}</div>
