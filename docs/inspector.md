# Inspector

`@sveltejs/vite-plugin-svelte-inspector` is a Vite plugin that adds a Svelte inspector in the browser. It shows the file location where the element under cursor is defined and you can click to quickly open your code editor at this location, or right-click to show a context menu with additional options.

Note that `@sveltejs/vite-plugin-svelte` needs to be installed as a peer dependency as the inspector brings in Svelte components to be compiled.

> [!WARNING]
> The `inspector` option is deprecated and will be removed in the next major version. The inspector now lives in [`@sveltejs/vite-devtools-svelte`](https://www.npmjs.com/package/@sveltejs/vite-devtools-svelte).

## Setup

### enable in Svelte config

```js
// svelte.config.js
export default {
  vitePlugin: {
    inspector: true
  }
};
```

### enable with custom options in Svelte config

```js
// svelte.config.js
export default {
  vitePlugin: {
    inspector: {
      toggleKeyCombo: 'alt-x',
      showToggleButton: 'always',
      toggleButtonPos: 'bottom-right'
    }
  }
};
```

### enable in Vite config for SvelteKit

Pass `inspector` directly to `sveltekit` in SvelteKit 2.66.0 and later. SvelteKit 3 requires configuration in Vite.

```js
// vite.config.js
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit({ inspector: true })]
});
```

From SvelteKit 2.62.0 through 2.65.x, use `sveltekit({ vitePlugin: { inspector: true } })` in Vite. In SvelteKit 2.62.0 and later 2.x releases, passing options to `sveltekit` makes it ignore `svelte.config.js`. Call `sveltekit()` without arguments to use that file in SvelteKit 2.

### configure with environment variables

Svelte Inspector toggle keys and other options are personal preferences. As such it isn't always convenient to define them in a shared svelte config file.
To allow you to use your own setup, svelte inspector can be configured via environment variables, both from shell and dotenv files.

```shell
# just keycombo, unquoted string
SVELTE_INSPECTOR_TOGGLE=alt-x

# options object as json
SVELTE_INSPECTOR_OPTIONS='{"holdMode": false, "toggleButtonPos": "bottom-left"}'

# disable completely
SVELTE_INSPECTOR_OPTIONS=false

# force default options
SVELTE_INSPECTOR_OPTIONS=true
```

> Inspector options set on the environment take precedence over values set in svelte config and automatically enable svelte inspector during dev.

## Plugin options

### toggleKeyCombo

- **Type:** `string`
- **Default:** `'alt-x'`

  Define a key combo to toggle inspector.

  The value is recommended to be any number of modifiers (e.g. `control`, `shift`, `alt`, `meta`) followed by zero or one regular key, separated by `-`. Note that some keys have native behavior (e.g. `alt-s` opens history menu on firefox).

  Examples: `control-o`, `control-alt-s`, `meta-x`, `alt-i`.

### navKeys

- **Type:** `{ parent: string; child: string; next: string; prev: string }`
- **Default:** `{ parent: 'ArrowUp', child: 'ArrowDown', next: 'ArrowRight', prev: 'ArrowLeft' }`

  Define keys to select elements with via keyboard. This improves accessibility and helps selecting elements that do not have a hoverable surface area due to tight wrapping.
  - `parent`: select closest parent
  - `child`: select first child (or grandchild)
  - `next`: next sibling (or parent if no next sibling exists)
  - `prev`: previous sibling (or parent if no prev sibling exists)

### openKey

- **Type:** `string`
- **Default:** `'Enter'`

  Define key to open the editor for the currently selected dom node.

### openMenuKey

- **Type:** `string`
- **Default:** `' '`

  Define key to open the context menu for the currently selected dom node.

### escapeKeys

- **Type:** `string[]`
- **Default:** `['Backspace', 'Escape']`

  Define keys to close the inspector.

### holdMode

- **Type:** `boolean`
- **Default:** `true`

  Inspector will only open when the `toggleKeyCombo` is held down, and close when released.

### showToggleButton

- **Type:** `'always' | 'active' | 'never'`
- **Default:** `'active'`

  When to show the toggle button. The toggle button allows you to click on-screen to enable/disable the inspector, rather than using the `toggleKeyCombo`.
  - `'always'`: always show the toggle button
  - `'active'`: show the toggle button when the inspector is active
  - `'never'`: never show the toggle button

### toggleButtonPos

- **Type:** `'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'`
- **Default:** `'top-right'`

  Where to display the toggle button.

### customStyles

- **Type:** `boolean`
- **Default:** `true`

  Inject custom styles when inspector is active. This is useful if you want to customize the inspector styles to match your app.

  When the inspector is active, the `svelte-inspector-enabled` class is added to the `body` element, and the `svelte-inspector-active-target` class is added to the current active target (e.g. via hover or keyboard).

## Editors

If your editor is not [supported out of the box](https://github.com/yyx990803/launch-editor#supported-editors), you can follow [the instructions here](https://github.com/yyx990803/launch-editor#custom-editor-support) to add it.
