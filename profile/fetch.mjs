// Saves your public GitHub data to profile/data/. Needs GITHUB_TOKEN; GitHub Actions provides one.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { graphql, readProfile } from './lib/github.mjs';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN, so nothing was fetched. The cards will use sample data.');
  process.exit(0);
}

const config = JSON.parse(await readFile(new URL('config.json', import.meta.url), 'utf8'));
const data = await readProfile(config.username, graphql(token, process.env.GITHUB_GRAPHQL_URL));
await mkdir(new URL('data/', import.meta.url), { recursive: true });
await writeFile(new URL('data/github.json', import.meta.url), JSON.stringify(data, null, 2));

// The GitHub avatar stands in for the header photo until there is a profile/avatar.jpg.
try {
  const res = await fetch(data.avatarUrl);
  if (!res.ok) throw new Error(`status ${res.status}`);
  await writeFile(new URL('data/avatar', import.meta.url), Buffer.from(await res.arrayBuffer()));
} catch (error) {
  console.warn(`Could not download the GitHub avatar: ${error.message}`);
}
console.log(`Fetched ${config.username}:`, data.stats);
