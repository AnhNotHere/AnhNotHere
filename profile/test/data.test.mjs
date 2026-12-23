import assert from 'node:assert/strict';
import test from 'node:test';
import { languageSquares, sampleData, streaks, towerBlocks } from '../lib/data.mjs';
import { readProfile } from '../lib/github.mjs';

const days = (counts) => counts.map((count, i) => ({ date: `d${i}`, count, level: count ? 1 : 0 }));

test('streaks: longest, current and total', () => {
  const s = streaks(days([1, 1, 1, 0, 2, 2]));
  assert.deepEqual(s.longest, { length: 3, start: 0, end: 2 });
  assert.deepEqual(s.current, { length: 2, start: 4, end: 5 });
  assert.equal(s.total, 7);
});
test('streaks: an empty today keeps the streak, an empty yesterday ends it', () => {
  assert.equal(streaks(days([1, 1, 0])).current.length, 2);
  assert.equal(streaks(days([1, 1, 0, 0])).current.length, 0);
});
test('streaks: no contributions at all, one full run, no days', () => {
  assert.equal(streaks(days([0, 0])).longest.length, 0);
  assert.equal(streaks(days([1, 1, 1])).current.length, 3);
  assert.equal(streaks([]).current.length, 0);
});
test('languages always fill exactly 100 squares', () => {
  const l = languageSquares([1, 1, 1].map((bytes, i) => ({ name: `L${i}`, bytes })));
  assert.equal(l.reduce((s, x) => s + x.squares, 0), 100);
  const many = languageSquares(sampleData().languages);
  assert.equal(many.length, 6);
  assert.equal(many.at(-1).name, 'Other');
  assert.equal(many.reduce((s, x) => s + x.squares, 0), 100);
  assert.deepEqual(languageSquares([]), []);
});
test('towers use a log scale and keep small numbers visible', () => {
  assert.deepEqual([0, 1, 100, 10000, 1e6].map((n) => towerBlocks(n)), [0, 1, 6, 10, 10]);
});

test('readProfile sums years, follows pages, skips forks and the profile repo', async () => {
  const repo = (name, stars, lang, size, isFork = false) =>
    ({ name, isFork, stargazerCount: stars, languages: { edges: [{ size, node: { name: lang } }] } });
  const query = async (q, v) => {
    if (q.includes('avatarUrl')) return { user: {
      avatarUrl: 'x', followers: { totalCount: 3 }, pullRequests: { totalCount: 4 }, issues: { totalCount: 5 },
      contributionsCollection: { contributionYears: [2026, 2025], contributionCalendar: { weeks: [
        { contributionDays: [{ date: '2026-01-01', contributionCount: 2, contributionLevel: 'SECOND_QUARTILE' }] }] } } } };
    if (q.includes('y2026')) return { user: { y2026: { totalCommitContributions: 10 }, y2025: { totalCommitContributions: 7 } } };
    return { user: { repositories: v.after
      ? { totalCount: 4, pageInfo: { hasNextPage: false }, nodes: [repo('b', 2, 'Python', 50), repo('Me', 0, 'JavaScript', 999)] }
      : { totalCount: 4, pageInfo: { hasNextPage: true, endCursor: 'c' }, nodes: [repo('a', 1, 'Python', 50), repo('f', 0, 'C', 999, true)] } } };
  };
  const p = await readProfile('me', query);
  assert.deepEqual(p.stats, { commits: 17, pullRequests: 4, issues: 5, stars: 3, repos: 4 });
  assert.deepEqual(p.languages, [{ name: 'Python', bytes: 100 }]);
  assert.deepEqual(p.days, [{ date: '2026-01-01', count: 2, level: 2 }]);
});
