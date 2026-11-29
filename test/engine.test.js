import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess, classify, verdict, trace } from '../src/engine.js';
import { SAMPLE, SAMPLE_VERSION } from '../src/sample.js';

const alice = { id: 'a', name: 'Alice' };
const bob = { id: 'b', name: 'Bob' };

// Turn the sample into normalized issues the way the seeder + Jira would.
function sampleIssues() {
  const key = (ref) => `DW-${SAMPLE.findIndex((s) => s.ref === ref) + 1}`;
  const base = '2026-11-20T10:00:00.000Z';
  const pass = '2026-11-22T10:00:00.000Z';
  const edit = '2026-11-25T10:00:00.000Z';
  const issues = SAMPLE.map((s) => ({
    key: key(s.ref),
    summary: s.summary,
    kind: s.kind,
    status: s.pass || (s.kind === 'defect' && !s.open) ? 'Done' : 'To Do',
    done: !!s.pass,
    doneAt: s.pass ? pass : null,
    doneBy: s.pass ? bob : null,
    assignee: null,
    fixVersions: [SAMPLE_VERSION],
    links: (s.links || []).map(key),
    edits: [{ at: base, by: alice, field: 'description' }, ...(s.editAfterPass ? [{ at: edit, by: alice, field: 'description' }] : [])],
  }));
  // links are symmetric in Jira
  for (const i of issues) for (const k of i.links) { const o = issues.find((x) => x.key === k); if (!o.links.includes(i.key)) o.links.push(i.key); }
  return issues;
}

test('classify by issue type, then label', () => {
  assert.equal(classify('Requirement', []), 'requirement');
  assert.equal(classify('Story', ['Requirement']), 'requirement');
  assert.equal(classify('Task', ['test']), 'test');
  assert.equal(classify('Bug', []), 'defect');
  assert.equal(classify('Task', ['hazard']), 'risk');
  assert.equal(classify('Story', ['frontend']), 'other');
});

test('sample release fires every check exactly where planted', () => {
  const a = assess(sampleIssues(), SAMPLE_VERSION);
  const codes = (code) => a.findings.filter((f) => f.code === code).map((f) => f.key);
  assert.deepEqual(codes('NO_TEST'), ['DW-7']); // R7 audit log
  assert.deepEqual(codes('TEST_NOT_PASSED'), ['DW-4']); // R4 low glucose
  assert.deepEqual(codes('STALE'), ['DW-5']); // R5 stale data
  assert.deepEqual(codes('OPEN_DEFECT'), ['DW-8']); // R8 units
  assert.deepEqual(codes('UNMITIGATED'), ['DW-19']); // K4
  assert.deepEqual(codes('CONTROL_UNVERIFIED'), ['DW-18']); // K3
  assert.equal(a.totals.requirements, 8);
  assert.equal(a.totals.verified, 4); // R1 R2 R3 R6
  assert.equal(a.score, 50);
  assert.equal(a.ready, false);
  assert.equal(a.totals.risks, 4);
  assert.equal(a.totals.controlled, 2); // K1 K2
});

test('stale verification explains when and who', () => {
  const a = assess(sampleIssues(), SAMPLE_VERSION);
  const f = a.findings.find((x) => x.code === 'STALE');
  assert.match(f.detail, /Edited 2026-11-25 by Alice, after the last pass on 2026-11-22/);
});

test('self-verification needs a different person', () => {
  const issues = [
    { key: 'R-1', summary: 'r', kind: 'requirement', status: 'Done', done: true, doneAt: null, doneBy: null, assignee: alice, fixVersions: ['1'], links: ['T-1'], edits: [] },
    { key: 'T-1', summary: 't', kind: 'test', status: 'Done', done: true, doneAt: '2026-01-02T00:00:00Z', doneBy: alice, assignee: null, fixVersions: ['1'], links: ['R-1'], edits: [] },
  ];
  assert.deepEqual(assess(issues, '1').findings.map((f) => f.code), ['SELF_VERIFIED']);
  issues[1].doneBy = bob;
  const a = assess(issues, '1');
  assert.equal(a.findings.length, 0);
  assert.equal(a.ready, true);
  assert.match(verdict(a), /audit-ready: all 1 requirements are verified/);
});

test('verdict names the blockers', () => {
  const v = verdict(assess(sampleIssues(), SAMPLE_VERSION));
  assert.match(v, /not audit-ready: 4 of 8 requirements are verified \(50%\)/);
  assert.match(v, /1 × no verification/);
});

test('trace shows the chain and findings that touch an issue', () => {
  const issues = sampleIssues();
  const t = trace(issues, 'DW-4'); // R4 low glucose
  assert.equal(t.kind, 'requirement');
  assert.deepEqual(t.tests.map((x) => x.key), ['DW-12']);
  assert.deepEqual(t.risks.map((x) => x.key), ['DW-18']);
  assert.equal(t.verified, false);
  assert.ok(t.findings.some((f) => f.code === 'TEST_NOT_PASSED'));
});

test('empty project gets guidance, not a crash', () => {
  assert.match(verdict(assess([], 'x')), /has no requirements yet/);
});
