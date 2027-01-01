export { default as Dummy } from './Dummy.svelte';
export { default as source } from './Dummy.svelte' with { type: 'text' };
export { default as bytes } from './Dummy.svelte' with { type: 'bytes' };
export { default as raw } from './Dummy.svelte?raw';
export { default as moduleSource } from './counter.svelte.js' with { type: 'text' };
