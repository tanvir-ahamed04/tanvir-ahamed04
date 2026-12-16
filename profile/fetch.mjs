import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub data fetch. Rendering will use clearly labelled sample data.');
  process.exit(0);
}

const config = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('./config.json', import.meta.url), 'utf8'));
const now = new Date();
const from = new Date(now);
from.setUTCFullYear(from.getUTCFullYear() - 1);
const query = `query Profile($login:String!, $from:DateTime!, $to:DateTime!) {
  user(login:$login) {
    login name url followers { totalCount }
    contributionsCollection(from:$from,to:$to) {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount color } } }
    }
    repositories(first:100, ownerAffiliations:OWNER, privacy:PUBLIC, orderBy:{field:UPDATED_AT,direction:DESC}) {
      totalCount nodes {
        name url description stargazerCount primaryLanguage { name color }
        languages(first:10, orderBy:{field:SIZE,direction:DESC}) { edges { size node { name color } } }
        defaultBranchRef { target { ... on Commit { history(first:1) { totalCount } } } }
      }
    }
    pullRequests(first:1) { totalCount }
    issues(first:1) { totalCount }
  }
}`;

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-card-builder' },
  body: JSON.stringify({ query, variables: { login: config.githubUsername, from: from.toISOString(), to: now.toISOString() } })
});
if (!response.ok) throw new Error(`GitHub API request failed: ${response.status} ${response.statusText}`);
const payload = await response.json();
if (payload.errors?.length) throw new Error(payload.errors.map(e => e.message).join('; '));
const user = payload.data?.user;
if (!user) throw new Error(`GitHub user not found: ${config.githubUsername}`);
const repos = user.repositories.nodes;
const languageSizes = new Map();
for (const repo of repos) for (const edge of repo.languages.edges) {
  const prior = languageSizes.get(edge.node.name) ?? { name: edge.node.name, color: edge.node.color, size: 0 };
  prior.size += edge.size;
  languageSizes.set(edge.node.name, prior);
}
const contributionDays = user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
const data = {
  fetchedAt: now.toISOString(),
  username: user.login,
  followers: user.followers.totalCount,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
    repos: user.repositories.totalCount
  },
  languages: [...languageSizes.values()].sort((a,b) => b.size-a.size),
  contributionCalendar: { totalContributions: user.contributionsCollection.contributionCalendar.totalContributions, days: contributionDays },
  repositories: repos.map(repo => ({ name: repo.name, url: repo.url, description: repo.description, stars: repo.stargazerCount, language: repo.primaryLanguage?.name ?? 'Other', languageColor: repo.primaryLanguage?.color ?? '#888888', commits: repo.defaultBranchRef?.target?.history?.totalCount ?? 0 }))
};
const out = new URL('./data/github.json', import.meta.url);
await mkdir(dirname(out.pathname), { recursive: true });
await writeFile(out, JSON.stringify(data, null, 2) + '\n');
console.log(`Saved public GitHub data for @${user.login} to profile/data/github.json`);
