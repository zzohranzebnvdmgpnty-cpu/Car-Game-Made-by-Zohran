// Lets Node resolve the browser import map for headless tests.
import { registerHooks } from 'node:module';
const root = new URL('../vendor/', import.meta.url);
registerHooks({ resolve: (s, c, next) => (s === 'three' ? next(new URL('three.module.min.js', root).href, c) : s.startsWith('three/addons/') ? next(new URL('addons/' + s.slice(13), root).href, c) : next(s, c)) });
