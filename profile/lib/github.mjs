// Reads public profile data from the GitHub GraphQL API.
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

const PROFILE = `query($login: String!) {
  user(login: $login) {
    avatarUrl(size: 460)
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      contributionYears
      contributionCalendar { weeks { contributionDays { date contributionCount contributionLevel } } }
    }
  }
}`;

const REPOS = `query($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        name isFork stargazerCount
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
      }
    }
  }
}`;

export function graphql(token, url = 'https://api.github.com/graphql') {
  return async (query, variables) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        authorization: `bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'profile-cards',
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new Error(`GitHub API answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    if (body.errors?.length) throw new Error(`GitHub API: ${body.errors.map((e) => e.message).join('; ')}`);
    return body.data;
  };
}

export async function readProfile(login, query) {
  const { user } = await query(PROFILE, { login });
  if (!user) throw new Error(`GitHub user "${login}" was not found`);

  // The API reports commits at most one year at a time.
  const years = user.contributionsCollection.contributionYears;
  let commits = 0;
  if (years.length) {
    const fields = years.map((y) =>
      `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { totalCommitContributions }`);
    const all = await query(`query($login: String!) { user(login: $login) { ${fields.join('\n')} } }`, { login });
    commits = Object.values(all.user).reduce((sum, y) => sum + y.totalCommitContributions, 0);
  }

  const repos = [];
  let total = 0;
  let after = null;
  do {
    const page = (await query(REPOS, { login, after })).user.repositories;
    repos.push(...page.nodes);
    total = page.totalCount;
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);

  // Forks are other people's code, and this profile repo would only count its own card scripts.
  const bytes = new Map();
  for (const repo of repos) {
    if (repo.isFork || repo.name.toLowerCase() === login.toLowerCase()) continue;
    for (const { size, node } of repo.languages.edges) bytes.set(node.name, (bytes.get(node.name) ?? 0) + size);
  }

  return {
    avatarUrl: user.avatarUrl,
    followers: user.followers.totalCount,
    stats: {
      commits,
      pullRequests: user.pullRequests.totalCount,
      issues: user.issues.totalCount,
      stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
      repos: total,
    },
    languages: [...bytes].map(([name, size]) => ({ name, bytes: size })),
    days: user.contributionsCollection.contributionCalendar.weeks
      .flatMap((w) => w.contributionDays)
      .map((d) => ({ date: d.date, count: d.contributionCount, level: LEVELS.indexOf(d.contributionLevel) })),
  };
}
