// Jira + Confluence access. Everything that talks to Atlassian lives here.
import * as forgeApi from '@forge/api';

const api = forgeApi.default?.asUser ? forgeApi.default : forgeApi;
const { route } = forgeApi.route ? forgeApi : forgeApi.default;
import { classify } from './engine.js';
import { SAMPLE, SAMPLE_VERSION, LABEL } from './sample.js';

const FIELDS = ['summary', 'status', 'issuetype', 'labels', 'assignee', 'fixVersions', 'issuelinks'];
const RELEASE_LABEL = /^release[-_:]/i;

async function json(res, what) {
  if (res.ok) return res.status === 204 ? null : res.json();
  const body = await res.text();
  throw new Error(`${what} failed (${res.status}): ${body.slice(0, 300)}`);
}

// Who calls Atlassian: the signed-in user (UI) or the app (Rovo actions, after a permission check).
let ACTOR = 'user';
const who = () => (ACTOR === 'app' ? api.asApp() : api.asUser());
export async function asActor(actor, fn) {
  const prev = ACTOR;
  ACTOR = actor;
  try { return await fn(); } finally { ACTOR = prev; }
}

/**
 * Rovo actions: read Jira as the person asking, so they only ever see what they can already see.
 * If the platform can't act as the user here, fall back to the app after checking that this user
 * can browse the project (never trusting LLM-filled inputs for that).
 */
export async function asCaller(accountId, projectKey, fn) {
  try {
    return await asActor('user', fn);
  } catch (e) {
    if (!/asUser|user context|not supported|401|unauthor/i.test(String(e?.message))) throw e;
  }
  if (!accountId) throw new Error('No user in context.');
  const res = await api.asApp().requestJira(
    route`/rest/api/3/user/permission/search?accountId=${accountId}&permissions=BROWSE_PROJECTS&projectKey=${projectKey}&maxResults=1`,
    { headers: { Accept: 'application/json' } },
  );
  const users = await json(res, 'Permission check');
  if (!Array.isArray(users) || !users.some((u) => u.accountId === accountId)) throw new Error(`You don't have access to project ${projectKey}.`);
  return asActor('app', fn);
}

const user = (u) => (u ? { id: u.accountId, name: u.displayName } : null);

/** Normalize a Jira issue (search result with expanded changelog) for the engine. */
export function normalize(raw) {
  const f = raw.fields;
  const done = f.status?.statusCategory?.key === 'done';
  const histories = [...(raw.changelog?.histories || [])].sort((a, b) => (a.created < b.created ? -1 : 1));
  let doneAt = null;
  let doneBy = null;
  const edits = [];
  for (const h of histories) {
    for (const it of h.items || []) {
      if (it.field === 'status' && done && it.toString === f.status.name) {
        doneAt = new Date(h.created).toISOString();
        doneBy = user(h.author);
      }
      if (it.field === 'summary' || it.field === 'description') edits.push({ at: new Date(h.created).toISOString(), by: user(h.author), field: it.field });
    }
  }
  const labels = f.labels || [];
  return {
    key: raw.key,
    summary: f.summary,
    kind: classify(f.issuetype?.name, labels),
    status: f.status?.name || '',
    done,
    doneAt,
    doneBy,
    assignee: user(f.assignee),
    fixVersions: [...(f.fixVersions || []).map((v) => v.name), ...labels.filter((l) => RELEASE_LABEL.test(l))],
    links: (f.issuelinks || []).map((l) => (l.inwardIssue || l.outwardIssue)?.key).filter(Boolean),
    edits,
  };
}

async function search(jql, max = 1000) {
  const out = [];
  let nextPageToken;
  do {
    const res = await who().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql, fields: FIELDS, expand: 'changelog', maxResults: 100, nextPageToken }),
    });
    const page = await json(res, 'Jira search');
    out.push(...(page.issues || []));
    nextPageToken = page.nextPageToken;
  } while (nextPageToken && out.length < max);
  return out;
}

const quote = (s) => `"${String(s).replace(/["\\]/g, '\\$&')}"`;

/** Every issue in the project, plus linked issues from other projects. */
export async function loadProject(projectKey) {
  const raw = await search(`project = ${quote(projectKey)} ORDER BY key ASC`);
  const issues = raw.map(normalize);
  const have = new Set(issues.map((i) => i.key));
  const missing = [...new Set(issues.flatMap((i) => i.links))].filter((k) => !have.has(k));
  for (let i = 0; i < missing.length; i += 100) {
    const extra = await search(`key in (${missing.slice(i, i + 100).join(',')})`, 100);
    issues.push(...extra.map(normalize));
  }
  return issues;
}

/** Releases: fix versions (unreleased first), plus labels like release-2.4. */
export async function listReleases(projectKey, issues) {
  const res = await who().requestJira(route`/rest/api/3/project/${projectKey}/versions`, { headers: { Accept: 'application/json' } });
  const versions = res.ok ? await res.json() : [];
  const names = [
    ...versions.filter((v) => !v.archived).sort((a, b) => Number(a.released) - Number(b.released)).map((v) => v.name),
  ];
  for (const i of issues || []) for (const v of i.fixVersions) if (!names.includes(v)) names.push(v);
  return names;
}

// ------------------------------------------------------------------ sample release
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

export async function loadSample(projectKey) {
  const asUser = who();
  const projRes = await asUser.requestJira(route`/rest/api/3/project/${projectKey}`, { headers: { Accept: 'application/json' } });
  const project = await json(projRes, 'Read project');
  const types = (project.issueTypes || []).filter((t) => !t.subtask && t.name.toLowerCase() !== 'epic');
  const pick = (...names) => types.find((t) => names.includes(t.name.toLowerCase())) || types[0];
  const typeFor = {
    requirement: pick('requirement', 'story', 'task'),
    test: pick('test', 'task'),
    risk: pick('risk', 'task'),
    defect: pick('bug', 'task'),
  };

  // Release: a fix version when the project supports it, otherwise a release label.
  let fixVersion = null;
  const vres = await asUser.requestJira(route`/rest/api/3/version`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ name: SAMPLE_VERSION, projectId: Number(project.id), description: 'Sample regulated release loaded by Evident' }),
  });
  if (vres.ok) fixVersion = await vres.json();
  else {
    const list = await asUser.requestJira(route`/rest/api/3/project/${projectKey}/versions`, { headers: { Accept: 'application/json' } });
    if (list.ok) fixVersion = (await list.json()).find((v) => v.name === SAMPLE_VERSION) || null;
  }
  const releaseLabel = 'release-' + SAMPLE_VERSION.toLowerCase().replace(/[^a-z0-9.]+/g, '-');

  const build = (s, withVersion) => ({
    fields: {
      project: { id: project.id },
      issuetype: { id: typeFor[s.kind].id },
      summary: s.summary,
      description: adf(s.description || s.summary),
      labels: [LABEL[s.kind], 'evident-sample', ...(withVersion ? [] : [releaseLabel])],
      ...(withVersion && fixVersion ? { fixVersions: [{ id: fixVersion.id }] } : {}),
    },
  });
  const create = async (withVersion) =>
    asUser.requestJira(route`/rest/api/3/issue/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ issueUpdates: SAMPLE.map((s) => build(s, withVersion)) }),
    });
  let res = await create(!!fixVersion);
  let created = await res.json();
  if (!res.ok || created.errors?.length) {
    // Usually: the fix version field is not on this project's create screen. Fall back to a label.
    res = await create(false);
    created = await json(res, 'Create sample issues');
    if (created.errors?.length) throw new Error('Create sample issues failed: ' + JSON.stringify(created.errors[0]).slice(0, 300));
  }
  const keyOf = Object.fromEntries(SAMPLE.map((s, i) => [s.ref, created.issues[i].key]));

  // Links (use "Relates": it exists on every site)
  const ltRes = await asUser.requestJira(route`/rest/api/3/issueLinkType`, { headers: { Accept: 'application/json' } });
  const linkTypes = (await json(ltRes, 'Read link types')).issueLinkTypes || [];
  const lt = linkTypes.find((t) => t.name === 'Relates') || linkTypes[0];
  const pairs = SAMPLE.flatMap((s) => (s.links || []).map((r) => [s.ref, r]));
  for (let i = 0; i < pairs.length; i += 6) {
    await Promise.all(
      pairs.slice(i, i + 6).map(([a, b]) =>
        asUser.requestJira(route`/rest/api/3/issueLink`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: { name: lt.name }, inwardIssue: { key: keyOf[a] }, outwardIssue: { key: keyOf[b] } }),
        }),
      ),
    );
  }

  // Pass the tests that passed, then make the post-verification edit that Evident should catch.
  const passIt = async (key) => {
    const tr = await json(await asUser.requestJira(route`/rest/api/3/issue/${key}/transitions`, { headers: { Accept: 'application/json' } }), 'Read transitions');
    const t = (tr.transitions || []).find((x) => x.to?.statusCategory?.key === 'done');
    if (t) await asUser.requestJira(route`/rest/api/3/issue/${key}/transitions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transition: { id: t.id } }) });
  };
  await Promise.all(SAMPLE.filter((s) => s.pass).map((s) => passIt(keyOf[s.ref])));
  await new Promise((r) => setTimeout(r, 1200));
  for (const s of SAMPLE.filter((x) => x.editAfterPass)) {
    await asUser.requestJira(route`/rest/api/3/issue/${keyOf[s.ref]}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { description: adf(s.editAfterPass) } }),
    });
  }
  return { release: fixVersion ? SAMPLE_VERSION : releaseLabel, created: SAMPLE.length };
}

// ------------------------------------------------------------------ Confluence
export async function listSpaces() {
  const res = await who().requestConfluence(route`/wiki/api/v2/spaces?type=global&status=current&limit=50`, { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map((s) => ({ id: s.id, key: s.key, name: s.name }));
}

export async function publishPage(spaceId, title, storageHtml) {
  const res = await who().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ spaceId, status: 'current', title, body: { representation: 'storage', value: storageHtml } }),
  });
  const page = await json(res, 'Create Confluence page');
  return { id: page.id, url: page._links?.base ? page._links.base + page._links.webui : page._links?.webui };
}
