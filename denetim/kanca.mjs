// Node'da 'three' adını scratchpad'deki kuruluma bağlar.
import { register } from 'node:module';
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.window = globalThis; globalThis.addEventListener ??= () => {};
const three = new URL('./node_modules/three/build/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`), import.meta.url);
