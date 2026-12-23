// Draws the cards. Each function returns a Card; sizes are in the card's own 1280 or 630 wide space.
import { createHash } from 'node:crypto';
import * as simpleIcons from 'simple-icons';
import { languageSquares, random, streaks, towerBlocks } from './data.mjs';
import { GRID } from './photo.mjs';
import { pixelText } from './pixelfont.mjs';
import { Card, fitSize, mix, n, ramp, textWidth, wrap } from './svg.mjs';

const FULL = 1280;
const HALF = 630;
const number = (x) => x.toLocaleString('en-US');
const day = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// ---------- logos ----------
const key = (s) => s.toLowerCase().replace(/[^a-z0-9+#]/g, '');
const LOGOS = new Map(Object.values(simpleIcons).filter((i) => i?.path).map((i) => [key(i.title), i.path]));
const ALIASES = { email: 'gmail', html: 'html5', node: 'nodejs', tailwind: 'tailwindcss', postgres: 'postgresql', next: 'nextdotjs', vue: 'vuedotjs' };
// Line icons for names simple-icons doesn't have, on the same 24x24 canvas.
const LINES = {
  email: 'M3 5.5h18v13H3zM3 6l9 7 9-7',
  linkedin: 'M3 3h18v18H3zM7.5 10.5v6.5M7.5 7v.2M11.5 17v-6.5M11.5 13.5c0-4 5-4 5-.5v4',
  'c#': 'M12 1.8l8.8 5.1v10.2L12 22.2l-8.8-5.1V6.9zM11.5 9.3a3.7 3.7 0 1 0 0 5.4M14.8 9v6M17.3 9v6M13.6 10.9h4.9M13.6 13.1h4.9',
  code: 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
};
function logo(name, x, y, size, color) {
  const k = key(name);
  const path = k === 'email' ? null : LOGOS.get(k) ?? LOGOS.get(ALIASES[k]);
  const at = `transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})"`;
  return path
    ? `<path ${at} fill="${color}" d="${path}"/>`
    : `<path ${at} fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="${LINES[k] ?? LINES.code}"/>`;
}

const heading = (card, s) => card.text(36, 48, s, { size: 20, fill: card.theme.muted });

// ---------- cards ----------
export function header({ config, theme, themeName, photo }) {
  const card = new Card({ width: FULL, height: 420, theme, seconds: 14, title: [config.name, config.role].filter(Boolean).join('. ') });
  const { loop } = card;
  const s = theme.squares;

  // Photo: squares are merged into one path per diagonal and shade, so the build ripples but the file stays small.
  const shades = themeName === 'dark'
    ? ramp([mix(s[1], theme.card, 0.35), s[1], s[2], s[3], s[4], mix(s[4], '#ffffff', 0.55)], 7)
    : ramp([mix(s[4], '#000000', 0.45), s[4], s[3], s[2], s[1]], 7);
  const pitch = 8.5;
  const diagonals = new Map();
  photo.forEach((shade, i) => {
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    const d = Math.floor((x + y) / 2);
    if (!diagonals.has(d)) diagonals.set(d, new Map());
    const byShade = diagonals.get(d);
    if (!byShade.has(shade)) byShade.set(shade, []);
    byShade.get(shade).push([40 + x * pitch, 40 + y * pitch]);
  });
  for (const [d, byShade] of diagonals) {
    card.add(`<g class="${loop.fade(0.1 + d * 0.05)}">`);
    for (const [shade, points] of byShade) card.add(card.squares(points, 7.2, shade < 0 ? s[0] : shades[shade]));
    card.add('</g>');
  }

  // Name: a random contribution graph that turns into letters.
  const left = 430;
  const width = FULL - 40 - left;
  const name = pixelText(config.name);
  const columns = Math.max(31, name.columns + 4); // short names get bigger squares
  const cell = width / (columns - 0.18); // the last square ends exactly at the margin
  const size = cell * 0.82;
  const rows = Math.min(11, Math.floor(240 / cell));
  const above = Math.floor((rows - 7) / 2);
  const top = 40 + (240 - rows * cell) / 2;
  const offset = Math.floor((columns - name.columns) / 2);
  const lit = new Set(name.squares.map(([x, y]) => `${x + offset},${y + above}`));
  const rnd = random(config.username);
  for (let x = 0; x < columns; x++) {
    const empty = [];
    const noise = [[], [], [], []];
    const letters = [];
    for (let y = 0; y < rows; y++) {
      const point = [left + x * cell, top + y * cell];
      empty.push(point);
      if (rnd() < 0.5) noise[Math.floor(rnd() ** 1.6 * 4)].push(point);
      if (lit.has(`${x},${y}`)) letters.push(point);
    }
    const p = x / columns;
    card.add(card.squares(empty, size, s[0], loop.fade(0.1 + p * 0.8)));
    card.add(`<g opacity="0" class="${loop.flash(0.3 + p * 0.8, 2 + p * 1.6)}">`,
      ...noise.map((points, i) => (points.length ? card.squares(points, size, s[i + 1]) : '')), '</g>');
    if (letters.length) card.add(card.squares(letters, size, s[3], loop.fade(2 + p * 1.6)));
  }
  // A soft light that crosses the letters once they are complete.
  const all = name.squares.map(([x, y]) => `M${n(left + (x + offset) * cell)} ${n(top + (y + above) * cell)}h${n(size)}v${n(size)}h-${n(size)}z`).join('');
  card.defs += `<clipPath id="name"><path d="${all}"/></clipPath><linearGradient id="light"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
  card.add(`<g clip-path="url(#name)"><rect x="${left - 220}" y="${n(top)}" width="220" height="${n(rows * cell)}" fill="url(#light)" opacity="0" class="${loop.sweep(4.3, width + 220, 1.8)}"/></g>`);

  const handle = `@${config.username}`;
  const main = config.role || handle;
  const under = [config.location, config.role && handle].filter(Boolean).join('  ·  ');
  card.add(card.text(left, 330, main, { size: fitSize(main, width, 27), bold: true, cls: loop.slide(2.6) }));
  card.add(card.text(left, 370, under, { size: 21, fill: theme.muted, cls: loop.slide(2.9) }));
  return card;
}

export function about({ config, theme }) {
  const rowHeight = 78;
  const top = 116;
  const card = new Card({
    width: FULL, height: top + config.about.length * rowHeight - 14, theme, seconds: 13,
    title: `About me: ${config.about.map((a) => `${a.message} (${a.date})`).join('; ')}`,
  });
  const { loop } = card;
  const s = theme.squares;
  card.add(heading(card, '$ git log --graph'));
  const step = 0.6;
  const last = config.about.length - 1;
  if (last > 0) card.add(`<rect x="50" y="${top}" width="4" height="${last * rowHeight}" rx="2" fill="${s[2]}" class="${loop.growDown(0.4, last * step + 0.2)}"/>`);
  config.about.forEach(({ message, date }, i) => {
    const y = top + i * rowHeight;
    const at = 0.4 + i * step;
    card.add(card.square(40, y - 12, 24, i === 0 ? s[3] : s[2], loop.pop(at), ` stroke="${theme.card}" stroke-width="4"`));
    const hash = createHash('sha1').update(message).digest('hex').slice(0, 7);
    let x = 92;
    card.add(`<g class="${loop.slide(at + 0.1)}">`, card.text(x, y + 7, hash, { size: 21, fill: theme.muted }));
    x += textWidth(hash, 21) + 18;
    if (i === 0) {
      card.add(card.text(x, y + 7, '(HEAD -> main)', { size: 21, bold: true, fill: s[3] }));
      x += textWidth('(HEAD -> main)', 21) + 18;
    }
    const room = FULL - 60 - textWidth(date, 19) - x;
    const lines = wrap(message, room, 22, 2);
    lines.forEach((line, k) => card.add(card.text(x, y + 7 + (k - (lines.length - 1) / 2) * 28, line, { size: 22 })));
    card.add(card.text(FULL - 40, y + 7, date, { size: 19, fill: theme.muted, anchor: 'end' }), '</g>');
  });
  return card;
}

export function stack({ config, theme }) {
  const items = config.stack.slice(0, 16);
  const gap = 16;
  const columns = Math.min(8, items.length); // a short list gets wider tiles
  const width = (FULL - 72 - (columns - 1) * gap) / columns;
  const height = 136;
  const rows = Math.ceil(items.length / columns);
  const folder = config.stackFolder || 'stack';
  const card = new Card({ width: FULL, height: 76 + rows * (height + gap) + 20, theme, seconds: 12, title: `${folder}: ${items.join(', ')}` });
  card.add(heading(card, `$ ls ${folder}/`));
  items.forEach((name, i) => {
    const x = 36 + (i % columns) * (width + gap);
    const y = 76 + Math.floor(i / columns) * (height + gap);
    card.add(
      `<g class="${card.loop.flip(0.2 + i * 0.15)}"><rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${height}" rx="18" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="2"/>`,
      logo(name, x + width / 2 - 26, y + 26, 52, theme.squares[3]),
      card.text(x + width / 2, y + height - 22, name, { size: fitSize(name, width - 16, 18), anchor: 'middle' }), '</g>');
  });
  return card;
}

export function stats({ data, theme }) {
  const { commits, pullRequests, issues, stars, repos } = data.stats;
  const towers = [['commits', commits], ['PRs', pullRequests], ['issues', issues], ['stars', stars], ['repos', repos]];
  const card = new Card({ width: HALF, height: 440, theme, seconds: 12, title: `GitHub stats: ${towers.map(([k, v]) => `${number(v)} ${k}`).join(', ')}` });
  const { loop } = card;
  card.add(heading(card, 'stats'));
  const block = 24;
  const step = (HALF - 72) / towers.length;
  const floor = 374;
  towers.forEach(([name, value], i) => {
    const middle = 36 + step * (i + 0.5);
    const blocks = towerBlocks(value);
    card.add(`<rect x="${n(middle - 40)}" y="${floor + 4}" width="80" height="4" rx="2" fill="${theme.border}"/>`);
    for (let b = 0; b < blocks; b++) {
      const color = theme.squares[Math.min(4, 1 + Math.floor((b / 10) * 4))];
      card.add(`<rect x="${n(middle - 32)}" y="${floor - (b + 1) * (block + 3) + 3}" width="64" height="${block}" rx="5" fill="${color}" class="${loop.drop(0.2 + i * 0.2 + b * 0.14)}"/>`);
    }
    const topY = floor - blocks * (block + 3) - 8;
    card.add(card.text(middle, topY, number(value), { size: 24, bold: true, anchor: 'middle', cls: loop.fade(0.5 + i * 0.2 + blocks * 0.14) }));
    card.add(card.text(middle, floor + 36, name, { size: 18, fill: theme.muted, anchor: 'middle' }));
  });
  if (data.sample) card.label('Sample data');
  return card;
}

export function languages({ data, theme }) {
  const parts = languageSquares(data.languages);
  const card = new Card({
    width: HALF, height: 440, theme, seconds: 13,
    title: parts.length ? `Languages: ${parts.map((p) => `${p.name} ${p.squares}%`).join(', ')}` : 'Languages: no public code yet',
  });
  const { loop } = card;
  const s = theme.squares;
  const colors = [s[3], s[1], s[4], s[2], theme.muted, mix(theme.muted, theme.card, 0.55)];
  card.add(heading(card, 'languages'));
  const cells = parts.flatMap((p, i) => Array(p.squares).fill(colors[i]));
  const pitch = 32;
  for (let i = 0; i < 100; i++) {
    const x = 36 + (i % 10) * pitch;
    const y = 82 + Math.floor(i / 10) * pitch;
    card.add(card.square(x, y, 27, s[0]));
    if (cells[i]) card.add(card.square(x, y, 27, cells[i], loop.pop(0.2 + i * 0.03)));
  }
  parts.forEach((p, i) => {
    const y = 104 + i * 48;
    card.add(`<g class="${loop.slide(0.4 + i * 0.4)}">`, card.square(388, y - 15, 18, colors[i]),
      card.text(416, y, p.name, { size: fitSize(p.name, 118, 19) }),
      card.text(HALF - 36, y, p.squares ? `${p.squares}%` : '<1%', { size: 19, fill: theme.muted, anchor: 'end' }), '</g>');
  });
  if (!parts.length) card.add(card.text(388, 104, 'No public', { fill: theme.muted }), card.text(388, 132, 'code yet', { fill: theme.muted }));
  if (data.sample) card.label('Sample data');
  return card;
}

export function streak({ data, theme }) {
  const { days } = data;
  const { longest, current, total } = streaks(days);
  const range = (r) => (r.length ? `${day(days[r.start].date)} - ${day(days[r.end].date)}` : 'none yet');
  const plural = (x) => `${number(x)} ${x === 1 ? 'day' : 'days'}`;
  const card = new Card({
    width: FULL, height: 262, theme, seconds: 14,
    title: `${number(total)} contributions in the last year. Current streak: ${plural(current.length)}. Longest streak: ${plural(longest.length)} (${range(longest)})`,
  });
  const { loop } = card;
  const s = theme.squares;
  card.add(heading(card, 'streak'));
  const pitch = 16.2;
  const size = 13.4;
  const firstWeekday = days.length ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0;
  const columns = new Map();
  days.forEach((d, i) => {
    const slot = i + firstWeekday;
    const column = Math.floor(slot / 7);
    const x = 36 + column * pitch;
    const y = 96 + (slot % 7) * pitch;
    if (!columns.has(column)) columns.set(column, '');
    // Longest streak: keep the year calm underneath and light its days up one at a time.
    columns.set(column, columns.get(column) + card.square(x, y, size, s[Math.min(2, d.level)]));
    if (i >= longest.start && i <= longest.end && longest.length) {
      const at = 2 + ((i - longest.start) / Math.max(20, longest.length)) * 3;
      const lit = theme.squares[3];
      columns.set('lit', (columns.get('lit') ?? '') + card.square(x, y, size, lit, loop.pop(at), ` stroke="${theme.text}" stroke-width="1.6"`));
    }
  });
  for (const [column, squares] of columns) {
    if (column !== 'lit') card.add(`<g class="${loop.fade(0.1 + column * 0.03)}">${squares}</g>`);
  }
  card.add(columns.get('lit') ?? '');
  const metrics = [
    [number(total), 'contributions', days.length ? 'last 12 months' : ''],
    [number(current.length), 'current streak', range(current)],
    [number(longest.length), 'longest streak', range(longest)],
  ];
  const x = 936;
  metrics.forEach(([value, name, note], i) => {
    const y = 104 + i * 58;
    card.add(`<g class="${loop.slide(0.6 + i * 0.4)}">`,
      card.text(x + 96, y + 6, value, { size: fitSize(value, 96, 36), bold: true, fill: i === 2 ? s[3] : theme.text, anchor: 'end' }),
      card.text(x + 114, y - 7, name, { size: 19 }), card.text(x + 114, y + 16, note, { size: 16, fill: theme.muted }), '</g>');
  });
  if (data.sample) card.label('Sample data');
  return card;
}

export function projectsHeading({ config, theme }) {
  const card = new Card({ width: FULL, height: 88, theme, seconds: 12, title: 'Projects' });
  card.add(card.text(36, 53, '$ ls projects/', { size: 22, bold: true, cls: card.loop.slide(0.1) }));
  const squares = 24;
  const rnd = random(`${config.username}/projects`);
  for (let i = 0; i < squares; i++) {
    card.add(card.square(560 + i * 20, 36, 16, theme.squares[Math.floor(rnd() * 5)], card.loop.pop(0.2 + i * 0.06)));
  }
  return card;
}

export function project({ project: p, index, theme }) {
  const card = new Card({ width: HALF, height: 240, theme, seconds: 12, title: `${p.repo}: ${p.description}` });
  const { loop } = card;
  const at = 0.2 + index * 0.25;
  card.add(card.square(36, 34, 22, theme.squares[3], loop.pop(at)));
  card.add(card.text(72, 53, p.repo, { size: fitSize(p.repo, HALF - 108, 25), bold: true, cls: loop.slide(at + 0.1) }));
  wrap(p.description, HALF - 72, 19, 3).forEach((line, i) =>
    card.add(card.text(36, 96 + i * 27, line, { size: 19, fill: theme.muted, cls: loop.slide(at + 0.3 + i * 0.15) })));
  let x = 36;
  card.add(`<g class="${loop.fade(at + 0.8)}"><circle cx="${x + 8}" cy="200" r="8" fill="${theme.squares[4]}"/>`, card.text(x + 26, 206, p.language, { size: 18 }), '</g>');
  x += 26 + textWidth(p.language, 18) + 22;
  p.tags.slice(0, 3).forEach((tag, i) => {
    const w = textWidth(tag, 16) + 24;
    if (x + w > HALF - 36) return;
    card.add(`<g class="${loop.pop(at + 1 + i * 0.15)}"><rect x="${n(x)}" y="185" width="${n(w)}" height="30" rx="8" fill="${theme.squares[0]}" stroke="${theme.border}"/>`,
      card.text(x + w / 2, 205.5, tag, { size: 16, anchor: 'middle' }), '</g>');
    x += w + 10;
  });
  return card;
}

export function link({ link: l, index, theme }) {
  const card = new Card({ width: 294, height: 92, theme, seconds: 12, title: l.name });
  const w = 32 + 16 + textWidth(l.name, 22);
  const x = (294 - w) / 2;
  card.add(`<g class="${card.loop.pop(0.2 + index * 0.25)}">`, logo(l.name, x, 30, 32, theme.squares[3]),
    card.text(x + 48, 54, l.name, { size: 22, bold: true }), '</g>');
  return card;
}

export function footer({ theme }) {
  const card = new Card({ width: FULL, height: 186, theme, seconds: 12, title: 'git push origin main. Everything up-to-date' });
  const { loop } = card;
  const s = theme.squares;
  const command = 'git push origin main';
  card.add(card.text(36, 56, '$', { size: 23, bold: true, fill: s[3] }));
  [...command].forEach((c, i) => {
    if (c !== ' ') card.add(card.text(64 + i * 13.8, 56, c, { size: 23, bold: true, cls: loop.fade(0.2 + i * 0.05) }));
  });
  const count = 56;
  const pitch = (FULL - 72) / count;
  const colors = ramp(s.slice(1, 4), count);
  for (let i = 0; i < count; i++) {
    card.add(card.square(36 + i * pitch, 84, 17.5, s[0]), card.square(36 + i * pitch, 84, 17.5, colors[i], loop.pop(1.4 + i * 0.035)));
  }
  card.add(card.text(36, 146, 'Everything up-to-date', { size: 21, fill: theme.muted, cls: loop.fade(3.7) }));
  return card;
}
