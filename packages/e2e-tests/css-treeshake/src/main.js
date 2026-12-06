import App from './App.svelte';
import { mount } from 'svelte';
// imported for its side effect of registering the custom element
import './CustomElement.svelte';
mount(App, { target: document.body });
