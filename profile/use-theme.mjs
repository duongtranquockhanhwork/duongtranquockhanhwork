// Picks which theme README.md shows: writes "theme" into profile/config.json.
//   node profile/use-theme.mjs            list themes, * marks the active one
//   node profile/use-theme.mjs village    switch (then run: npm run render, or let the workflow do it)
import { readFile, writeFile } from 'node:fs/promises';

const THEMES = { pixel: 'contribution-graph squares, light and dark', village: 'night village with lanterns and a mission board' };
const file = new URL('config.json', import.meta.url);
const src = await readFile(file, 'utf8');
const active = JSON.parse(src).theme || 'pixel';
const want = process.argv[2];

if (!want) {
  for (const [name, about] of Object.entries(THEMES)) console.log(`${name === active ? '*' : ' '} ${name.padEnd(8)} ${about}`);
  process.exit(0);
}
if (!THEMES[want]) {
  console.error(`unknown theme "${want}", pick one of: ${Object.keys(THEMES).join(', ')}`);
  process.exit(1);
}
const out = /"theme"\s*:/.test(src)
  ? src.replace(/"theme"\s*:\s*"[^"]*"/, `"theme": "${want}"`)
  : src.replace(/^\{\s*\n/, `{\n  "theme": "${want}",\n`);
await writeFile(file, out);
console.log(`theme: ${active} -> ${want}`);
