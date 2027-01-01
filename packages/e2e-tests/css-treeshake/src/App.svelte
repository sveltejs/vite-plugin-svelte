<script>
	import { A } from './barrel.js';
	import { Menu } from './Menu.svelte';

	let Lazy = $state();
</script>

<div id="test">test</div>
<h1 id="app">App</h1>
<A />
<Menu><Menu.Item /></Menu>
<button id="load-lazy" onclick={async () => (Lazy = (await import('./Lazy.svelte')).default)}>
	load lazy
</button>
{#if Lazy}
	<Lazy />
{/if}

<style>
	#app {
		color: blue;
	}
</style>
