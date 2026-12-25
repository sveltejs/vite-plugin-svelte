import App from './App.svelte';
import Dependency from './Dependency.svelte';
import { mount } from 'svelte';
mount(App, { target: document.body });
mount(Dependency, { target: document.body });
