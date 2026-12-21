<script>
	import { Counter } from 'e2e-test-dep-svelte-module';
	import { name } from './name.svelte.js';
</script>

<p id="component">__COMPILER__</p>
<p id="module">{name}</p>
<p id="preprocess">__PREPROCESS__</p>
<Counter />
