// Embeds JetBrains Mono, cut down to the characters the cards use, as base64 @font-face rules.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const dir = require.resolve('@fontsource/jetbrains-mono/package.json').replace(/package\.json$/, 'files/');

// The latin and vietnamese files split the glyphs between them; unicode-range picks the right one.
const SUBSETS = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  vietnamese: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
};

export async function fontCss(text, weights = [400, 700]) {
  const chars = [...new Set(text)].join('') + ' ';
  const rules = [];
  for (const weight of weights) {
    for (const [subset, range] of Object.entries(SUBSETS)) {
      const src = await readFile(`${dir}jetbrains-mono-${subset}-${weight}-normal.woff2`);
      const cut = await subsetFont(src, chars, { targetFormat: 'woff2' });
      if (cut.length < 200) continue;
      rules.push(
        `@font-face{font-family:'JBM';font-weight:${weight};unicode-range:${range};` +
          `src:url(data:font/woff2;base64,${cut.toString('base64')}) format('woff2')}`,
      );
    }
  }
  return rules.join('');
}
