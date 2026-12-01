<script lang="ts">
	interface Removed {
		by: string;
		the: string;
		preprocessor: string;
	}
	const message: string = 'hello';

	console.error(message);
</script>

<p class="foo">{message}</p>

<style>
	.foo {
		color: red;
	}
</style>
