// Pure functions that turn GitHub data into the numbers on the cards.

/** Longest and current run of days with contributions. `days`: [{date, count, level}], oldest first. */
export function streaks(days) {
  let longest = { length: 0, start: -1, end: -1 };
  let run = 0;
  days.forEach((day, i) => {
    run = day.count > 0 ? run + 1 : 0;
    if (run > longest.length) longest = { length: run, start: i - run + 1, end: i };
  });
  // Today may still be empty, so a run that reached yesterday is still alive.
  let end = days.length - 1;
  if (end >= 0 && days[end].count === 0) end--;
  let start = end;
  while (start >= 0 && days[start].count > 0) start--;
  const length = Math.max(0, end - start);
  const current = length ? { length, start: start + 1, end } : { length: 0, start: -1, end: -1 };
  return { longest, current, total: days.reduce((sum, d) => sum + d.count, 0) };
}

/** Split 100 squares between languages (largest remainder). Beyond `max` names they become "Other". */
export function languageSquares(languages, max = 6) {
  const sorted = languages.filter((l) => l.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  const total = sorted.reduce((sum, l) => sum + l.bytes, 0);
  if (!total) return [];
  const shown = sorted.length > max ? sorted.slice(0, max - 1) : sorted;
  const rest = total - shown.reduce((sum, l) => sum + l.bytes, 0);
  const parts = shown.map((l) => ({ name: l.name, exact: (l.bytes / total) * 100 }));
  if (rest > 0) parts.push({ name: 'Other', exact: (rest / total) * 100 });
  for (const p of parts) p.squares = Math.floor(p.exact);
  const missing = 100 - parts.reduce((sum, p) => sum + p.squares, 0);
  [...parts]
    .sort((a, b) => b.exact - b.squares - (a.exact - a.squares))
    .slice(0, missing)
    .forEach((p) => p.squares++);
  return parts;
}

/** Height of a stats tower: 0 stays empty, 1 is one block, 10,000 or more fills it. */
export function towerBlocks(value, max = 10) {
  if (value <= 0) return 0;
  return Math.min(max, 1 + Math.round((Math.log10(value) / 4) * (max - 1)));
}

/** Small seeded random generator, so the same profile always renders the same squares. */
export function random(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Obviously fake numbers for previews. Every card that uses them is labelled "Sample data". */
export function sampleData() {
  const rnd = random('sample');
  const first = Date.UTC(2025, 0, 5); // a Sunday
  const days = Array.from({ length: 53 * 7 - 3 }, (_, i) => {
    const inStreak = i >= 200 && i < 223;
    const count = inStreak || rnd() > 0.45 ? 1 + Math.floor(rnd() ** 2 * 12) : 0;
    const level = count === 0 ? 0 : Math.min(4, 1 + Math.floor(count / 3));
    return { date: new Date(first + i * 864e5).toISOString().slice(0, 10), count, level };
  });
  for (const gap of [199, 223]) days[gap] = { ...days[gap], count: 0, level: 0 };
  return {
    sample: true,
    stats: { commits: 640, pullRequests: 48, issues: 21, stars: 130, repos: 24 },
    languages: [
      ['TypeScript', 42], ['Python', 23], ['JavaScript', 15], ['CSS', 9], ['HTML', 6], ['Shell', 3], ['Go', 2],
    ].map(([name, bytes]) => ({ name, bytes })),
    days,
  };
}
