// Turns a photo into a 40x40 grid: -1 for background, otherwise a shade from 0 (dark) to 6 (light).
import sharp from 'sharp';

export const GRID = 40;
const FINE = 4; // look at 4x4 pixels per square

/** Shown until there is a photo: a plain head and shoulders. */
const SILHOUETTE = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
<defs><radialGradient id="g" cx=".4" cy=".35"><stop offset="0" stop-color="#ddd"/><stop offset="1" stop-color="#555"/></radialGradient></defs>
<rect width="400" height="400" fill="#fff"/><path d="M50 400c0-90 60-130 150-130s150 40 150 130z" fill="#444"/>
<ellipse cx="200" cy="165" rx="88" ry="110" fill="url(#g)"/></svg>`);

/**
 * `crop` is { x, y, size } as fractions of the photo's width, height and shorter side.
 * Without it, the most eye-catching square of the photo is used.
 * `background` is how far a colour may be from the backdrop and still count as backdrop; lower it
 * when pale hair or skin disappears. `lines` (0 to 1) keeps thin dark outlines, for drawings.
 * `flat` (0 to 1) is how closely shades follow the photo: lower brings out detail, higher is calmer.
 */
export async function photoGrid(file, { crop = null, background: tolerance = 48, lines = 0, flat = 0.5 } = {}) {
  let image = sharp(file ?? SILHOUETTE).rotate().flatten({ background: '#ffffff' });
  const side = GRID * FINE;
  if (crop) {
    const { data, info } = await image.png().toBuffer({ resolveWithObject: true });
    const size = Math.max(1, Math.round(Math.min(info.width, info.height) * crop.size));
    image = sharp(data).extract({
      left: Math.max(0, Math.min(info.width - size, Math.round(info.width * crop.x))),
      top: Math.max(0, Math.min(info.height - size, Math.round(info.height * crop.y))),
      width: size,
      height: size,
    });
  }
  const { data } = await image
    .resize(side, side, { fit: 'cover', position: file ? sharp.strategy.attention : 'centre' })
    .toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // The background is whatever connects to the top edge and upper sides in a similar colour.
  const edge = [];
  for (let i = 0; i < side; i++) edge.push(i);
  for (let y = 1; y < side / 2; y++) edge.push(y * side, y * side + side - 1);
  const median = [0, 1, 2].map((c) => edge.map((i) => px(i)[c]).sort((a, b) => a - b)[edge.length >> 1]);
  const background = new Uint8Array(side * side);
  const queue = edge.filter((i) => distance(px(i), median) < tolerance);
  queue.forEach((i) => (background[i] = 1));
  while (queue.length) {
    const i = queue.pop();
    const x = i % side;
    for (const j of [x > 0 ? i - 1 : -1, x < side - 1 ? i + 1 : -1, i - side, i + side]) {
      if (j < 0 || j >= side * side || background[j]) continue;
      if (distance(px(j), median) < tolerance && distance(px(j), px(i)) < 20) {
        background[j] = 1;
        queue.push(j);
      }
    }
  }

  const light = [];
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      let sum = 0;
      let darkest = 255;
      let count = 0;
      for (let y = 0; y < FINE; y++) {
        for (let x = 0; x < FINE; x++) {
          const i = (gy * FINE + y) * side + gx * FINE + x;
          if (background[i]) continue;
          const [r, g, b] = px(i);
          const value = 0.299 * r + 0.587 * g + 0.114 * b;
          sum += value;
          darkest = Math.min(darkest, value);
          count++;
        }
      }
      light.push(count > (FINE * FINE) / 2 ? (sum / count) * (1 - lines) + darkest * lines : null);
    }
  }

  // Stretch the contrast, partly evenly and partly by rank, so all seven shades are used.
  const sorted = light.filter((v) => v !== null).sort((a, b) => a - b);
  if (!sorted.length) return light.map(() => -1);
  const low = sorted[Math.floor(sorted.length * 0.02)];
  const high = sorted[Math.floor(sorted.length * 0.98)];
  return light.map((v) => {
    if (v === null) return -1;
    const even = Math.max(0, Math.min(1, (v - low) / (high - low || 1)));
    const rank = sorted.findIndex((s) => s >= v) / sorted.length;
    return Math.min(6, Math.floor((even * flat + rank * (1 - flat)) * 7));
  });
}
