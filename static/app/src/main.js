import * as forge from '@forge/bridge';

// In local preview (dev.html) a mock bridge is injected; inside Jira we use the real one.
const bridge = window.__evidentMock || forge;
const { invoke, view, router } = bridge;

const $app = document.getElementById('app');
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const state = { ctx: null, data: null, tab: 'findings', version: null, busy: '', spaces: null, published: null, error: '' };

const KIND = { requirement: 'Requirement', test: 'Test', risk: 'Risk', defect: 'Defect', other: 'Issue' };
const key = (k) => `<button class="key" data-open="${h(k)}">${h(k)}</button>`;

function ring(score, ready) {
  const r = 34, c = 2 * Math.PI * r, off = c * (1 - score / 100);
  return `<svg class="ring ${ready ? 'ok' : score >= 75 ? 'warn' : 'bad'}" viewBox="0 0 80 80" role="img" aria-label="Readiness ${score}%">
    <circle cx="40" cy="40" r="${r}" class="track"/><circle cx="40" cy="40" r="${r}" class="bar" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 40 40)"/>
    <text x="40" y="44" text-anchor="middle">${score}%</text></svg>`;
}

// ------------------------------------------------------------------ project page
function projectView() {
  const d = state.data;
  if (!d) return '';
  const a = d.assessment;
  const t = a.totals;
  if (!t.requirements) return emptyView(d);
  const sel = `<label class="release"><span>Release</span><select id="release">${d.releases.map((r) => `<option ${r === a.version ? 'selected' : ''}>${h(r)}</option>`).join('')}${d.releases.length ? '' : '<option>All requirements</option>'}</select></label>`;
  const tabs = [
    ['findings', `Findings <span class="count ${t.high ? 'red' : ''}">${a.findings.length}</span>`],
    ['matrix', `Traceability <span class="count">${t.requirements}</span>`],
    ['risks', `Risks <span class="count">${t.risks}</span>`],
  ];
  return `
  <header class="top">
    <div class="brand">${logo()}<span>Evident</span></div>
    <div class="actions">${sel}<button class="btn primary" id="publish" ${state.busy ? 'disabled' : ''}>${state.busy === 'publish' ? 'Publishing…' : 'Publish evidence report'}</button></div>
  </header>
  ${state.published ? `<div class="notice ok">Evidence report published to Confluence. <button class="link" data-href="${h(state.published.url)}">Open the report</button></div>` : ''}
  ${state.error ? `<div class="notice bad">${h(state.error)}</div>` : ''}
  ${state.spaces ? spacePicker() : ''}
  <section class="hero ${a.ready ? 'ready' : 'blocked'}">
    ${ring(a.score, a.ready)}
    <div class="verdict">
      <div class="badge ${a.ready ? 'ok' : 'bad'}">${a.ready ? 'Audit-ready' : 'Not audit-ready'}</div>
      <p>${h(d.verdict)}</p>
      <div class="stats">
        ${stat(`${t.verified}/${t.requirements}`, 'requirements verified')}
        ${stat(`${t.controlled}/${t.risks}`, 'risks controlled')}
        ${stat(t.high, 'blocking', t.high ? 'red' : '')}
        ${stat(t.medium, 'to review', t.medium ? 'amber' : '')}
      </div>
    </div>
  </section>
  <nav class="tabs" role="tablist">${tabs.map(([k, label]) => `<button role="tab" aria-selected="${state.tab === k}" data-tab="${k}">${label}</button>`).join('')}</nav>
  <section class="panel">${state.tab === 'findings' ? findingsView(a) : state.tab === 'matrix' ? matrixView(a) : risksView(a)}</section>
  <footer class="foot">Live from ${d.counted} Jira issues · Classified by issue type or the labels <code>requirement</code>, <code>test</code>, <code>risk</code>, <code>defect</code> · Ask <strong>Evident Auditor</strong> in Rovo</footer>`;
}

const stat = (n, label, tone = '') => `<div class="stat ${tone}"><b>${h(n)}</b><span>${h(label)}</span></div>`;

function findingsView(a) {
  if (!a.findings.length) return `<div class="clear">${check()}<p>No gaps. Every requirement is verified and every risk has a verified control.</p></div>`;
  return `<ul class="findings">${a.findings
    .map(
      (f) => `<li class="finding ${f.severity}">
      <span class="dot" aria-hidden="true"></span>
      <div class="body">
        <div class="line"><strong>${h(f.title)}</strong>${key(f.key)}<span class="sum">${h(f.summary)}</span></div>
        ${f.detail ? `<div class="detail">${h(f.detail)}</div>` : ''}
        <div class="fix">${h(f.fix)}${f.related?.length ? ` <span class="rel">Related: ${f.related.map(key).join(' ')}</span>` : ''}</div>
      </div>
      <span class="sev">${f.severity === 'high' ? 'Blocking' : 'Review'}</span>
    </li>`,
    )
    .join('')}</ul>`;
}

function matrixView(a) {
  return `<div class="tablewrap"><table class="matrix"><thead><tr><th>Requirement</th><th>Verified by</th><th>Controls</th><th>Defects</th><th>Evidence</th></tr></thead><tbody>${a.rows
    .map(
      (r) => `<tr>
      <td>${key(r.key)}<div class="sum">${h(r.summary)}</div></td>
      <td>${r.tests.map((t) => `<div class="chip ${t.passed ? 'ok' : 'warn'}">${key(t.key)} ${t.passed ? 'Passed' : h(t.status)}</div>`).join('') || '<div class="chip bad">No test</div>'}</td>
      <td>${r.risks.map((k) => key(k.key)).join(' ') || '<span class="muted">–</span>'}</td>
      <td>${r.defects.map((d) => `<div class="chip bad">${key(d.key)} open</div>`).join('') || '<span class="muted">–</span>'}</td>
      <td>${r.verified ? `<span class="pill ok">Verified</span>` : `<span class="pill bad">${h(shortIssue(r.issues))}</span>`}${r.issues.includes('SELF_VERIFIED') ? `<span class="pill amber">Self-verified</span>` : ''}</td>
    </tr>`,
    )
    .join('')}</tbody></table></div>`;
}

const SHORT = { NO_TEST: 'No test', TEST_NOT_PASSED: 'Not passed', STALE: 'Stale', OPEN_DEFECT: 'Open defect' };
const shortIssue = (codes) => codes.filter((c) => SHORT[c]).map((c) => SHORT[c]).join(' · ') || 'Gap';

function risksView(a) {
  if (!a.riskRows.length) return `<div class="clear"><p>No risks are linked to this release. Label hazards <code>risk</code> and link each one to the requirements that control it.</p></div>`;
  return `<ul class="risks">${a.riskRows
    .map(
      (k) => `<li class="risk ${k.controlled ? 'ok' : 'bad'}">
      <div class="line">${key(k.key)}<span class="sum">${h(k.summary)}</span></div>
      <div class="chain"><span class="muted">Controlled by</span> ${k.controls.length ? k.controls.map((c) => {
        const row = a.rows.find((r) => r.key === c);
        return `<span class="chip ${row?.verified ? 'ok' : 'bad'}">${key(c)} ${row?.verified ? 'verified' : 'not verified'}</span>`;
      }).join(' ') : '<span class="chip bad">nothing</span>'}</div>
    </li>`,
    )
    .join('')}</ul>`;
}

function emptyView(d) {
  return `
  <header class="top"><div class="brand">${logo()}<span>Evident</span></div></header>
  <section class="empty">
    <h1>Know a release is audit-ready before the auditor asks.</h1>
    <p>Evident reads this project's requirements, tests, risks and defects, checks the evidence chain between them, and tells you exactly what is missing. Nothing to configure.</p>
    <ol>
      <li>Mark issues with the labels <code>requirement</code>, <code>test</code>, <code>risk</code> or <code>defect</code> (or use issue types with those names).</li>
      <li>Link each test and each risk to the requirement it verifies or is controlled by.</li>
      <li>Put requirements in a fix version. Evident checks one release at a time.</li>
    </ol>
    <div class="cta">
      <button class="btn primary" id="sample" ${state.busy ? 'disabled' : ''}>${state.busy === 'sample' ? 'Creating 20 issues…' : 'Load a sample regulated release'}</button>
      <span class="muted">Adds “Dosewise 2.4”, a fictional insulin-dosing app release with planted gaps, to this project.</span>
    </div>
    ${state.error ? `<div class="notice bad">${h(state.error)}</div>` : ''}
  </section>`;
}

function spacePicker() {
  if (!state.spaces.length) return `<div class="notice bad">No Confluence space found. Create a space, then publish again.</div>`;
  return `<div class="picker"><span>Publish to</span><select id="space">${state.spaces.map((s) => `<option value="${h(s.id)}">${h(s.name)} (${h(s.key)})</option>`).join('')}</select>
  <button class="btn primary" id="confirm-publish">Publish</button><button class="btn" id="cancel-publish">Cancel</button></div>`;
}

// ------------------------------------------------------------------ issue panel
function issueView(t) {
  if (!t) return `<p class="muted small">Evident couldn't read this issue.</p>`;
  if (t.kind === 'other') return `<p class="muted small">Not part of the evidence chain. Add the label <code>requirement</code>, <code>test</code>, <code>risk</code> or <code>defect</code> to trace it.</p>`;
  const group = (label, list) => (list.length ? `<div class="grp"><span class="gl">${label}</span>${list.map((x) => `<span class="chip ${x.done ? 'ok' : ''}">${key(x.key)} ${h(x.status)}</span>`).join('')}</div>` : '');
  const state_ = t.verified === null ? '' : t.verified ? `<span class="pill ok">${t.kind === 'risk' ? 'Controlled' : 'Verified'}</span>` : `<span class="pill bad">${t.kind === 'risk' ? 'Not controlled' : 'Not verified'}</span>`;
  return `<div class="ip">
    <div class="ip-head"><span class="kind">${KIND[t.kind]}</span>${state_}</div>
    ${group('Requirements', t.requirements)}${group('Verified by', t.tests)}${group('Risks', t.risks)}${group('Defects', t.defects)}
    ${t.findings.length ? `<ul class="mini">${t.findings.map((f) => `<li class="${f.severity}"><strong>${h(f.title)}</strong> ${f.key === t.key ? '' : key(f.key)} <span class="muted">${h(f.detail || f.fix)}</span></li>`).join('')}</ul>` : `<p class="muted small">No findings involve this issue.</p>`}
  </div>`;
}

// ------------------------------------------------------------------ icons
const logo = () => `<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" class="shield"/><path d="m8.5 12 2.4 2.4 4.6-4.8" class="tick"/></svg>`;
const check = () => `<svg class="big" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" class="shield"/><path d="m7.5 12 3 3 6-6" class="tick"/></svg>`;

// ------------------------------------------------------------------ wiring
function render() {
  if (state.ctx.moduleKey === 'evident-issue') $app.innerHTML = issueView(state.data);
  else $app.innerHTML = projectView();
}

async function load() {
  state.error = '';
  try {
    if (state.ctx.moduleKey === 'evident-issue') state.data = await invoke('trace', { issueKey: state.ctx.extension.issue.key });
    else state.data = await invoke('overview', { projectKey: state.ctx.extension.project.key, version: state.version });
  } catch (e) {
    state.error = e.message || String(e);
    $app.innerHTML = `<div class="notice bad">${h(state.error)}</div>`;
    return;
  }
  render();
}

$app.addEventListener('click', async (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.open) return router.navigate(`/browse/${el.dataset.open}`);
  if (el.dataset.href) return router.open(el.dataset.href);
  if (el.dataset.tab) { state.tab = el.dataset.tab; return render(); }
  if (el.id === 'sample') {
    state.busy = 'sample'; render();
    try {
      const r = await invoke('loadSample', { projectKey: state.ctx.extension.project.key });
      state.version = r.release;
    } catch (err) { state.error = err.message || String(err); }
    state.busy = '';
    return load();
  }
  if (el.id === 'publish') { state.published = null; state.spaces = await invoke('spaces'); return render(); }
  if (el.id === 'cancel-publish') { state.spaces = null; return render(); }
  if (el.id === 'confirm-publish') {
    const spaceId = document.getElementById('space').value;
    state.spaces = null; state.busy = 'publish'; render();
    try {
      state.published = await invoke('publish', { projectKey: state.ctx.extension.project.key, version: state.data.assessment.version, spaceId, siteUrl: state.ctx.siteUrl });
    } catch (err) { state.error = err.message || String(err); }
    state.busy = ''; render();
  }
});

$app.addEventListener('change', (e) => {
  if (e.target.id === 'release') { state.version = e.target.value; state.published = null; load(); }
});

(async () => {
  try { await view.theme.enable(); } catch {}
  state.ctx = await view.getContext();
  document.body.classList.add(state.ctx.moduleKey === 'evident-issue' ? 'is-panel' : 'is-page');
  load();
})();
