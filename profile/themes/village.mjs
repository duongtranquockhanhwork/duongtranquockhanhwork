// "Night village" theme: a lantern-lit village at night, a profile scroll, a mission board,
// and the contribution calendar drawn as houses (one house per week, one window per day).
// Same data as the pixel theme; one look for both light and dark mode.
import { layout } from '../lib/pixelfont.mjs';

export const VILLAGE = {
  bg: '#0b0e24', border: '#2c3166', ink: '#f3e6c4', muted: '#9aa0d6', faint: '#151936',
  paper: '#efe0bd', paperInk: '#2b1d12', paperMuted: '#7a5c3e', stamp: '#b8322a',
  wood: '#2a1d14', woodEdge: '#5a4130', brass: '#c9a24a',
  roofBack: '#1a1e45', roofFront: '#0c0f26', wall: '#151936', ground: '#080a19',
  windows: ['#1d2146', '#6b4420', '#b8681f', '#ef9a32', '#ffd56e'],
  lantern: ['#2b2648', '#a8641f', '#e0842c', '#ff9f3d', '#ffd26a'],
};
const V = VILLAGE;

// Small deterministic random generator, so every rebuild draws the same village.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RANKS = [
  [0, 'Apprentice'], [50, 'Initiate'], [200, 'Adept'], [500, 'Ranger'],
  [1000, 'Elite'], [2500, 'Master'], [5000, 'Legend'],
];

const CSS = `
.tw{animation:tw 3.2s ease-in-out infinite both}
.fl{animation:fl 2.4s ease-in-out infinite both}
.sway{transform-box:fill-box;transform-origin:50% 0;animation:sway 4.5s ease-in-out infinite both}
@keyframes tw{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes fl{0%,100%{opacity:1}45%{opacity:.72}60%{opacity:.95}}
@keyframes sway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}`;

export function villageCards(k) {
  const { sq, text, delay, r1, fmt, wrap, frame, luminance, iconPath, streaks, PHOTO, GRID, config, data } = k;

  // Everything is clipped to the card's rounded corners.
  const card = (w, h, body, opts) =>
    frame(V, w, h, `<clipPath id="r"><rect width="${w}" height="${h}" rx="10"/></clipPath><g clip-path="url(#r)">${body}</g>`, {
      ...opts,
      css: CSS + (opts.css || ''),
    });

  const sky = (w, h, id = 'sky') =>
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070a1c"/><stop offset=".6" stop-color="#161a42"/><stop offset="1" stop-color="#3b2b5e"/></linearGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#${id})"/>`;

  const stars = (seed, n, w, h) => {
    const rand = rng(seed);
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = rand() * w, y = rand() * h, size = 1.2 + rand() * 1.8;
      const tw = rand() < 0.4;
      s += `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(size)}" height="${r1(size)}" fill="#fff" fill-opacity="${r1(0.4 + rand() * 0.5)}"${tw ? ` class="tw" style="${delay(rand() * 3)}"` : ''}/>`;
    }
    return s;
  };

  const moon = (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r * 2.4}" fill="#f5e6b8" fill-opacity=".05"/>` +
    `<circle cx="${x}" cy="${y}" r="${r * 1.6}" fill="#f5e6b8" fill-opacity=".09"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#f5e6b8"/>` +
    `<circle cx="${r1(x - r * 0.3)}" cy="${r1(y - r * 0.2)}" r="${r1(r * 0.16)}" fill="#e3cf96"/>` +
    `<circle cx="${r1(x + r * 0.28)}" cy="${r1(y + r * 0.3)}" r="${r1(r * 0.11)}" fill="#e3cf96"/>`;

  // A house with an upturned roof. Windows are optional (front row only).
  const roof = (x, w, top, lift, fill) =>
    `<path d="M${r1(x - 12)} ${r1(top)} Q${r1(x + 4)} ${r1(top - 3)} ${r1(x + 10)} ${r1(top - lift)} H${r1(x + w - 10)} Q${r1(x + w - 4)} ${r1(top - 3)} ${r1(x + w + 12)} ${r1(top)} Z" fill="${fill}"/>`;
  const skyline = (seed, w, ground, minH, maxH, fill, windows) => {
    const rand = rng(seed);
    let s = '';
    for (let x = -20; x < w + 20; ) {
      const hw = 50 + rand() * 70, h = minH + rand() * (maxH - minH), top = ground - h;
      s += `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(hw)}" height="${r1(h)}" fill="${fill}"/>` + roof(x, hw, top, 10 + rand() * 8, fill);
      if (windows) {
        for (let wy = top + 8; wy < ground - 12; wy += 14) {
          for (let wx = x + 10; wx < x + hw - 14; wx += 16) {
            if (rand() < 0.3) {
              const c = V.windows[2 + Math.floor(rand() * 3)];
              s += `<rect x="${r1(wx)}" y="${r1(wy)}" width="8" height="8" fill="${c}"${rand() < 0.35 ? ` class="fl" style="${delay(rand() * 2.4)}"` : ''}/>`;
            }
          }
        }
      }
      x += hw + 6 + rand() * 18;
    }
    return s;
  };

  const lantern = (x, y, s, color, lit, cls = '', style = '') => {
    let g = '';
    if (lit) g += `<circle cx="${r1(x)}" cy="${r1(y + s * 0.7)}" r="${r1(s * 1.25)}" fill="${color}" fill-opacity=".18" class="fl" style="${style}"/>`;
    g += `<rect x="${r1(x - s * 0.3)}" y="${r1(y)}" width="${r1(s * 0.6)}" height="${r1(s * 0.16)}" fill="#2a1a10"/>`;
    g += `<rect x="${r1(x - s / 2)}" y="${r1(y + s * 0.14)}" width="${r1(s)}" height="${r1(s * 1.12)}" rx="${r1(s * 0.38)}" fill="${color}"/>`;
    g += `<rect x="${r1(x - s * 0.18)}" y="${r1(y + s * 0.2)}" width="1" height="${r1(s)}" fill="#000" fill-opacity=".18"/>`;
    g += `<rect x="${r1(x + s * 0.18)}" y="${r1(y + s * 0.2)}" width="1" height="${r1(s)}" fill="#000" fill-opacity=".18"/>`;
    g += `<rect x="${r1(x - s * 0.3)}" y="${r1(y + s * 1.22)}" width="${r1(s * 0.6)}" height="${r1(s * 0.16)}" fill="#2a1a10"/>`;
    g += `<rect x="${r1(x - 0.75)}" y="${r1(y + s * 1.38)}" width="1.5" height="${r1(s * 0.4)}" fill="${lit ? '#ff9f3d' : '#3a3358'}"/>`;
    return `<g${cls ? ` class="${cls}"` : ''}${style && cls ? ` style="${style}"` : ''}>${g}</g>`;
  };

  // Section heading: a red diamond, a title and a quieter subtitle.
  const heading = (title, sub, w, right = '') =>
    `<rect x="26" y="22" width="12" height="12" fill="${V.stamp}" transform="rotate(45 32 28)"/>` +
    text(48, 33, title, { size: 15, fill: V.ink, weight: 700 }) +
    (sub ? text(48 + title.length * 9.4 + 14, 33, sub, { size: 12, fill: V.muted }) : '') +
    (right ? text(w - 24, 33, right, { size: 12, fill: V.muted, anchor: 'end' }) : '');

  const fmtDate = (s) => { const [, m, d] = s.split('-'); return `${+d}/${+m}`; };
  const days = data.calendar.days;
  const { best, current } = streaks(days);

  // ---------- banner ----------
  function banner() {
    const W = 1000, H = 320;
    let b = sky(W, H) + stars(7, 80, W, 210) + moon(870, 84, 44);
    b += skyline(11, W, H, 70, 130, V.roofBack, false);
    // Portrait, from the same photo as the pixel theme.
    const cell = 5, px = 40, py = 40;
    b += `<rect x="${px - 10}" y="${py - 10}" width="${GRID * cell + 20}" height="${GRID * cell + 20}" rx="8" fill="#0d1030" stroke="${V.brass}" stroke-width="2"/>`;
    PHOTO.forEach((v, i) => {
      const step = Math.round(v * 5);
      if (!step) return;
      const x = i % GRID, y = Math.floor(i / GRID);
      b += `<rect x="${px + x * cell}" y="${py + y * cell}" width="${cell - 0.6}" height="${cell - 0.6}" fill="#f3e3b3" fill-opacity="${[0, 0.14, 0.3, 0.5, 0.72, 0.95][step]}"/>`;
    });
    // Name in lantern-coloured squares.
    const nx = 290, size = 7;
    const hues = ['#ffd26a', '#ffb347', '#ff8a3d'];
    config.nameLines.forEach((line, li) => {
      for (const [cx, cy] of layout(line).cells) {
        b += sq(nx + cx * size, 40 + li * 62 + cy * size, size - 1.2, hues[(cx + cy * 2 + li) % 3], ` class="pop" style="${delay(0.2 + cx * 0.02 + li * 0.3)}"`);
      }
    });
    b += text(nx, 184, config.role, { size: 15, fill: '#e8e2ff', cls: 'fade', style: delay(1.1) });
    b += text(nx, 208, `◆ ${config.location}`, { size: 13.5, fill: V.muted, cls: 'fade', style: delay(1.25) });
    b += text(nx, 234, `» ${config.tagline}`, { size: 14, fill: '#ffb347', cls: 'fade', style: delay(1.4) });
    // Two lanterns hang from the top edge.
    b += `<rect x="744" y="0" width="1.5" height="34" fill="#3a3358"/>` + lantern(745, 34, 22, '#d2452f', true, 'sway', delay(0));
    b += `<rect x="794" y="0" width="1.5" height="58" fill="#3a3358"/>` + lantern(795, 58, 18, '#e0842c', true, 'sway', delay(1.3));
    b += skyline(23, W, H, 26, 52, V.roofFront, true);
    return card(W, H, b, { label: `${config.fullName}. ${config.role}. ${config.location}.` });
  }

  // ---------- profile scroll ----------
  function scroll() {
    const W = 1000, H = 250;
    const s = data.stats;
    const total = data.calendar.total || 0;
    let ri = 0;
    RANKS.forEach(([min], i) => { if (total >= min) ri = i; });
    const rank = RANKS[ri][1];
    const next = RANKS[ri + 1];
    let b = `<rect width="${W}" height="${H}" fill="${V.bg}"/>`;
    b += `<rect x="40" y="24" width="920" height="202" fill="${V.paper}"/>`;
    for (let y = 40; y < 222; y += 16) b += `<rect x="40" y="${y}" width="920" height="1" fill="${V.paperMuted}" fill-opacity=".08"/>`;
    for (const x of [20, 956]) {
      b += `<rect x="${x}" y="14" width="24" height="222" rx="9" fill="#5a3a22" stroke="#2e1d10" stroke-width="2"/>`;
      b += `<rect x="${x + 4}" y="6" width="16" height="10" rx="3" fill="${V.brass}"/><rect x="${x + 4}" y="234" width="16" height="10" rx="3" fill="${V.brass}"/>`;
    }
    b += text(70, 54, `DEVELOPER FILE · @${config.login}`, { size: 12, fill: V.paperMuted, weight: 700 });
    b += text(70, 88, config.fullName, { size: 26, fill: V.paperInk, weight: 700, cls: 'fade', style: delay(0.1) });
    b += text(70, 110, `${config.role} · ${config.location}`, { size: 12.5, fill: V.paperMuted });
    // Progress to the next rank (contributions in the last 12 months).
    const bx = 70, by = 128, bw = 380;
    const p = next ? Math.min(1, (total - RANKS[ri][0]) / (next[0] - RANKS[ri][0])) : 1;
    b += `<rect x="${bx}" y="${by}" width="${bw}" height="10" rx="3" fill="#d9c79f"/>`;
    b += `<rect x="${bx}" y="${by}" width="${r1(Math.max(4, bw * p))}" height="10" rx="3" fill="${V.stamp}" class="fade" style="${delay(0.4)}"/>`;
    b += text(bx + bw + 12, by + 9, next ? `${total}/${next[0]} → ${next[1]}` : 'max rank', { size: 11.5, fill: V.paperMuted });
    const items = [
      [total, 'contrib/1y'], [s.commits, 'commits'], [s.prs, 'PRs'], [s.issues, 'issues'], [s.stars, 'stars'], [s.repos, 'repos'],
    ];
    items.forEach(([v, l], i) => {
      const x = 70 + i * 82;
      b += `<g class="rise" style="${delay(0.3 + i * 0.08)}">` + text(x, 184, fmt(v), { size: 22, fill: V.paperInk, weight: 700 }) + text(x, 204, l, { size: 11, fill: V.paperMuted }) + `</g>`;
    });
    // Language affinity.
    const langs = data.languages.items;
    const sum = langs.reduce((a, l) => a + l.value, 0) || 1;
    b += text(610, 132, 'AFFINITY', { size: 12, fill: V.paperMuted, weight: 700 });
    langs.slice(0, 4).forEach((l, i) => {
      const y = 152 + i * 19, pct = (l.value / sum) * 100;
      b += text(610, y + 4, l.name, { size: 12, fill: V.paperInk });
      b += `<rect x="710" y="${y - 5}" width="180" height="9" rx="2" fill="#d9c79f"/>`;
      b += `<rect x="710" y="${y - 5}" width="${r1(Math.max(3, 1.8 * pct))}" height="9" rx="2" fill="${l.color || V.paperMuted}" class="fade" style="${delay(0.5 + i * 0.1)}"/>`;
      b += text(930, y + 4, `${Math.round(pct)}%`, { size: 11.5, fill: V.paperMuted, anchor: 'end' });
    });
    // Rank stamp.
    b += `<g transform="rotate(-12 878 72)" class="pop" style="${delay(0.8)}">` +
      `<circle cx="878" cy="72" r="40" fill="none" stroke="${V.stamp}" stroke-width="3"/><circle cx="878" cy="72" r="33" fill="none" stroke="${V.stamp}" stroke-width="1"/>` +
      text(878, 62, 'RANK', { size: 10, fill: V.stamp, weight: 700, anchor: 'middle' }) +
      text(878, 82, rank.toUpperCase(), { size: rank.length > 8 ? 10.5 : 12.5, fill: V.stamp, weight: 700, anchor: 'middle' }) + `</g>`;
    return card(W, H, b, { label: `Developer file: rank ${rank}, ${total} contributions in the last year, ${s.repos} public repos.` });
  }

  // ---------- lantern record (last 30 days) ----------
  function record() {
    const W = 1000, H = 220;
    const last = days.slice(-30);
    const active = last.filter((d) => d.count > 0).length;
    let b = sky(W, H) + stars(31, 40, W, H);
    b += heading('LANTERN RECORD', 'last 30 days · one lantern per day', W);
    b += `<path d="M30 66 Q500 106 970 66" stroke="#3a3358" stroke-width="2" fill="none"/>`;
    last.forEach((d, i) => {
      const x = 60 + i * 30.3;
      const y = 66 + 20 * (1 - ((x - 500) / 470) ** 2);
      b += `<rect x="${r1(x - 0.6)}" y="${r1(y)}" width="1.2" height="8" fill="#3a3358"/>`;
      b += lantern(x, y + 8, 16, V.lantern[d.level], d.level > 0, 'pop', delay(0.1 + i * 0.04));
    });
    b += text(60, 148, '30 days ago', { size: 11, fill: V.muted });
    b += text(940, 148, 'today', { size: 11, fill: V.muted, anchor: 'end' });
    const stat = (x, big, small, color, dl) =>
      `<g class="rise" style="${delay(dl)}">` + text(x, 186, big, { size: 22, fill: color, weight: 700 }) + text(x, 205, small, { size: 11.5, fill: V.muted }) + `</g>`;
    b += stat(60, `${current} day${current === 1 ? '' : 's'}`, 'current streak', '#ffd26a', 1.2);
    b += stat(360, `${best.len} day${best.len === 1 ? '' : 's'}`, best.len ? `longest · ${fmtDate(best.start)}–${fmtDate(best.end)}` : 'longest streak', '#ff9f3d', 1.35);
    b += stat(660, `${active}/30`, 'days with a lantern lit', V.ink, 1.5);
    return card(W, H, b, { label: `Current streak ${current} days, longest ${best.len} days, active ${active} of the last 30 days.` });
  }

  // ---------- arsenal (tech stack) ----------
  function arsenal() {
    const items = config.stack;
    const cols = 8, cw = 119, rh = 64, W = 1000;
    const H = 62 + Math.ceil(items.length / cols) * rh + 6;
    let b = `<rect width="${W}" height="${H}" fill="${V.bg}"/>` + heading('ARSENAL', 'tools I fight with', W);
    items.forEach(([label, id], i) => {
      const ic = iconPath(id);
      const c = luminance(`#${ic.hex}`) < 0.3 ? V.ink : `#${ic.hex}`;
      const x = 24 + (i % cols) * cw, y = 56 + Math.floor(i / cols) * rh;
      b += `<g class="pop" style="${delay(0.1 + i * 0.05)}">` +
        `<rect x="${x}" y="${y}" width="112" height="52" rx="6" fill="${V.wood}" stroke="${V.woodEdge}" stroke-width="1.5"/>` +
        `<circle cx="${x + 7}" cy="${y + 7}" r="2" fill="${V.brass}"/><circle cx="${x + 105}" cy="${y + 7}" r="2" fill="${V.brass}"/>` +
        `<g transform="translate(${x + 10} ${y + 14}) scale(.95)"><path d="${ic.path}" fill="${c}"/></g>` +
        text(x + 40, y + 31, label, { size: 11, fill: V.ink }) + `</g>`;
    });
    return card(W, H, b, { label: 'Arsenal: ' + items.map((s) => s[0]).join(', ') });
  }

  // ---------- mission board ----------
  function boardHead() {
    const W = 1000, H = 64;
    let b = `<rect width="${W}" height="${H}" fill="${V.wood}"/>`;
    for (let y = 16; y < H; y += 16) b += `<rect x="0" y="${y}" width="${W}" height="1.5" fill="#000" fill-opacity=".25"/>`;
    b += heading('MISSION BOARD', 'pinned work', W, `${config.projects.length} missions`);
    return card(W, H, b, { label: 'Mission board' });
  }

  function mission(i) {
    const W = 490, H = 200;
    const p = data.projects[i] || {};
    const c = config.projects[i];
    const name = c.title || c.repo.split('/')[1];
    const rank = c.rank || ['S', 'A', 'A', 'B'][i] || 'B';
    let b = `<rect width="${W}" height="${H}" fill="${V.wood}"/>`;
    for (let y = 20; y < H; y += 20) b += `<rect x="0" y="${y}" width="${W}" height="1.5" fill="#000" fill-opacity=".22"/>`;
    b += `<rect x="20" y="16" width="450" height="168" fill="${V.paper}"/>`;
    b += `<rect x="20" y="16" width="450" height="168" fill="none" stroke="${V.paperMuted}" stroke-opacity=".35"/>`;
    b += `<circle cx="245" cy="24" r="5" fill="#8a8f9a"/><circle cx="244" cy="23" r="2" fill="#d5d8de"/>`;
    b += text(40, 54, name, { size: 17, fill: V.paperInk, weight: 700 });
    b += text(40, 74, c.repo, { size: 11, fill: V.paperMuted });
    wrap(p.description || '', 50, 3).forEach((line, k) => {
      b += text(40, 102 + k * 19, line, { size: 12.5, fill: V.paperInk, cls: 'rise', style: delay(0.2 + k * 0.08) });
    });
    let fx = 40;
    const fy = 170;
    if (p.language) {
      b += sq(fx, fy - 10, 11, p.languageColor || V.paperMuted);
      b += text(fx + 17, fy, p.language, { size: 12, fill: V.paperMuted });
      fx += 17 + p.language.length * 7.3 + 18;
    }
    if (p.stars != null) b += text(fx, fy, `★ ${p.stars}`, { size: 12, fill: V.paperMuted });
    if (c.note) b += text(450, fy, c.note, { size: 12, fill: V.stamp, anchor: 'end' });
    b += `<g transform="rotate(-12 418 60)" class="pop" style="${delay(0.5)}">` +
      `<circle cx="418" cy="60" r="26" fill="none" stroke="${V.stamp}" stroke-width="3"/>` +
      text(418, 70, rank, { size: 28, fill: V.stamp, weight: 700, anchor: 'middle' }) + `</g>`;
    return card(W, H, b, { label: `Mission ${name}, rank ${rank}: ${p.description || ''}` });
  }

  // ---------- night village (contribution calendar) ----------
  function village() {
    const W = 1000, H = 300;
    const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    const weeks = Math.ceil((days.length + firstDow) / 7);
    const step = 17.6, hw = 15, x0 = 34, top = 150, ground = 221;
    const rand = rng(53);
    let b = sky(W, H) + stars(41, 50, W, 130) + moon(940, 82, 20);
    b += heading('NIGHT VILLAGE', 'one house per week · one window per day', W);
    b += text(48, 58, `${data.calendar.total} contributions in the last 12 months`, { size: 12.5, fill: V.ink });
    for (let wk = 0; wk < weeks; wk++) {
      const x = x0 + wk * step;
      const lift = 7 + rand() * 9;
      let g = `<rect x="${r1(x)}" y="${top}" width="${hw}" height="${ground - top}" fill="${V.wall}"/>`;
      g += `<path d="M${r1(x - 3)} ${top} Q${r1(x + 2)} ${top - 1} ${r1(x + 3.5)} ${r1(top - lift)} H${r1(x + hw - 3.5)} Q${r1(x + hw - 2)} ${top - 1} ${r1(x + hw + 3)} ${top} Z" fill="${V.roofFront}" stroke="#262b55" stroke-width="1"/>`;
      if (rand() < 0.3) g += `<rect x="${r1(x + hw / 2 - 0.75)}" y="${r1(top - lift - 5)}" width="1.5" height="5" fill="#262b55"/>`;
      for (let dow = 0; dow < 7; dow++) {
        const d = days[wk * 7 + dow - firstDow];
        if (!d) continue;
        const lit = d.level >= 4;
        g += `<rect x="${r1(x + 4)}" y="${top + 5 + dow * 9}" width="7" height="7" fill="${V.windows[d.level]}"${lit ? ` class="fl" style="${delay(rand() * 2.4)}"` : ''}/>`;
      }
      b += `<g class="fade" style="${delay(wk * 0.02)}">${g}</g>`;
    }
    b += `<rect x="0" y="${ground}" width="${W}" height="16" fill="${V.ground}"/>`;
    let lastMonth = -1;
    days.forEach((d, k) => {
      const idx = k + firstDow, wk = Math.floor(idx / 7), dow = idx % 7;
      const m = new Date(d.date + 'T00:00:00Z').getUTCMonth();
      if (m !== lastMonth && dow <= 1) {
        b += text(x0 + wk * step, 254, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m], { size: 11, fill: V.muted });
        lastMonth = m;
      }
    });
    b += text(x0, 282, 'dark', { size: 11, fill: V.muted });
    V.windows.forEach((c, i) => (b += `<rect x="${x0 + 38 + i * 13}" y="272" width="9" height="9" fill="${c}"/>`));
    b += text(x0 + 38 + 5 * 13 + 6, 282, 'bright', { size: 11, fill: V.muted });
    b += text(W - 24, 282, 'Sunday at the top, Saturday at the bottom', { size: 11, fill: V.muted, anchor: 'end' });
    return card(W, H, b, { label: `Night village: ${data.calendar.total} contributions in the last 12 months, one lit window per active day.` });
  }

  // ---------- footer ----------
  function footer() {
    const W = 1000, H = 150;
    let b = sky(W, H) + stars(61, 30, W, 90) + moon(80, 46, 16);
    b += text(120, 44, 'Mission complete — see you on the next one.', { size: 16, fill: V.ink, weight: 700, cls: 'fade', style: delay(0.3) });
    b += text(120, 68, `cards rebuilt ${data.updatedAt.slice(0, 10)}${data.sample ? ' · first sync pending' : ''} · theme: night village`, { size: 11.5, fill: V.muted, cls: 'fade', style: delay(0.5) });
    b += `<rect x="904" y="0" width="1.5" height="30" fill="#3a3358"/>` + lantern(905, 30, 18, '#d2452f', true, 'sway', delay(0.4));
    b += skyline(71, W, H, 22, 46, V.roofFront, true);
    return card(W, H, b, { label: 'Mission complete — see you on the next one.' });
  }

  return [
    ['banner', banner],
    ['scroll', scroll],
    ['record', record],
    ['arsenal', arsenal],
    ['board', boardHead],
    ...config.projects.map((_, i) => [`mission-${i + 1}`, () => mission(i)]),
    ['village', village],
    ['footer', footer],
  ];
}

// README for this theme. Plain <img>: the night look is the same in light and dark mode.
export function villageReadme({ config, data }) {
  const img = (name, width, alt, href) => {
    const tag = `<img src="cards/village/${name}.svg" width="${width}" alt="${alt.replace(/"/g, '&quot;')}">`;
    return href ? `<a href="${href}">${tag}</a>` : tag;
  };
  const m = config.projects.map((p, i) => img(`mission-${i + 1}`, '49%', p.title || p.repo, data.projects[i]?.url || `https://github.com/${p.repo}`));
  const rows = [];
  for (let i = 0; i < m.length; i += 2) rows.push(`<p align="center">${m[i]} ${m[i + 1] || ''}</p>`);
  return `<!-- Theme: village. Generated by profile/render.mjs. Switch with "theme" in profile/config.json -->
<p align="center">${img('banner', '100%', `${config.fullName} — ${config.role}`)}</p>
<p align="center">${img('scroll', '100%', 'Developer file', `https://github.com/${config.login}`)}</p>
<p align="center">${img('record', '100%', 'Lantern record — last 30 days')}</p>
<p align="center">${img('arsenal', '100%', 'Tech stack')}</p>
<p align="center">${img('board', '100%', 'Mission board')}</p>
${rows.join('\n')}
<p align="center">${img('village', '100%', 'Night village — contributions', `https://github.com/${config.login}?tab=overview`)}</p>
<p align="center">${img('footer', '100%', 'Mission complete — see you on the next one.')}</p>
`;
}
