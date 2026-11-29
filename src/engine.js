// Evident's evidence engine: pure functions, no Forge imports, fully unit-tested.
// Input: normalized Jira issues. Output: a traceability matrix, findings and a verdict.

/** @typedef {'requirement'|'test'|'risk'|'defect'|'other'} Kind */
/**
 * @typedef {Object} Issue
 * @property {string} key
 * @property {string} summary
 * @property {Kind} kind
 * @property {string} status
 * @property {boolean} done
 * @property {string|null} doneAt          ISO time the issue last entered a done status
 * @property {{id:string,name:string}|null} doneBy  who moved it to done
 * @property {{id:string,name:string}|null} assignee
 * @property {string[]} fixVersions
 * @property {string[]} links              keys of linked issues (any link type, either direction)
 * @property {{at:string, by:{id:string,name:string}|null, field:string}[]} edits  content edits (summary/description)
 */

export const KIND_WORDS = {
  requirement: ['requirement', 'req', 'user requirement', 'software requirement', 'design input'],
  test: ['test', 'test case', 'verification', 'validation'],
  risk: ['risk', 'hazard', 'hazardous situation'],
  defect: ['bug', 'defect', 'anomaly', 'problem report', 'capa'],
};

/** Classify by issue type name first, then by label. */
export function classify(typeName = '', labels = []) {
  const t = typeName.trim().toLowerCase();
  for (const [kind, words] of Object.entries(KIND_WORDS)) if (words.includes(t)) return kind;
  const ls = labels.map((l) => l.toLowerCase());
  for (const [kind, words] of Object.entries(KIND_WORDS)) if (ls.some((l) => words.includes(l))) return kind;
  return 'other';
}

export const RULES = {
  NO_TEST: { severity: 'high', title: 'No verification', fix: 'Link a test that verifies this requirement.' },
  TEST_NOT_PASSED: { severity: 'high', title: 'Verification not passed', fix: 'Run the linked test and move it to Done when it passes.' },
  STALE: { severity: 'high', title: 'Changed after verification', fix: 'The requirement was edited after its test passed. Re-run the test.' },
  SELF_VERIFIED: { severity: 'medium', title: 'Not independently verified', fix: 'Have someone other than the implementer pass the test.' },
  OPEN_DEFECT: { severity: 'high', title: 'Open defect', fix: 'Resolve the linked defect or record why it is acceptable.' },
  UNMITIGATED: { severity: 'high', title: 'Risk without a control', fix: 'Link the requirement that controls this risk.' },
  CONTROL_UNVERIFIED: { severity: 'medium', title: 'Risk control not verified', fix: 'Verify every requirement that controls this risk.' },
};

const SEV_ORDER = { high: 0, medium: 1 };

/**
 * Build the evidence for one release.
 * @param {Issue[]} all every issue we know about (release issues plus anything linked to them)
 * @param {string|null} version fix version name; null = every requirement
 */
export function assess(all, version = null) {
  const byKey = new Map(all.map((i) => [i.key, i]));
  const linked = (i, kind) => i.links.map((k) => byKey.get(k)).filter((x) => x && x.kind === kind);
  const inRelease = (i) => version === null || i.fixVersions.includes(version);

  const reqs = all.filter((i) => i.kind === 'requirement' && inRelease(i));
  const reqKeys = new Set(reqs.map((r) => r.key));
  const findings = [];
  const add = (code, issue, extra = {}) => findings.push({ code, ...RULES[code], key: issue.key, summary: issue.summary, ...extra });

  const rows = reqs.map((r) => {
    const tests = linked(r, 'test');
    const passed = tests.filter((t) => t.done);
    const defects = linked(r, 'defect').filter((d) => !d.done);
    const risks = linked(r, 'risk');
    const issues = [];

    if (!tests.length) issues.push('NO_TEST');
    else if (!passed.length) issues.push('TEST_NOT_PASSED');
    else {
      const lastPass = passed.map((t) => t.doneAt).filter(Boolean).sort().at(-1);
      const later = lastPass && r.edits.filter((e) => e.at > lastPass).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
      if (later) issues.push('STALE');
      const implementer = r.assignee?.id;
      if (implementer && passed.every((t) => t.doneBy?.id === implementer)) issues.push('SELF_VERIFIED');
    }
    if (defects.length) issues.push('OPEN_DEFECT');

    for (const code of issues) {
      const extra = {};
      if (code === 'OPEN_DEFECT') extra.related = defects.map((d) => d.key);
      if (code === 'TEST_NOT_PASSED') extra.related = tests.map((t) => t.key);
      if (code === 'STALE') {
        const lastPass = passed.map((t) => t.doneAt).sort().at(-1);
        const e = r.edits.filter((x) => x.at > lastPass).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
        const sameDay = e.at.slice(0, 10) === lastPass.slice(0, 10);
        const sameMinute = e.at.slice(0, 16) === lastPass.slice(0, 16);
        const when = (iso) => (sameDay ? `${iso.slice(0, 10)} ${iso.slice(11, sameMinute ? 19 : 16)} UTC` : iso.slice(0, 10));
        extra.detail = `Edited ${when(e.at)}${e.by ? ` by ${e.by.name}` : ''}, after the last pass on ${when(lastPass)}.`;
        extra.related = passed.map((t) => t.key);
      }
      add(code, r, extra);
    }

    const verified = !issues.some((c) => RULES[c].severity === 'high');
    return {
      key: r.key,
      summary: r.summary,
      status: r.status,
      tests: tests.map((t) => ({ key: t.key, summary: t.summary, status: t.status, passed: t.done })),
      risks: risks.map((k) => ({ key: k.key, summary: k.summary })),
      defects: defects.map((d) => ({ key: d.key, summary: d.summary, status: d.status })),
      issues,
      verified,
    };
  });

  // Risks that touch this release: linked to a release requirement, or in the release themselves.
  const risks = all.filter((k) => k.kind === 'risk' && (inRelease(k) || k.links.some((l) => reqKeys.has(l))));
  const rowByKey = new Map(rows.map((r) => [r.key, r]));
  const riskRows = risks.map((k) => {
    const controls = linked(k, 'requirement');
    const issues = [];
    if (!controls.length) issues.push('UNMITIGATED');
    else if (controls.some((c) => !(rowByKey.get(c.key)?.verified ?? false))) issues.push('CONTROL_UNVERIFIED');
    for (const code of issues) add(code, k, code === 'CONTROL_UNVERIFIED' ? { related: controls.filter((c) => !rowByKey.get(c.key)?.verified).map((c) => c.key) } : {});
    return { key: k.key, summary: k.summary, controls: controls.map((c) => c.key), issues, controlled: !issues.length };
  });

  findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || a.key.localeCompare(b.key, undefined, { numeric: true }));
  const verifiedCount = rows.filter((r) => r.verified).length;
  const high = findings.filter((f) => f.severity === 'high').length;
  return {
    version,
    totals: {
      requirements: rows.length,
      verified: verifiedCount,
      tests: new Set(rows.flatMap((r) => r.tests.map((t) => t.key))).size,
      risks: riskRows.length,
      controlled: riskRows.filter((r) => r.controlled).length,
      high,
      medium: findings.length - high,
    },
    score: rows.length ? Math.round((verifiedCount / rows.length) * 100) : 0,
    ready: rows.length > 0 && high === 0,
    rows,
    riskRows,
    findings,
  };
}

/** One-paragraph plain-English verdict, used by the UI, the report and the Rovo agent. */
export function verdict(a) {
  const t = a.totals;
  const name = a.version ? `Release ${a.version}` : 'This project';
  if (!t.requirements) return `${name} has no requirements yet. Label issues "requirement", "test" and "risk" (or use those issue types) and link them.`;
  if (a.ready) return `${name} is audit-ready: all ${t.requirements} requirements are verified and all ${t.risks} risks have verified controls.${t.medium ? ` ${t.medium} lower-severity note${t.medium === 1 ? '' : 's'} to review.` : ''}`;
  const top = Object.entries(a.findings.filter((f) => f.severity === 'high').reduce((m, f) => ((m[f.title] = (m[f.title] || 0) + 1), m), {}))
    .map(([title, n]) => `${n} × ${title.toLowerCase()}`)
    .join(', ');
  return `${name} is not audit-ready: ${t.verified} of ${t.requirements} requirements are verified (${a.score}%). Blocking: ${top}.`;
}

/** Trace chain for one issue (issue panel + Rovo "trace" action). */
export function trace(all, key) {
  const byKey = new Map(all.map((i) => [i.key, i]));
  const me = byKey.get(key);
  if (!me) return null;
  const a = assess(all, null);
  const row = a.rows.find((r) => r.key === key);
  const riskRow = a.riskRows.find((r) => r.key === key);
  const nb = (kind) => me.links.map((k) => byKey.get(k)).filter((x) => x && x.kind === kind).map((x) => ({ key: x.key, summary: x.summary, status: x.status, done: x.done }));
  return {
    key,
    summary: me.summary,
    kind: me.kind,
    status: me.status,
    requirements: nb('requirement'),
    tests: nb('test'),
    risks: nb('risk'),
    defects: nb('defect'),
    findings: a.findings.filter((f) => f.key === key || (f.related || []).includes(key)),
    verified: row ? row.verified : riskRow ? riskRow.controlled : null,
  };
}
