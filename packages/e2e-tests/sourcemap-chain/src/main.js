import App from './App.svelte';
import Injected from './Injected.svelte';
import { mount } from 'svelte';
mount(App, { target: document.body });
mount(Injected, { target: document.body });
