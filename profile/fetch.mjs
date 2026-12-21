// Pulls live numbers from the GitHub GraphQL API and writes profile/data.json.
// Needs GITHUB_TOKEN (the Actions token is enough). Without a token it keeps the old data.json.
import { readFile, writeFile } from 'node:fs/promises';

const here = new URL('.', import.meta.url);
const config = JSON.parse(await readFile(new URL('config.json', here), 'utf8'));
const previous = JSON.parse(await readFile(new URL('data.json', here), 'utf8').catch(() => '{}'));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log('fetch: no GITHUB_TOKEN, keeping existing data.json');
  process.exit(0);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || !json.data?.user) throw new Error(JSON.stringify(json.errors || json));
  // A project repo that is private, renamed or deleted only nulls its own field: warn and keep going.
  for (const e of json.errors || []) console.warn(`fetch: warning: ${e.message}`);
  return json.data;
}

const projectFields = config.projects
  .map((p, i) => {
    const [owner, name] = p.repo.split('/');
    return `p${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
      nameWithOwner description url stargazerCount forkCount
      primaryLanguage { name color }
    }`;
  })
  .join('\n');

const data = await gql(
  `query($login: String!) {
    user(login: $login) {
      name
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        totalCount
        nodes {
          name stargazerCount forkCount
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
        }
      }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
    ${projectFields}
  }`,
  { login: config.login },
);

const u = data.user;
const repos = u.repositories.nodes;
const langBytes = {};
const langColor = {};
for (const r of repos) {
  for (const e of r.languages.edges) {
    langBytes[e.node.name] = (langBytes[e.node.name] || 0) + e.size;
    langColor[e.node.name] = e.node.color;
  }
}
const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const days = u.contributionsCollection.contributionCalendar.weeks
  .flatMap((w) => w.contributionDays)
  .map((d) => ({ date: d.date, count: d.contributionCount, level: levels[d.contributionLevel] ?? 0 }));

const out = {
  updatedAt: new Date().toISOString(),
  sample: false,
  stats: {
    commits: u.contributionsCollection.totalCommitContributions + u.contributionsCollection.restrictedContributionsCount,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    stars: repos.reduce((s, r) => s + r.stargazerCount, 0),
    repos: u.repositories.totalCount,
  },
  languages: {
    unit: 'bytes',
    items: Object.entries(langBytes)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value, color: langColor[name] })),
  },
  calendar: { total: u.contributionsCollection.contributionCalendar.totalContributions, days },
  projects: config.projects.map((p, i) => {
    const r = data[`p${i}`];
    if (!r) return previous.projects?.[i] ?? null; // keep the last known card for an unreachable repo
    return {
      repo: r.nameWithOwner,
      url: r.url,
      description: r.description || '',
      stars: r.stargazerCount,
      forks: r.forkCount,
      language: r.primaryLanguage?.name || null,
      languageColor: r.primaryLanguage?.color || null,
    };
  }),
};

await writeFile(new URL('data.json', here), JSON.stringify(out, null, 2) + '\n');
console.log(`fetch: ok — ${out.stats.repos} repos, ${out.calendar.total} contributions in the last year`);
