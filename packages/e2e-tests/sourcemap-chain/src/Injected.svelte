<svelte:options css="injected" />

<script lang="ts">
	interface Removed {
		by: string;
		the: string;
		preprocessor: string;
	}
	const message: string = 'injected';
</script>

<p class="bar">{message}</p>

<style>
	.bar {
		color: green;
	}
</style>
