<script module>
	import Menu from './MenuRoot.svelte';
	import MenuItem from './MenuItem.svelte';

	Menu.Item = MenuItem;

	// eslint-disable-next-line no-import-assign
	export { Menu };
</script>
