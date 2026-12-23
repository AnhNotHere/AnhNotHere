// Building blocks shared by every card: animation timing, embedded font, text and squares.
import { readFile } from 'node:fs/promises';
import subsetFont from 'subset-font';

export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const n = (x) => String(Math.round(x * 100) / 100);

/**
 * One loop of a card: build, hold, clear. Each step gets its own keyframes on a shared
 * clock, so steps never drift. Without animation every element rests in its finished state.
 */
export class Loop {
  #rules = new Map();
  constructor(seconds = 13) {
    this.seconds = seconds;
  }
  #add(kind, at, frames, extra = '') {
    const name = `${kind}${Math.round(at * 20)}`;
    if (!this.#rules.has(name)) this.#rules.set(name, { frames: frames(Math.round(at * 20) / 20), extra });
    return name;
  }
  #pct(s) {
    return `${n(Math.min(100, (s / this.seconds) * 100))}%`;
  }
  /** Hidden until `at`, moves from `from` to rest, and clears in the same order at the end. */
  #enter(kind, at, from, duration, extra) {
    return this.#add(kind, at, (t) => {
      const out = this.seconds - 1 + Math.min(0.5, t * 0.1);
      const p = (s) => this.#pct(s);
      return `0%,${p(t)}{opacity:0;transform:${from}}${p(t + duration)},${p(out)}{opacity:1;transform:none}${p(out + 0.3)},100%{opacity:0;transform:none}`;
    }, extra);
  }
  pop(at) { return this.#enter('p', at, 'scale(.2)', 0.3, 'transform-box:fill-box;transform-origin:center'); }
  fade(at) { return this.#enter('f', at, 'none', 0.3); }
  slide(at) { return this.#enter('s', at, 'translateX(-14px)', 0.35); }
  drop(at) { return this.#enter('d', at, 'translateY(-60px)', 0.35); }
  flip(at) { return this.#enter('t', at, 'scaleX(0)', 0.45, 'transform-box:fill-box;transform-origin:center'); }
  growDown(at, duration) {
    return this.#enter(`g${Math.round(duration * 20)}_`, at, 'scaleY(0)', duration, 'transform-box:fill-box;transform-origin:top');
  }
  /** Visible only between two moments; not part of the finished card. */
  flash(from, to) {
    return this.#add(`x${Math.round(from * 20)}_`, to, (t) =>
      `0%,${this.#pct(from)}{opacity:0}${this.#pct(from + 0.3)},${this.#pct(t)}{opacity:1}${this.#pct(t + 0.4)},100%{opacity:0}`);
  }
  /** Moves something across the card once; invisible in the finished card. */
  sweep(at, distance, duration) {
    return this.#add('w', at, (t) =>
      `0%,${this.#pct(t)}{opacity:0;transform:none}${this.#pct(t + 0.1)}{opacity:1}${this.#pct(t + duration - 0.1)}{opacity:1}${this.#pct(t + duration)},100%{opacity:0;transform:translateX(${n(distance)}px)}`);
  }
  css() {
    let out = '';
    for (const [name, { frames, extra }] of this.#rules) {
      out += `@keyframes ${name}{${frames}}.${name}{${extra ? `${extra};` : ''}animation:${name} ${this.seconds}s linear infinite}`;
    }
    return `@media (prefers-reduced-motion:no-preference){${out}}`;
  }
}

const fonts = {
  400: await readFile(new URL('../node_modules/jetbrains-mono/fonts/webfonts/JetBrainsMonoNL-Regular.woff2', import.meta.url)),
  700: await readFile(new URL('../node_modules/jetbrains-mono/fonts/webfonts/JetBrainsMonoNL-Bold.woff2', import.meta.url)),
};
const CHAR = 0.6; // JetBrains Mono: every character is 0.6em wide
export const textWidth = (s, size) => [...s].length * size * CHAR;
export const fitSize = (s, width, size) => Math.min(size, width / ([...s].length * CHAR));

/** Break text into lines that fit; the last allowed line ends in "…" if there is more. */
export function wrap(text, width, size, maxLines) {
  const max = Math.floor(width / (size * CHAR));
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const line = lines.at(-1);
    if (!line) lines[lines.length - 1] = word;
    else if ([...line, ' ', ...word].length <= max) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  const cut = lines.length > maxLines;
  if (cut) lines.length = maxLines;
  return lines.map((l, i) => {
    const chars = [...l];
    if (chars.length > max || (cut && i === maxLines - 1)) return `${chars.slice(0, max - 1).join('')}…`;
    return l;
  });
}

/** One card being drawn, in one theme. */
export class Card {
  #used = { 400: new Set(), 700: new Set() };
  constructor({ width, height, title, theme, seconds, frame = true }) {
    Object.assign(this, { width, height, title, theme, frame, loop: new Loop(seconds), body: '', defs: '' });
  }
  add(...parts) {
    this.body += parts.join('');
  }
  text(x, y, s, { size = 20, bold = false, fill = this.theme.text, anchor, cls } = {}) {
    for (const c of s) this.#used[bold ? 700 : 400].add(c);
    return `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" fill="${fill}"${bold ? ' font-weight="700"' : ''}${anchor ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''} xml:space="preserve">${esc(s)}</text>`;
  }
  square(x, y, size, fill, cls, extra = '') {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" rx="${n(size * 0.22)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${extra}/>`;
  }
  /**
   * Many squares of one colour as a single short path. The round corners come from the
   * stroke, which keeps the big grids of the header small.
   */
  squares(points, size, fill, cls) {
    const line = size * 0.3;
    const side = n(size - line);
    const d = points.map(([x, y]) => `M${n(x + line / 2)} ${n(y + line / 2)}h${side}v${side}h-${side}z`).join('');
    return `<path fill="${fill}" stroke="${fill}" stroke-width="${n(line)}" stroke-linejoin="round"${cls ? ` class="${cls}"` : ''} d="${d}"/>`;
  }
  /** Small label in the right corner, for sample numbers and unfinished details. */
  label(s, y = 24) {
    const w = textWidth(s, 16) + 24;
    const x = this.width - w - 28;
    this.add(
      `<rect x="${n(x)}" y="${y}" width="${n(w)}" height="30" rx="15" fill="${this.theme.card}" stroke="${this.theme.muted}" stroke-dasharray="4 4"/>`,
      this.text(x + w / 2, y + 20.5, s, { size: 16, fill: this.theme.muted, anchor: 'middle' }),
    );
  }
  async render() {
    let faces = '';
    for (const weight of [400, 700]) {
      const chars = [...this.#used[weight]].sort().join('');
      if (!chars) continue;
      const font = await subsetFont(fonts[weight], chars, { targetFormat: 'woff2' });
      faces += `@font-face{font-family:J;font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2")}`;
    }
    const { width: w, height: h, theme } = this;
    const frame = this.frame
      ? `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="22" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>`
      : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${esc(this.title)}</title><style>${faces}text{font-family:J,ui-monospace,monospace}${this.loop.css()}</style>${this.defs ? `<defs>${this.defs}</defs>` : ''}${frame}${this.body}</svg>\n`;
  }
}

export function mix(a, b, t) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** Spread a list of colours evenly over `count` steps. */
export function ramp(colors, count) {
  return Array.from({ length: count }, (_, i) => {
    const p = (i / (count - 1)) * (colors.length - 1);
    const k = Math.min(colors.length - 2, Math.floor(p));
    return mix(colors[k], colors[k + 1], p - k);
  });
}
