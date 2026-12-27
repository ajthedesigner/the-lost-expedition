import { registerHooks } from 'node:module'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'); registerHooks({ resolve: (s, c, n) => s === 'three' ? { url: pathToFileURL(root + '/vendor/three.module.js').href, shortCircuit: true } : n(s, c) });
export const { buildLevel, pathX } = await import('../src/level.js'), { Player } = await import('../src/controller.js'), { Bot, FAST } = await import('../src/bot.js');
