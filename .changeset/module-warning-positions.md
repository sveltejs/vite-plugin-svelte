---
'@sveltejs/vite-plugin-svelte': patch
---

fix: report compiler warnings in `.svelte.ts` modules at their position in the source during dev and in builds with `build.sourcemap` enabled
