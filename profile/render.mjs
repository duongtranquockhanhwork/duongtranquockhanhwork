// Draws every profile card as a light and a dark SVG in cards/, then writes README.md.
// Everything is made of squares. Animation is CSS only: GitHub never runs scripts in a README.
//   node profile/render.mjs            write cards/ and README.md
//   node profile/render.mjs --static   same, with animations off (for checking layouts as PNG)
// Cards for every theme are drawn on each run; "theme" in config.json picks which one README.md shows.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import { layout } from './lib/pixelfont.mjs';
import { fontCss } from './lib/font.mjs';
import { villageCards, villageReadme } from './themes/village.mjs';

const here = new URL('.', import.meta.url);
const root = new URL('../', here);
const STATIC = process.argv.includes('--static');
const config = JSON.parse(await readFile(new URL('config.json', here), 'utf8'));
const data = JSON.parse(await readFile(new URL('data.json', here), 'utf8'));
const THEME_NAMES = ['pixel', 'village'];
const ACTIVE = process.env.PROFILE_THEME || config.theme || 'pixel';
if (!THEME_NAMES.includes(ACTIVE)) throw new Error(`unknown theme "${ACTIVE}", pick one of: ${THEME_NAMES.join(', ')}`);

const THEMES = {
  light: {
    bg: '#ffffff', border: '#d1d9e0', ink: '#1f2328', muted: '#59636e', faint: '#eff2f5',
    levels: ['#eff2f5', '#aceebb', '#4ac26b', '#2da44e', '#116329'], accent: '#1a7f37', mark: '#bf8700',
  },
  dark: {
    bg: '#0d1117', border: '#3d444d', ink: '#f0f6fc', muted: '#9198a1', faint: '#151b23',
    levels: ['#151b23', '#033a16', '#196c2e', '#2ea043', '#56d364'], accent: '#3fb950', mark: '#d29922',
  },
};

// ---------- helpers ----------
let usedText = '';
const esc = (s) => {
  s = String(s);
  usedText += s;
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
};
const r1 = (n) => Math.round(n * 10) / 10;
const sq = (x, y, s, fill, extra = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(s)}" height="${r1(s)}" rx="${r1(s * 0.18)}" fill="${fill}"${extra}/>`;
const text = (x, y, s, { size = 14, fill, weight = 400, anchor = 'start', cls = '', style = '' } = {}) =>
  `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}" fill="${fill}"${weight !== 400 ? ` font-weight="${weight}"` : ''}${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}>${esc(s)}</text>`;
const delay = (s) => `animation-delay:${r1(s * 1000) / 1000}s`;
const fmt = (n) => (n == null ? '…' : n >= 10000 ? `${r1(n / 1000)}k` : String(n));
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// Brand colours that vanish on the background are drawn in the text colour instead.
const brand = (hex, t) => {
  const c = `#${hex}`;
  const l = luminance(c);
  return t === THEMES.dark ? (l < 0.3 ? t.ink : c) : l > 0.85 ? t.ink : c;
};
const wrap = (s, max, lines) => {
  const out = [''];
  for (const word of s.split(/\s+/)) {
    const cur = out[out.length - 1];
    if ((cur + ' ' + word).trim().length <= max) out[out.length - 1] = (cur + ' ' + word).trim();
    else out.push(word);
  }
  if (out.length > lines) {
    out.length = lines;
    out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, '') + ' …';
  }
  return out;
};

const BASE_CSS = `
text{font-family:'JBM',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.pop{animation:pop .45s cubic-bezier(.2,.9,.3,1.3) both;transform-box:fill-box;transform-origin:center}
.fade{animation:fade .6s ease-out both}
.rise{animation:rise .5s ease-out both;transform-box:fill-box;transform-origin:bottom}
.blink{animation:blink 1.1s steps(1) infinite}
@keyframes pop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

function frame(t, w, h, body, { css = '', label }) {
  return { w, h, label, body, css, t };
}

// Small "window" heading used on most cards: three squares and a title.
const titleBar = (t, title, w) =>
  sq(20, 18, 10, t.levels[2]) + sq(34, 18, 10, t.levels[3]) + sq(48, 18, 10, t.levels[4]) +
  text(70, 27, title, { size: 13, fill: t.muted }) +
  `<rect x="0" y="42" width="${w}" height="1" fill="${t.border}"/>`;

// ---------- photo ----------
const GRID = 40;
async function photoCells() {
  const { left, top, size } = config.photo.crop;
  const raw = await sharp(fileURLToPath(new URL(config.photo.file, here)))
    .extract({ left, top, width: size, height: size })
    .grayscale()
    .normalise()
    .resize(GRID, GRID, { kernel: 'lanczos3' })
    .raw()
    .toBuffer();
  return [...raw].map((v) => v / 255); // 0 = black, 1 = white
}
const PHOTO = await photoCells();

// ---------- cards ----------
function header(t) {
  const W = 1000, H = 300, cell = 6, px = 30, py = 30;
  const dark = t === THEMES.dark;
  const groups = {};
  PHOTO.forEach((v, i) => {
    const x = i % GRID, y = Math.floor(i / GRID);
    // Light: dark pixels get ink. Dark: bright pixels get ink. Six steps of opacity.
    const amount = dark ? v : 1 - v;
    const step = Math.round(amount * 5);
    const fill = step === 0 ? t.faint : t.ink;
    const op = step === 0 ? 1 : [0, 0.14, 0.32, 0.52, 0.74, 0.95][step];
    (groups[x + y] ||= []).push(
      `<rect x="${px + x * cell}" y="${py + y * cell}" width="${cell - 1}" height="${cell - 1}" fill="${fill}"${op < 1 ? ` fill-opacity="${op}"` : ''}/>`,
    );
  });
  let photo = '';
  for (const [d, rects] of Object.entries(groups)) photo += `<g class="fade" style="${delay(+d * 0.018)}">${rects.join('')}</g>`;

  // Name in contribution-graph squares.
  let name = '';
  const nx = 310, size = 9;
  config.nameLines.forEach((line, li) => {
    const { cells } = layout(line);
    const y0 = 34 + li * 80;
    for (const [cx, cy] of cells) {
      const lvl = 2 + ((cx * 7 + cy * 13 + li * 5) % 3);
      name += sq(nx + cx * size, y0 + cy * size, size - 1.5, t.levels[lvl], ` class="pop" style="${delay(0.3 + cx * 0.025 + li * 0.35)}"`);
    }
  });

  const tag = `$ ${config.tagline}`;
  const tagW = tag.length * 9.02;
  const info =
    text(nx, 224, config.role, { size: 15, fill: t.ink, cls: 'fade', style: delay(1.2) }) +
    text(nx, 248, `◆ ${config.location}`, { size: 14, fill: t.muted, cls: 'fade', style: delay(1.4) }) +
    `<g class="fade" style="${delay(1.6)}">` +
    text(nx, 278, tag, { size: 15, fill: t.accent }) +
    (STATIC ? '' : `<clipPath id="tc"><rect x="${nx + 18}" y="258" width="${r1(tagW + 16)}" height="30"/></clipPath><g clip-path="url(#tc)"><rect x="${nx + 18}" y="262" width="${r1(tagW)}" height="22" fill="${t.bg}" class="type"/></g>`) +
    `<rect x="${nx + tagW + 4}" y="264" width="9" height="17" fill="${t.accent}" class="blink cur"/>` +
    `</g>`;
  const n = tag.length - 2;
  const css = `.type{animation:type ${r1(n * 0.055)}s steps(${n}) 1.8s both}
@keyframes type{from{transform:translateX(0)}to{transform:translateX(${r1(tagW)}px)}}
.cur{animation:curmove ${r1(n * 0.055)}s steps(${n}) 1.8s both,blink 1.1s steps(1) ${r1(1.8 + n * 0.055)}s infinite;transform:translateX(0)}
@keyframes curmove{from{transform:translateX(-${r1(tagW - 18)}px)}to{transform:translateX(0)}}`;
  return frame(t, W, H, photo + name + info, { css, label: `${config.fullName}. ${config.role}. ${config.location}.` });
}

function about(t) {
  const rows = config.about;
  const W = 1000, top = 70, rh = 34, H = top + rows.length * rh + 14;
  const x0 = 40, x1 = 64;
  const col = (r) => (r.branch ? x1 : x0);
  const cy = (i) => top + i * rh;
  // Lines: main line straight down; a side branch from the row before the first branch row
  // to the merge row.
  const first = rows.findIndex((r) => r.branch);
  const last = rows.map((r) => !!r.branch).lastIndexOf(true);
  let lines = `<path d="M${x0} ${cy(0)}V${cy(rows.length - 1)}" stroke="${t.levels[3]}" stroke-width="3" fill="none" pathLength="1" class="draw"/>`;
  if (first > 0) {
    lines += `<path d="M${x0} ${cy(first - 1)}L${x1} ${cy(first)}V${cy(last)}L${x0} ${cy(last + 1)}" stroke="${t.levels[2]}" stroke-width="3" fill="none" pathLength="1" class="draw" style="${delay(0.4)}"/>`;
  }
  let body = titleBar(t, '~/khanh — git log --graph --oneline', W) + lines;
  rows.forEach((r, i) => {
    const d = 0.25 + i * 0.22;
    const x = col(r);
    body += sq(x - 7, cy(i) - 7, 14, r.merge ? t.mark : t.accent, ` class="pop" style="${delay(d)}"`);
    let tx = x1 + 30;
    body += `<g class="rise" style="${delay(d + 0.05)}">`;
    body += text(tx, cy(i) + 5, r.hash, { size: 14, fill: t.mark });
    tx += 8 * 8.4 + 4;
    if (r.ref) {
      body += text(tx, cy(i) + 5, `(${r.ref})`, { size: 14, fill: t.accent, weight: 700 });
      tx += (r.ref.length + 2) * 8.4 + 10;
    }
    body += text(tx, cy(i) + 5, r.msg, { size: 14, fill: t.ink });
    body += `</g>`;
  });
  const css = `.draw{stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.4s ease-out .2s forwards}
@keyframes draw{to{stroke-dashoffset:0}}`;
  return frame(t, W, H, body, { css: STATIC ? '.draw{stroke-dasharray:none}' : css, label: 'About: ' + rows.map((r) => r.msg).join('; ') });
}

function iconPath(id) {
  if (id === 'linkedin') {
    // simple-icons no longer ships this logo; a plain "in" mark drawn from squares instead.
    return { path: 'M3 3h18v18H3zM6.5 10v8h2.5v-8zM6.5 6v2.5H9V6zM11 10v8h2.5v-4.5c0-1.2 2.5-1.5 2.5 0V18h2.5v-5c0-3.5-4-3.5-5-1.8V10z', hex: '0A66C2' };
  }
  return icons[id];
}

function stack(t) {
  const items = config.stack;
  const cols = 8, cw = 119, rh = 58, W = 1000;
  const rows = Math.ceil(items.length / cols);
  const H = 62 + rows * rh + 6;
  let body = titleBar(t, '~/khanh — ls ./stack', W);
  items.forEach(([label, id], i) => {
    const ic = iconPath(id);
    const x = 24 + (i % cols) * cw, y = 60 + Math.floor(i / cols) * rh;
    const c = brand(ic.hex, t);
    body += `<g class="pop" style="${delay(0.15 + i * 0.05)}">` +
      `<rect x="${x}" y="${y}" width="40" height="40" rx="7" fill="${t.faint}" stroke="${t.border}"/>` +
      `<g transform="translate(${x + 8} ${y + 8})"><path d="${ic.path}" fill="${c}"/></g>` +
      `</g>` +
      text(x + 47, y + 25, label, { size: 11.5, fill: t.ink, cls: 'fade', style: delay(0.3 + i * 0.05) });
  });
  return frame(t, W, H, body, { label: 'Stack: ' + items.map((s) => s[0]).join(', ') });
}

function stats(t) {
  const W = 490, H = 300;
  const s = data.stats;
  const metrics = [
    ['commits', s.commits, '1y'], ['PRs', s.prs], ['issues', s.issues], ['stars', s.stars], ['repos', s.repos],
  ];
  const max = 10, bs = 15, base = 250;
  let body = titleBar(t, 'stats  ·  log scale', W);
  metrics.forEach(([label, v, note], i) => {
    const x = 42 + i * 88;
    const blocks = v == null ? 0 : v === 0 ? 0 : Math.min(max, Math.max(1, Math.round((Math.log10(v + 1) / 3) * max)));
    for (let b = 0; b < max; b++) {
      const filled = b < blocks;
      const lvl = filled ? 1 + Math.min(3, Math.floor((b / max) * 4)) : 0;
      for (let c = 0; c < 2; c++) {
        body += sq(x + c * bs, base - (b + 1) * bs, bs - 2, t.levels[lvl], filled ? ` class="pop" style="${delay(0.2 + i * 0.1 + b * 0.06)}"` : '');
      }
    }
    const vy = base - Math.max(blocks, 0) * bs - 10;
    body += text(x + bs, vy, fmt(v), { size: 16, fill: t.ink, weight: 700, anchor: 'middle', cls: 'fade', style: delay(0.4 + i * 0.1 + blocks * 0.06) });
    body += text(x + bs, base + 20, label, { size: 12.5, fill: t.muted, anchor: 'middle' });
    if (note) body += text(x + bs, base + 36, note, { size: 10.5, fill: t.muted, anchor: 'middle' });
  });
  if (Object.values(s).some((v) => v == null)) body += text(W - 16, 28, '… = first sync pending', { size: 10.5, fill: t.mark, anchor: 'end' });
  return frame(t, W, H, body, { label: 'Stats: ' + metrics.map(([l, v]) => `${l} ${fmt(v)}`).join(', ') });
}

function languages(t) {
  const W = 490, H = 300;
  const items = data.languages.items;
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  let shown = items.slice(0, 5);
  const rest = items.slice(5).reduce((a, b) => a + b.value, 0);
  if (rest > 0) shown = [...shown, { name: 'Other', value: rest, color: t.muted }];
  // Largest remainder so the squares add up to exactly 100.
  const raw = shown.map((l) => (l.value / total) * 100);
  const cells = raw.map(Math.floor);
  let left = 100 - cells.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) cells[i]++; });
  const order = cells.flatMap((n, i) => Array(n).fill(i));
  let body = titleBar(t, `languages  ·  1 square = 1%`, W);
  const cs = 19, gx = 24, gy = 62;
  order.forEach((li, k) => {
    // Fill column by column so each language reads as a block.
    const x = Math.floor(k / 10), y = k % 10;
    body += sq(gx + x * cs, gy + y * cs, cs - 3, shown[li].color || t.muted, ` class="pop" style="${delay(0.1 + k * 0.012)}"`);
  });
  shown.forEach((l, i) => {
    const y = 76 + i * 30;
    body += `<g class="rise" style="${delay(0.6 + i * 0.1)}">` +
      sq(232, y - 11, 13, l.color || t.muted) +
      text(254, y, l.name, { size: 14, fill: t.ink }) +
      text(W - 22, y, `${cells[i]}%`, { size: 14, fill: t.muted, anchor: 'end' }) + `</g>`;
  });
  const note = data.languages.unit === 'bytes' ? 'by code size, public repos' : 'by repo count · first sync pending';
  body += text(232, 272, note, { size: 10.5, fill: data.languages.unit === 'bytes' ? t.muted : t.mark });
  return frame(t, W, H, body, { label: 'Languages: ' + shown.map((l, i) => `${l.name} ${cells[i]}%`).join(', ') });
}

function streaks(days) {
  let best = { len: 0, start: null, end: null }, cur = { len: 0, start: null };
  for (const d of days) {
    if (d.count > 0) {
      cur = cur.len ? { len: cur.len + 1, start: cur.start } : { len: 1, start: d.date };
      if (cur.len > best.len) best = { len: cur.len, start: cur.start, end: d.date };
    } else cur = { len: 0, start: null };
  }
  // Current streak: today may still be empty without breaking it.
  let current = 0;
  const rev = [...days].reverse();
  let i = rev[0]?.count === 0 ? 1 : 0;
  for (; i < rev.length && rev[i].count > 0; i++) current++;
  return { best, current };
}

function streak(t) {
  const W = 1000, H = 250;
  const days = data.calendar.days;
  const { best, current } = streaks(days);
  const inBest = (d) => best.len && d >= best.start && d <= best.end;
  const cs = 14, gx = 34, gy = 82;
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  let body = titleBar(t, `contributions  ·  last 12 months`, W);
  let lastMonth = -1;
  let hl = '';
  days.forEach((d, k) => {
    const idx = k + firstDow;
    const wk = Math.floor(idx / 7), dow = idx % 7;
    const x = gx + wk * cs, y = gy + dow * cs;
    const m = new Date(d.date + 'T00:00:00Z').getUTCMonth();
    if (m !== lastMonth && dow <= 1) {
      body += text(x, gy - 10, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m], { size: 11, fill: t.muted });
      lastMonth = m;
    }
    body += sq(x, y, cs - 3, t.levels[d.level], ` class="fade" style="${delay(wk * 0.025)}"`);
    if (inBest(d.date)) hl += `<rect x="${x - 1.5}" y="${y - 1.5}" width="${cs}" height="${cs}" rx="3" fill="none" stroke="${t.mark}" stroke-width="2"/>`;
  });
  if (hl) body += `<g class="glow">${hl}</g>`;
  const px = gx + 54 * cs + 10;
  const fmtDate = (s) => { const [, m, d] = s.split('-'); return `${+d}/${+m}`; };
  const stat = (y, big, small, color, dl) =>
    `<g class="rise" style="${delay(dl)}">` + text(px, y, big, { size: 22, fill: color, weight: 700 }) + text(px, y + 18, small, { size: 11.5, fill: t.muted }) + `</g>`;
  body += stat(96, String(data.calendar.total), 'contributions', t.ink, 1.2);
  body += stat(150, `${best.len} day${best.len === 1 ? '' : 's'}`, best.len ? `longest · ${fmtDate(best.start)}–${fmtDate(best.end)}` : 'longest streak', t.mark, 1.35);
  body += stat(204, `${current} day${current === 1 ? '' : 's'}`, 'current streak', t.accent, 1.5);
  // Legend
  body += text(gx, 216, 'less', { size: 11, fill: t.muted });
  t.levels.forEach((c, i) => (body += sq(gx + 36 + i * 15, 205, 12, c)));
  body += text(gx + 36 + 5 * 15 + 4, 216, 'more', { size: 11, fill: t.muted });
  body += `<rect x="${gx + 150}" y="205" width="12" height="12" rx="2" fill="none" stroke="${t.mark}" stroke-width="2"/>` + text(gx + 170, 216, 'longest streak', { size: 11, fill: t.muted });
  const css = `.glow{animation:glow 2.4s ease-in-out 1.4s infinite both}@keyframes glow{0%,100%{opacity:1}50%{opacity:.35}}`;
  return frame(t, W, H, body, { css, label: `${data.calendar.total} contributions in the last year. Longest streak ${best.len} days, current streak ${current} days.` });
}

function projectsHead(t) {
  const W = 1000, H = 64;
  const n = config.projects.length;
  let body = sq(22, 20, 12, t.levels[2]) + sq(38, 20, 12, t.levels[3]) + sq(22, 36, 12, t.levels[4]) + sq(38, 36, 12, t.levels[1]);
  body += text(66, 40, '$ ls ~/projects --pinned', { size: 16, fill: t.ink, weight: 700 });
  body += text(W - 24, 40, `${n} repos`, { size: 13, fill: t.muted, anchor: 'end' });
  return frame(t, W, H, body, { label: 'Projects' });
}

function projectCard(t, i) {
  const W = 490, H = 170;
  const p = data.projects[i] || {};
  const c = config.projects[i];
  const name = c.title || c.repo.split('/')[1];
  let body = sq(20, 20, 14, t.levels[4], ` class="pop" style="${delay(0.1)}"`) + sq(36, 20, 14, t.levels[2], ` class="pop" style="${delay(0.15)}"`);
  body += text(60, 33, name, { size: 16, fill: t.accent, weight: 700 });
  body += text(60, 52, c.repo, { size: 11.5, fill: t.muted });
  wrap(p.description || '', 54, 3).forEach((line, k) => {
    body += text(22, 84 + k * 20, line, { size: 13, fill: t.ink, cls: 'rise', style: delay(0.2 + k * 0.08) });
  });
  let fx = 22;
  const fy = 150;
  if (p.language) {
    body += sq(fx, fy - 10, 11, p.languageColor || t.muted);
    body += text(fx + 18, fy, p.language, { size: 12, fill: t.muted });
    fx += 18 + p.language.length * 7.3 + 18;
  }
  if (p.stars != null) {
    body += text(fx, fy, `★ ${p.stars}`, { size: 12, fill: t.muted });
    fx += 50;
  }
  if (c.note) body += text(W - 20, fy, c.note, { size: 12, fill: t.mark, anchor: 'end' });
  return frame(t, W, H, body, { label: `${name}: ${p.description || ''}` });
}

function linkButton(t, l) {
  const W = 230, H = 56;
  const ic = iconPath(l.icon);
  const c = brand(ic.hex, t);
  const body = `<g transform="translate(20 16) scale(1)"><path d="${ic.path}" fill="${c}"/></g>` +
    text(56, 34, l.label, { size: 15, fill: t.ink, weight: 700 }) +
    sq(W - 34, 22, 6, t.levels[2]) + sq(W - 26, 22, 6, t.levels[3]) + sq(W - 18, 22, 6, t.levels[4]);
  return frame(t, W, H, body, { label: l.label });
}

function footer(t) {
  const W = 1000, H = 150;
  const n = 40, bs = 16;
  let body = text(24, 36, '$ git push origin main', { size: 15, fill: t.ink, weight: 700 });
  for (let i = 0; i < n; i++) {
    body += sq(24 + i * bs, 56, bs - 3, t.faint);
    body += sq(24 + i * bs, 56, bs - 3, t.levels[2 + (i % 3)], ` class="pop" style="${delay(0.4 + i * 0.045)}"`);
  }
  body += text(24 + n * bs + 10, 68, '100%', { size: 13, fill: t.muted, cls: 'fade', style: delay(0.4 + n * 0.045) });
  body += text(24, 108, 'Everything up-to-date.', { size: 15, fill: t.accent, cls: 'fade', style: delay(0.6 + n * 0.045) });
  const when = data.updatedAt.slice(0, 10);
  body += text(24, 132, `cards rebuilt ${when}${data.sample ? ' · first sync pending' : ''} · thanks for stopping by`, { size: 11.5, fill: t.muted, cls: 'fade', style: delay(0.8 + n * 0.045) });
  return frame(t, W, H, body, { label: 'Everything up-to-date.' });
}

// ---------- build ----------
const links = config.links.filter((l) => l.url);
const cards = [];
const addCard = (file, make) => {
  usedText = '';
  const f = make();
  cards.push({ file, chars: usedText + f.label, ...f });
};
for (const [themeName, t] of Object.entries(THEMES)) {
  const add = (file, make) => addCard(`${file}-${themeName}.svg`, make);
  add('header', () => header(t));
  add('about', () => about(t));
  add('stack', () => stack(t));
  add('stats', () => stats(t));
  add('languages', () => languages(t));
  add('streak', () => streak(t));
  add('projects', () => projectsHead(t));
  config.projects.forEach((_, i) => add(`project-${i + 1}`, () => projectCard(t, i)));
  links.forEach((l) => add(`link-${l.label.toLowerCase()}`, () => linkButton(t, l)));
  add('footer', () => footer(t));
}
const kit = { sq, text, delay, r1, fmt, wrap, frame, luminance, iconPath, streaks, PHOTO, GRID, config, data };
for (const [file, make] of villageCards(kit)) addCard(`village/${file}.svg`, make);

const fonts = new Map();
await mkdir(new URL('cards/village/', root), { recursive: true });
for (const c of cards) {
  const t = c.t;
  const key = [...new Set(c.chars)].sort().join('');
  if (!fonts.has(key)) fonts.set(key, await fontCss(key));
  const font = fonts.get(key);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}" viewBox="0 0 ${c.w} ${c.h}" role="img" aria-label="${c.label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">` +
    `<style>${font}${BASE_CSS}${c.css}${STATIC ? '*{animation:none!important}' : ''}</style>` +
    `<rect x=".5" y=".5" width="${c.w - 1}" height="${c.h - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>` +
    c.body + `</svg>\n`;
  await writeFile(new URL(`cards/${c.file}`, root), svg);
}

// ---------- README ----------
const pic = (name, width, alt, href) => {
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="cards/${name}-dark.svg"><img src="cards/${name}-light.svg" width="${width}" alt="${alt.replace(/"/g, '&quot;')}"></picture>`;
  return href ? `<a href="${href}">${img}</a>` : img;
};
const proj = config.projects.map((p, i) => pic(`project-${i + 1}`, '49%', p.title || p.repo, data.projects[i]?.url || `https://github.com/${p.repo}`));
const pixelReadme = `<!-- Theme: pixel. Generated by profile/render.mjs. Switch with "theme" in profile/config.json -->
<p align="center">${pic('header', '100%', `${config.fullName} — ${config.role}`)}</p>
<p align="center">${pic('about', '100%', 'About me')}</p>
<p align="center">${pic('stack', '100%', 'Tech stack')}</p>
<p align="center">${pic('stats', '49%', 'GitHub stats')} ${pic('languages', '49%', 'Top languages')}</p>
<p align="center">${pic('streak', '100%', 'Contribution streak')}</p>
<p align="center">${pic('projects', '100%', 'Projects')}</p>
<p align="center">${proj[0]} ${proj[1]}</p>
<p align="center">${proj[2] || ''} ${proj[3] || ''}</p>
<p align="center">${links.map((l) => pic(`link-${l.label.toLowerCase()}`, '23%', l.label, l.url)).join(' ')}</p>
<p align="center">${pic('footer', '100%', 'git push origin main — Everything up-to-date.')}</p>
`;
const readmes = { pixel: pixelReadme, village: villageReadme({ config, data }) };
await writeFile(new URL('README.md', root), readmes[ACTIVE]);

// Local preview, nothing is pushed: pixel light, pixel dark and village side by side.
const pixelPreview = (mode) => pixelReadme.replace(/<source[^>]*>/g, '').replace(/-light\.svg/g, `-${mode}.svg`);
await writeFile(new URL('preview.html', root), `<!doctype html><meta charset="utf-8"><title>profile preview</title>
<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr 1fr}section{padding:24px}section.dark{background:#0d1117}p{margin:0 0 8px}h2{font:600 14px system-ui;color:#888}</style>
<section><h2>pixel · light</h2>${pixelPreview('light')}</section><section class="dark"><h2>pixel · dark</h2>${pixelPreview('dark')}</section><section class="dark"><h2>village</h2>${readmes.village}</section>`);

console.log(`render: ${cards.length} cards, README.md (theme: ${ACTIVE}), preview.html${STATIC ? ' (static)' : ''}`);
