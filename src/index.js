// Forge entry points: the Custom UI resolver and the Rovo actions (also exposed over MCP).
import * as resolverPkg from '@forge/resolver';

// Forge bundles CommonJS packages; pick the class whichever way it is exported.
const Resolver = resolverPkg.default?.default || resolverPkg.default || resolverPkg;
import { assess, verdict, trace } from './engine.js';
import { loadProject, listReleases, loadSample, listSpaces, publishPage, asCaller } from './jira.js';
import { reportHtml, reportTitle } from './report.js';

const resolver = new Resolver();

async function overview(projectKey, version) {
  const issues = await loadProject(projectKey);
  const releases = await listReleases(projectKey, issues);
  const v = version && releases.includes(version) ? version : releases[0] ?? null;
  const a = assess(issues, v);
  return { releases, assessment: a, verdict: verdict(a), counted: issues.length };
}

resolver.define('overview', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  return overview(projectKey, payload.version);
});

resolver.define('trace', async ({ payload, context }) => {
  const issueKey = payload.issueKey || context.extension?.issue?.key;
  const projectKey = issueKey.split('-')[0];
  const issues = await loadProject(projectKey);
  return trace(issues, issueKey);
});

resolver.define('loadSample', async ({ payload, context }) => loadSample(payload.projectKey || context.extension?.project?.key));
resolver.define('spaces', async () => listSpaces());

resolver.define('publish', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  const { assessment } = await overview(projectKey, payload.version);
  const html = reportHtml(assessment, { projectKey, siteUrl: payload.siteUrl || '' });
  return publishPage(payload.spaceId, reportTitle(assessment, projectKey), html);
});

export const handler = resolver.getDefinitions();

// ------------------------------------------------------------------ Rovo actions
const callerId = (payload, context) => context?.principal?.accountId || context?.accountId || payload?.context?.accountId;
const keyFrom = (payload, name) => (payload[name] || payload.context?.jira?.[name] || '').toString().trim().toUpperCase();

function brief(a) {
  return {
    verdict: verdict(a),
    release: a.version,
    readinessScore: a.score,
    auditReady: a.ready,
    totals: a.totals,
    blocking: a.findings.filter((f) => f.severity === 'high').map((f) => ({ issue: f.key, summary: f.summary, finding: f.title, detail: f.detail, related: f.related, fix: f.fix })),
    review: a.findings.filter((f) => f.severity !== 'high').map((f) => ({ issue: f.key, finding: f.title, fix: f.fix })),
  };
}

export async function releaseReadiness(payload, context) {
  const projectKey = keyFrom(payload, 'projectKey');
  if (!projectKey) return 'Tell me which Jira project (its key, like DW) to check.';
  return asCaller(callerId(payload, context), projectKey, async () => {
    const { assessment, releases } = await overview(projectKey, payload.release);
    return { ...brief(assessment), otherReleases: releases.filter((r) => r !== assessment.version) };
  });
}

export async function traceIssue(payload, context) {
  const issueKey = keyFrom(payload, 'issueKey');
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(issueKey)) return 'Tell me the issue key to trace, like DW-5.';
  const projectKey = issueKey.split('-')[0];
  return asCaller(callerId(payload, context), projectKey, async () => trace(await loadProject(projectKey), issueKey) || `I couldn't find ${issueKey}.`);
}

export async function findGaps(payload, context) {
  const r = await releaseReadiness(payload, context);
  if (typeof r === 'string') return r;
  const kind = (payload.findingType || '').toLowerCase();
  const all = [...r.blocking, ...r.review];
  return { release: r.release, verdict: r.verdict, gaps: kind ? all.filter((f) => f.finding.toLowerCase().includes(kind)) : all };
}
