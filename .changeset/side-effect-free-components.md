---
'@sveltejs/vite-plugin-svelte': minor
---

feat: treat components without global styles or side-effect imports as side-effect free, so importing one component from a barrel file no longer loads the code and styles of the others
