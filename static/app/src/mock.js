// Local preview only (dev.html): a fake Forge bridge backed by the real engine and sample data.
import { assess, verdict, trace } from '../../../src/engine.js';
import { SAMPLE, SAMPLE_VERSION } from '../../../src/sample.js';

const alice = { id: 'a', name: 'Alice Moreno' };
const bob = { id: 'b', name: 'Ben Okoro' };
let loaded = !new URLSearchParams(location.search).has('empty');

function issues() {
  if (!loaded) return [];
  const key = (ref) => `DW-${SAMPLE.findIndex((s) => s.ref === ref) + 1}`;
  const list = SAMPLE.map((s) => ({
    key: key(s.ref), summary: s.summary, kind: s.kind,
    status: s.pass ? 'Done' : s.kind === 'test' ? 'In Progress' : 'To Do', done: !!s.pass,
    doneAt: s.pass ? '2026-11-22T10:00:00.000Z' : null, doneBy: s.pass ? bob : null, assignee: s.kind === 'requirement' ? alice : null,
    fixVersions: [SAMPLE_VERSION], links: (s.links || []).map(key),
    edits: [{ at: '2026-11-20T10:00:00.000Z', by: alice, field: 'description' }, ...(s.editAfterPass ? [{ at: '2026-11-25T09:12:00.000Z', by: alice, field: 'description' }] : [])],
  }));
  for (const i of list) for (const k of i.links) { const o = list.find((x) => x.key === k); if (!o.links.includes(i.key)) o.links.push(i.key); }
  return list;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const module = new URLSearchParams(location.search).get('module') || 'evident-project';

window.__evidentMock = {
  view: {
    theme: { enable: async () => {} },
    getContext: async () => ({ moduleKey: module, siteUrl: 'https://example.atlassian.net', extension: { project: { key: 'DW' }, issue: { key: new URLSearchParams(location.search).get('issue') || 'DW-5' } } }),
  },
  router: { navigate: (u) => console.log('navigate', u), open: (u) => console.log('open', u) },
  invoke: async (name, p = {}) => {
    await wait(250);
    const all = issues();
    if (name === 'overview') { const a = assess(all, all.length ? p.version || SAMPLE_VERSION : null); return { releases: all.length ? [SAMPLE_VERSION] : [], assessment: a, verdict: verdict(a), counted: all.length }; }
    if (name === 'trace') return trace(all, p.issueKey);
    if (name === 'loadSample') { await wait(1500); loaded = true; return { release: SAMPLE_VERSION, created: SAMPLE.length }; }
    if (name === 'spaces') return [{ id: '1', key: 'QA', name: 'Quality & Regulatory' }];
    if (name === 'publish') { await wait(900); return { id: '9', url: 'https://example.atlassian.net/wiki/spaces/QA/pages/9' }; }
  },
};
