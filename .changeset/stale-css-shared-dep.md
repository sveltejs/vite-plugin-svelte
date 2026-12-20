---
'@sveltejs/vite-plugin-svelte': patch
---

fix: wait for a pending component recompile before loading compiled css in dev so styles do not stay stale when a preprocessor dependency is also a dependency of the compiled css
