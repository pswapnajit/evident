# Evident

**Know a release is audit-ready before the auditor asks.**

Evident is an Atlassian Forge app for teams that ship regulated software: medical devices, automotive, finance, aerospace. It reads a release's requirements, tests, risks and defects in Jira, checks the evidence chain between them, and tells you exactly what is missing. It can also publish a signed-off-ready traceability report to Confluence. Rovo's **Evident Auditor** agent, and any MCP client, can ask the same questions in plain language.

**[Demo video](https://youtu.be/0ybPkW9xhGQ)** · **[Install Evident](https://developer.atlassian.com/console/install/9c9892d1-8ab9-4cac-b051-00f5971887c2?signature=AYABeDpZgErSBjAZLj%2BxlwTTN%2FkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBs5Iihsn2fbFvmO6fVkxwewAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJR8QqJZbxJDxTX%2BNwIBEIA7zBuQXRKOgnfWig%2FcDocWvDExrf0ldjLRVjW1KwH%2F1qaKq6NbxxSyGO8aT7lWKy2gDmYqHwyhfpKniDEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHpNhmx2IFHNeqL1Wh5UINmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMzNTdl4%2BB%2BtW56Q9yAgEQgDvNldf9VpmiGl4pA3AbzvhemBnF5U%2FfsBkrN53NdJALj4HESQ3OR%2BTQfvqIyxXpRBzvLWd8KU6sa94MvgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAY6SKAH5D5MiLyHBjLiLe3kAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxFh9nWTDOd5mVfAQwCARCAOztHVH5mDW0cyX%2FI6ZijwZQRHl1tOdd40X6raVSD8gF3ylLPaZW7F9PVUYC6phJ%2F8Uoy6kkjoGoQrDaGAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEowBkDS03E3DTwB%2FyGP%2BHD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLYU6Wrnu68A9xcj2MCtBtgHE3Z23STdA31Zna9zsr3fIZlcAPFg1j0e%2FZoY9AeuM9MKNX6uQsLrTUgF1H49lZM3II%3D&product=jira&product=confluence)** · Built for **Codegeist 2026** · Category: *Apps for Specialized Industries* · Bonus: *Rovo agents*, *Atlassian MCP*.

## The problem

Regulated teams cannot ship until they can prove that every requirement was verified and every hazard is controlled (IEC 62304, ISO 14971, ISO 26262, DO-178C, SOX change control). The proof lives in Jira already: requirements, test cases, risks and bugs, linked together. But turning it into evidence is a week of spreadsheet work before every release. The worst gaps are the ones nobody sees:

- a requirement that was **edited after its test passed**, so the evidence is stale;
- a test passed by **the same person who built the feature**;
- a hazard whose control was never actually verified.

## What Evident checks

| Check | Severity | Why it matters |
|---|---|---|
| Requirement has no linked test | Blocking | Unverified requirement |
| Linked tests exist but none passed | Blocking | Verification not complete |
| **Requirement changed after its last passing test** (from the Jira changelog) | Blocking | Stale evidence: re-verify |
| Open defect linked to a requirement | Blocking | Known failure in the release |
| Risk with no controlling requirement | Blocking | Uncontrolled hazard |
| Risk control not verified | Review | Control exists but has no evidence |
| Test passed only by the requirement's assignee | Review | No independent verification |

Every finding names the issue, what is wrong and the fix. A readiness score, a one-sentence verdict, a traceability matrix and a risk view sit on one page.

## Where it lives

- **Jira project page "Evident"**: release picker, readiness ring, findings, traceability matrix, risks, and **Publish evidence report** (a Confluence page with the verdict, findings, matrix, risk controls, the checks applied and a sign-off table).
- **Jira issue panel "Evident trace"**: the chain for one issue (what it verifies, what verifies it, which risks it controls) and any finding that involves it.
- **Rovo agent "Evident Auditor"**: "Is this release audit-ready?", "Which risks have no verified control?", "Trace DW-5". Three Rovo actions do the work.
- **MCP**: the same three actions are exposed through `rovo:mcp`, so Claude, Cursor or any MCP client can query release readiness.

No configuration. Evident classifies issues by issue type (Requirement, Test, Risk, Bug…) or by the labels `requirement`, `test`, `risk`, `defect`, and treats any issue link as a trace link. A release is a fix version (or a `release-…` label).

## Try it in two minutes

1. Install Evident on your Jira site (Jira + Confluence) with the **[installation link](https://developer.atlassian.com/console/install/9c9892d1-8ab9-4cac-b051-00f5971887c2?signature=AYABeDpZgErSBjAZLj%2BxlwTTN%2FkAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBs5Iihsn2fbFvmO6fVkxwewAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJR8QqJZbxJDxTX%2BNwIBEIA7zBuQXRKOgnfWig%2FcDocWvDExrf0ldjLRVjW1KwH%2F1qaKq6NbxxSyGO8aT7lWKy2gDmYqHwyhfpKniDEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHpNhmx2IFHNeqL1Wh5UINmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMzNTdl4%2BB%2BtW56Q9yAgEQgDvNldf9VpmiGl4pA3AbzvhemBnF5U%2FfsBkrN53NdJALj4HESQ3OR%2BTQfvqIyxXpRBzvLWd8KU6sa94MvgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAY6SKAH5D5MiLyHBjLiLe3kAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxFh9nWTDOd5mVfAQwCARCAOztHVH5mDW0cyX%2FI6ZijwZQRHl1tOdd40X6raVSD8gF3ylLPaZW7F9PVUYC6phJ%2F8Uoy6kkjoGoQrDaGAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEowBkDS03E3DTwB%2FyGP%2BHD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLYU6Wrnu68A9xcj2MCtBtgHE3Z23STdA31Zna9zsr3fIZlcAPFg1j0e%2FZoY9AeuM9MKNX6uQsLrTUgF1H49lZM3II%3D&product=jira&product=confluence)**.
2. Open any software project → **Apps → Evident**.
3. Click **Load a sample regulated release**. Evident creates *Dosewise 2.4*, a fictional insulin-dosing app release (20 issues), with deliberate gaps: an untested audit-log requirement, a failing low-glucose test, a requirement edited after verification, an open unit-label defect, and an uncontrolled hazard.
4. Read the verdict, open **Traceability** and **Risks**, then **Publish evidence report** to a Confluence space.
5. Open Rovo chat, pick **Evident Auditor**, ask "Is Dosewise 2.4 audit-ready?".

## Architecture

```
src/engine.js   pure evidence engine: classify, assess, verdict, trace (unit-tested)
src/jira.js     Jira search (with changelog), releases, sample loader, Confluence pages
src/report.js   Confluence storage-format report
src/index.js    Custom UI resolver + Rovo action handlers
static/app/     Custom UI (vanilla JS + Atlassian design tokens, light and dark)
agent/prompt.md Rovo agent instructions
manifest.yml    jira:projectPage, jira:issuePanel, rovo:agent, action ×3, rovo:mcp
```

- **Security.** The UI calls Jira and Confluence **as the user**, so people only see what they can already see. Rovo actions run as the app, so each one first checks that the asking user has *Browse projects* permission on the project. Inputs filled in by the LLM are never trusted for authorization.
- **Stale-evidence detection** compares the time of the last passing test (from the status changelog) with every later edit to the requirement's summary or description.
- **Runs on Atlassian**: no external servers or egress. All data stays in the customer's Atlassian cloud.

## Develop

```bash
npm install
npm test            # engine tests
npm run build       # bundles static/app/dist, plus a local preview in static/app/dev
./forge deploy      # Forge CLI 16 needs Node >= 22.23; ./forge uses the local Node 24
./forge install
```

The local preview (`static/app/dev/index.html`, served by any static server) runs the real engine on the sample release with a mock bridge. Add `?module=evident-issue&issue=DW-5` for the issue panel or `?empty` for the first-run state.

## Limits

- Evident reports evidence; it does not decide regulatory compliance.
- Any issue link counts as a trace link. Projects that use links for unrelated purposes may see extra connections.
- Very large projects (over 1,000 issues) are read up to the first 1,000.

## License

Apache 2.0
