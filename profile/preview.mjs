// Writes profile/preview.html: the README in light and dark at GitHub's width, in one self-contained file.
import { readFile, writeFile } from 'node:fs/promises';

const here = (path) => new URL(path, import.meta.url);
const readme = await readFile(here('../README.md'), 'utf8');

async function inTheme(theme) {
  let html = readme.replace(/<source[^>]*>/g, '').replaceAll('-light.svg', `-${theme}.svg`);
  for (const [, file] of [...html.matchAll(/src="profile\/(cards\/[^"]+)"/g)]) {
    const svg = await readFile(here(file));
    html = html.replace(`src="profile/${file}"`, `src="data:image/svg+xml;base64,${svg.toString('base64')}"`);
  }
  return `<section class="${theme}"><h2>${theme}</h2><article>${html}</article></section>`;
}

await writeFile(here('preview.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile README preview</title>
<style>
body{margin:0;font:16px/1.5 system-ui,sans-serif}
section{padding:24px 16px}
.light{background:#fff;color:#1f2328}.dark{background:#0d1117;color:#f0f6fc}
h2{max-width:846px;margin:0 auto 16px;font-size:14px;font-weight:600;text-transform:capitalize}
article{max-width:846px;margin:auto}
p{margin:0 0 16px}img{max-width:100%;vertical-align:middle}
</style></head><body>${await inTheme('dark')}${await inTheme('light')}</body></html>
`);
console.log('Wrote profile/preview.html');
