// Pulls live numbers from the GitHub GraphQL API and writes profile/data.json.
// Needs GITHUB_TOKEN (the Actions token is enough). Without a token it keeps the old data.json.
import { readFile, writeFile } from 'node:fs/promises';

const here = new URL('.', import.meta.url);
const config = JSON.parse(await readFile(new URL('config.json', here), 'utf8'));
// PROFILE_TOKEN (a personal token saved as a repo secret) is optional and sees a little more;
// the built-in Actions token is enough for public data.
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log('fetch: no GITHUB_TOKEN, keeping existing data.json');
  process.exit(0);
}

// GraphQL can answer with part of the data plus errors (a field the token may not read).
// Keep whatever came back, report the rest, and never fail the workflow over it.
async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.errors) for (const e of json.errors) console.log(`fetch: warning: ${e.path?.join('.') || ''} ${e.message}`);
  if (!res.ok) console.log(`fetch: HTTP ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  return json.data || null;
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

const old = JSON.parse(await readFile(new URL('data.json', here), 'utf8').catch(() => '{}'));
if (!data?.user) {
  console.log('fetch: no user data came back, keeping existing data.json');
  process.exit(0);
}
const u = data.user;
const repos = u.repositories?.nodes || [];
const langBytes = {};
const langColor = {};
for (const r of repos) {
  for (const e of r.languages?.edges || []) {
    langBytes[e.node.name] = (langBytes[e.node.name] || 0) + e.size;
    langColor[e.node.name] = e.node.color;
  }
}
const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const cc = u.contributionsCollection;
const days = (cc?.contributionCalendar.weeks || [])
  .flatMap((w) => w.contributionDays)
  .map((d) => ({ date: d.date, count: d.contributionCount, level: levels[d.contributionLevel] ?? 0 }));

const out = {
  updatedAt: new Date().toISOString(),
  sample: false, // set below
  stats: {
    commits: cc ? cc.totalCommitContributions + cc.restrictedContributionsCount : old.stats?.commits ?? null,
    prs: u.pullRequests?.totalCount ?? old.stats?.prs ?? null,
    issues: u.issues?.totalCount ?? old.stats?.issues ?? null,
    stars: u.repositories ? repos.reduce((s, r) => s + r.stargazerCount, 0) : old.stats?.stars ?? null,
    repos: u.repositories?.totalCount ?? old.stats?.repos ?? null,
  },
  languages: Object.keys(langBytes).length
    ? {
        unit: 'bytes',
        items: Object.entries(langBytes)
          .sort((a, b) => b[1] - a[1])
          .map(([name, value]) => ({ name, value, color: langColor[name] })),
      }
    : old.languages,
  calendar: cc ? { total: cc.contributionCalendar.totalContributions, days } : old.calendar,
  projects: config.projects.map((p, i) => {
    const r = data[`p${i}`];
    if (!r) return old.projects?.[i] ?? null;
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

out.sample = Object.values(out.stats).some((v) => v == null) || out.languages?.unit !== 'bytes';
await writeFile(new URL('data.json', here), JSON.stringify(out, null, 2) + '\n');
console.log(`fetch: ok — ${JSON.stringify(out.stats)}, ${out.calendar?.total} contributions in the last year`);
