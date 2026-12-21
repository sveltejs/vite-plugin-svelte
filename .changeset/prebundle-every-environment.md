---
'@sveltejs/vite-plugin-svelte': patch
---

fix: when the Svelte options change, prebundle again in every environment that starts with the dev server, not only the client
