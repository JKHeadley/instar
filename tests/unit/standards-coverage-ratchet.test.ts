// safe-git-allow: test file — fs.rmSync is per-test tmpdir cleanup; no git used here.
/**
 * Tier 1 (unit) tests for the Tier-3 CI ratchet script (scripts/standards-coverage.mjs),
 * cartographer-conformance-audit spec #3 Part E. Runs the REAL script against a temp
 * fixture registry + repo, asserting: a healthy fixture passes; an enforced-ratio
 * floor regression fails; a synthetic dangling ref fails the ZERO ceiling; every
 * parsed family has a content-bound audit fact + independent ratio floor; the floor
 * is committed rather than read from generated output; and recording never lowers it.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { computeCoverage } from '../../src/core/StandardsEnforcementAuditor.js';
import { parseRegistryStructure } from '../../scripts/standards-registry-article-core.mjs';
import { inventoryStandardsArticles } from '../../scripts/standards-direction-guard.mjs';
import { stampConverged, validateAuditReport } from '../../scripts/write-audit-convergence.mjs';
import { branchRatchetScope, type RatchetScope } from '../helpers/ratchetScope.js';

/**
 * The live article count below is one hand-updated number for the whole registry. On a
 * branch that did not change docs/STANDARDS-REGISTRY.md the count is main's, not this
 * branch's: when two article branches both bump the literal, every later branch is held
 * red for a change it never made. Such a branch skips the literal; main (scope null) and
 * any branch that edits the registry still check it.
 */
function articleCountIsMains(scope: RatchetScope | null): boolean {
  return scope !== null && !scope.changed.includes('docs/STANDARDS-REGISTRY.md');
}

// The review step's EXACT wiring, shared by every workflow fixture below so the
// pin's literal `run` contract is exercised rather than approximated. Kept in one
// place: three fixtures drifting independently is the duplicated-definition trap.
const REVIEW_STEP_FIXTURE: string[] = [
  '      - name: Fetch operator review context (direction guard path B)',
  '        env:',
  '          GH_TOKEN: ${{ github.token }}',
  '          EVENT_NAME: ${{ github.event_name }}',
  '          PR: ${{ github.event.pull_request.number }}',
  '          HEAD_SHA: ${{ github.event.pull_request.head.sha }}',
  '          PR_AUTHOR: ${{ github.event.pull_request.user.login }}',
  '          PUSH_SHA: ${{ github.sha }}',
  '          OWNER_LOGIN: ${{ github.event.repository.owner.login }}',
  '          OWNER_TYPE: ${{ github.event.repository.owner.type }}',
  '          OUT: ${{ runner.temp }}/standards-direction-review.json',
  '        run: |',
  '          set -u',
  '          assoc_failed=0',
  '          if [ "$EVENT_NAME" != "pull_request" ] && [ "$EVENT_NAME" != "pull_request_review" ]; then',
  '            if associated=$(gh api "repos/${GITHUB_REPOSITORY}/commits/${PUSH_SHA}/pulls" 2>/dev/null); then',
  `              match=$(SHA="$PUSH_SHA" jq -c '[.[] | select(.merge_commit_sha == env.SHA)] | if length == 1 then .[0] else empty end' <<< "\${associated:-[]}" 2>/dev/null || echo '')`,
  '            else',
  "              associated='[]'",
  "              match=''",
  '              assoc_failed=1',
  '            fi',
  "            PR=''",
  "            HEAD_SHA=''",
  "            PR_AUTHOR=''",
  '            if [ -n "$match" ]; then',
  `              PR=$(jq -r '.number // empty' <<< "$match" 2>/dev/null || echo '')`,
  `              HEAD_SHA=$(jq -r '.head.sha // empty' <<< "$match" 2>/dev/null || echo '')`,
  `              PR_AUTHOR=$(jq -r '.user.login // empty' <<< "$match" 2>/dev/null || echo '')`,
  '            fi',
  `            echo "path-b: event=\${EVENT_NAME} associated=$(jq -r 'length' <<< "\${associated:-[]}" 2>/dev/null || echo unreadable) matched-pr=\${PR:-none} assoc-failed=\${assoc_failed}"`,
  '          fi',
  '          echo "path-b: head-sha=${HEAD_SHA:-none} owner=${OWNER_LOGIN:-none}/${OWNER_TYPE:-none}"',
  '          if [ "$assoc_failed" = "1" ]; then',
  `            printf '%s' '{"fetchError":"the commit-to-pull-request association call failed"}' > "$OUT"`,
  '          elif [ -z "$PR" ]; then',
  '            jq -n --arg headSha "$HEAD_SHA" \\',
  '                  --arg ownerLogin "$OWNER_LOGIN" \\',
  '                  --arg ownerType "$OWNER_TYPE" \\',
  '                  --arg prAuthorLogin "$PR_AUTHOR" \\',
  "               '{reviews:[], headSha:$headSha, ownerLogin:$ownerLogin, ownerType:$ownerType, prAuthorLogin:$prAuthorLogin}' \\",
  `               > "$OUT" || printf '%s' '{"fetchError":"jq could not build the review context"}' > "$OUT"`,
  '          elif reviews=$(gh api "repos/${GITHUB_REPOSITORY}/pulls/${PR}/reviews?per_page=100" 2>/dev/null); then',
  `            echo "path-b: reviews=$(jq -r 'length' <<< "$reviews" 2>/dev/null || echo unreadable)"`,
  '            jq -n --argjson reviews "$reviews" \\',
  '                  --arg headSha "$HEAD_SHA" \\',
  '                  --arg ownerLogin "$OWNER_LOGIN" \\',
  '                  --arg ownerType "$OWNER_TYPE" \\',
  '                  --arg prAuthorLogin "$PR_AUTHOR" \\',
  "               '{reviews:$reviews, headSha:$headSha, ownerLogin:$ownerLogin, ownerType:$ownerType, prAuthorLogin:$prAuthorLogin}' \\",
  `               > "$OUT" || printf '%s' '{"fetchError":"jq could not build the review context"}' > "$OUT"`,
  '          else',
  `            printf '%s' '{"fetchError":"the reviews API call failed"}' > "$OUT"`,
  '          fi',
  '',
];


const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(__dirname, '../../scripts/standards-coverage.mjs');

let repo: string;
let auditCounter: number;

function write(rel: string, content: string): void {
  const full = path.join(repo, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function runScript(scriptArgs: string[], env: Record<string, string> = {}): string {
  return execFileSync('node', [SCRIPT, '--allow-partial-registry', ...scriptArgs], {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      STANDARDS_COVERAGE_ROOT: repo,
      STANDARDS_AREA_AUDIT_AT: '2000-01-01T00:00:00.000Z',
      ...env,
    },
  });
}

function writeAuditEvidence(
  ref = 'docs/audits/family-review.json',
  reviewedAt = '2000-01-01T00:00:00.000Z',
): void {
  const report = JSON.parse(runScript(['--json'])) as { areas: Record<string, { currentAreaSha256: string }> };
  write(ref, `${JSON.stringify({
    schemaVersion: 1,
    reviewedAt,
    reviewers: ['fixture-reviewer'],
    findingDisposition: { noUnresolvedDesign: true, resolvedFindings: 0 },
    convergenceReport: 'docs/specs/reports/family-review.md',
    convergenceSha256: crypto.createHash('sha256')
      .update(fs.readFileSync(path.join(repo, 'docs/specs/reports/family-review.md')))
      .digest('hex'),
    areas: Object.fromEntries(Object.entries(report.areas).map(([area, value]) => [
      area, { areaSha256: value.currentAreaSha256, verdict: 'accepted' },
    ])),
  }, null, 2)}\n`);
}

function writeAreaModelEvidence(
  ref = 'docs/audits/family-model-review.json',
  reviewedAt = '2000-01-01T00:00:00.000Z',
  options: {
    dispositions?: Record<string, 'keep' | 'split' | 'merge' | 'retire'>;
    additions?: Array<{ name: string; rationale: string }>;
  } = {},
): void {
  const report = JSON.parse(runScript(['--json'])) as {
    areas: Record<string, { currentAreaSha256: string }>;
  };
  const areaNames = Object.keys(report.areas).sort();
  const dispositions = options.dispositions ?? {};
  const additions = options.additions ?? [];
  const dispositionFor = (area: string): 'keep' | 'split' | 'merge' | 'retire' =>
    Object.hasOwn(dispositions, area) ? dispositions[area] : 'keep';
  const ledgerRows = [
    ...areaNames.map((area) => {
      const disposition = dispositionFor(area);
      return `| docs/STANDARDS-REGISTRY.md:1 | ${area} received an explicit ${disposition} disposition in the fixture adequacy review. | ${disposition} | accepted:${area} fixture disposition is structurally valid |`;
    }),
    ...additions.map((addition) =>
      `| docs/STANDARDS-REGISTRY.md:1 | ${addition.name} was considered as an explicit addition to the fixture area model. | add | accepted:${addition.rationale} |`,
    ),
  ];
  const slug = `family-model-review-${auditCounter}`;
  const reportRef = `docs/audits/${slug}.md`;
  const draft = [
    '---',
    `audit: "${slug}"`,
    'target-pattern: "Whether the current Standards Registry family set remains an adequate decomposition of fundamental areas."',
    'search-surface: "Every current family, every standard heading, and the add/split/merge/retire alternative space."',
    'exemption: "one-time-human-review — Fixture-only semantic review with production structure exercised by the unit test."',
    'blind-spot-class: "list-integrity-without-adequacy-review"',
    'standard-response-kind: "no-change"',
    'standard-response-ref: "docs/STANDARDS-REGISTRY.md"',
    'standard-response-article-id: "iterative-audit-to-convergence"',
    'standard-response-article: "Iterative Audit to Convergence"',
    'standard-response-rationale: "The constitution already requires convergence; this fixture exercises the missing evidence-binding structure."',
    '---',
    '',
    '# Fixture area-model adequacy audit',
    '',
    '## Meta-insight',
    '',
    'How it arose: Per-family content review was mistaken for review of whether the family list itself remains adequate.',
    'Why prior controls missed it: Exact set integrity can prove that a list stayed unchanged without asking whether its decomposition is still right.',
    '',
    '## Round 1',
    '',
    'Search angles: by family cohesion, cross-family overlap, and missing-area candidates.',
    'Surface delta: initial fixture review of the complete current family set.',
    '',
    '| location | behavior | bucket | disposition |',
    '|---|---|---|---|',
    ...ledgerRows,
    '',
    `New findings this round: ${ledgerRows.length}`,
    '',
    '## Round 2',
    '',
    'Search angles: repeat the complete family-set review from the alternative-action direction.',
    'Surface delta: no new family, split, merge, or retirement candidate emerged.',
    '',
    'New findings this round: 0',
    '',
  ].join('\n');
  const validation = validateAuditReport(draft, {
    root: repo,
    basenameSlug: slug,
    standardEvidence: { responseChanged: false },
    allowDerivedStale: true,
  });
  if (!validation.ok) throw new Error(`invalid model-audit fixture: ${validation.reason}`);
  const stamped = stampConverged(draft, validation.rounds.length, reviewedAt);
  write(reportRef, stamped);
  write(ref, `${JSON.stringify({
    schemaVersion: 1,
    scope: 'area-model-adequacy',
    reviewedAt,
    reviewers: ['fixture-reviewer'],
    findingDisposition: { noUnresolvedDesign: true, resolvedFindings: ledgerRows.length },
    reviewedActions: ['keep', 'add', 'split', 'merge', 'retire'],
    convergenceReport: reportRef,
    convergenceSha256: crypto.createHash('sha256').update(stamped).digest('hex'),
    currentAreas: Object.fromEntries(areaNames.map((area) => [area, {
      disposition: dispositionFor(area),
      rationale: `${area} received an explicit ${dispositionFor(area)} disposition after the complete fixture alternative-action review.`,
    }])),
    additions,
  }, null, 2)}\n`);
}

function refreshAreaAudits(floor?: number): void {
  auditCounter += 1;
  const proofPath = path.join(repo, 'docs', 'standards-enforcement-verdicts.json');
  if (fs.existsSync(proofPath)) {
    const currentById = new Map(inventoryStandardsArticles(
      fs.readFileSync(path.join(repo, 'docs/STANDARDS-REGISTRY.md'), 'utf8'),
    ).articles.map((entry) => [entry.id, entry]));
    const ledger = JSON.parse(fs.readFileSync(proofPath, 'utf8')) as {
      schemaVersion: number;
      records: Array<{ articleId: string; articleSha256: string }>;
    };
    ledger.records = ledger.records.filter((record) =>
      currentById.get(record.articleId)?.articleSha256 === record.articleSha256);
    fs.writeFileSync(proofPath, `${JSON.stringify(ledger, null, 2)}\n`);
  }
  const auditRef = `docs/audits/family-review-${auditCounter}.json`;
  writeAuditEvidence(auditRef);
  runScript(
    ['--record-area-audit=all', '--admit-new-areas', `--audit-ref=${auditRef}`, '--quiet'],
    { STANDARDS_ENFORCED_RATIO_FLOOR: '0' },
  );
  const modelAuditRef = `docs/audits/family-model-review-${auditCounter}.json`;
  writeAreaModelEvidence(modelAuditRef);
  runScript(['--record-area-model-audit', `--audit-ref=${modelAuditRef}`, '--quiet']);
  if (floor === undefined) return;
  const auditPath = path.join(repo, 'docs', 'standards-registry-area-audits.json');
  const ledger = JSON.parse(fs.readFileSync(auditPath, 'utf-8')) as {
    schemaVersion: number;
    areas: Record<string, { lastAuditedAt: string; auditRef: string; auditSha256: string; areaSha256: string; refResolutionFloor: { enforced: number; total: number } }>;
  };
  for (const entry of Object.values(ledger.areas)) entry.refResolutionFloor = { enforced: floor, total: 1 };
  fs.writeFileSync(auditPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function writeFixtureEnforcementProof(): void {
  const registry = fs.readFileSync(path.join(repo, 'docs/STANDARDS-REGISTRY.md'), 'utf8');
  const protectedArticles = inventoryStandardsArticles(registry).articles;
  const ref = 'tests/unit/widget.test.ts';
  const subjectRef = 'src/widget.ts';
  const observerContent = fs.readFileSync(path.join(repo, ref), 'utf8');
  const subjectContent = fs.readFileSync(path.join(repo, subjectRef), 'utf8');
  const sha = (value: string): string => crypto.createHash('sha256').update(value).digest('hex');
  write('docs/standards-enforcement-verdicts.json', `${JSON.stringify({
    schemaVersion: 2,
    records: protectedArticles.map((protectedArticle) => ({
      articleId: protectedArticle.id,
      articleSha256: protectedArticle.articleSha256,
      ref,
      sha256: sha(observerContent),
      verdict: 'EFFECTIVE',
      proof: {
        schemaVersion: 1,
        observerCommandSha256: sha('npx vitest run tests/unit/widget.test.ts'),
        relevance: {
          articleId: protectedArticle.id,
          ruleSha256: protectedArticle.ruleSha256,
          observerRef: ref,
          observerSha256: sha(observerContent),
          subjectRef,
          subjectBeforeSha256: sha(subjectContent),
        },
        control: { exitCode: 0, testsRun: 1, outputSha256: sha('1 test passed') },
        violation: {
          mutationId: 'widget-guarded-false',
          subjectAfterSha256: sha('export const widgetGuarded = false;\n'),
          landed: true,
          exitCode: 1,
          testsRun: 1,
          failureKind: 'assertion',
          outputSha256: sha('expected true, received false'),
          decidingOutput: 'AssertionError: expected false to be true',
        },
      },
    })),
  }, null, 2)}\n`);
}

// The healthy fixture is built ONCE (four real script runs) and copied per test. Every
// file it writes is path-free (relative refs, content hashes, fixed timestamps), and the
// one generated output (.instar/standards-coverage.json) is never read back by the script,
// so each test starts from the same bytes the per-test build produced. Rebuilding it per
// test spent four node spawns per case and could exceed the 10 s default hook timeout
// under load.
let fixtureTemplate = '';
let templateAuditCounter: number;
beforeAll(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'std-ratchet-template-'));
  // Recorded before any script runs, so afterAll removes a partly built template too.
  fixtureTemplate = repo;
  auditCounter = 0;
  // A repo whose ONLY standard is guarded by a real ratchet test on disk → ratio 1,
  // zero dangling. src/ present so resolveRoot picks the repo.
  write('src/server/routes.ts', "router.get('/x', (req,res)=>{});\n");
  write('src/widget.ts', 'export const widgetGuarded = true;\n');
  write('tests/unit/widget.test.ts', "import { expect, it } from 'vitest';\nimport { widgetGuarded } from '../../src/widget.js';\nit('observes the guarded widget rule', () => expect(widgetGuarded).toBe(true));\n");
  write('docs/specs/reports/family-review.md', '# Family review\n\nFixture convergence evidence.\n');
  write('docs/STANDARDS-REGISTRY.md', [
    '## Building',
    '',
    '### Guarded',
    '**Rule.** r.',
    '**Applied through.** Enforced by `tests/unit/widget.test.ts`.',
    '',
  ].join('\n'));
  writeFixtureEnforcementProof();
  refreshAreaAudits();
  templateAuditCounter = auditCounter;
}, 120_000);
afterAll(() => { if (fixtureTemplate) fs.rmSync(fixtureTemplate, { recursive: true, force: true }); });
beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), 'std-ratchet-'));
  fs.cpSync(fixtureTemplate, repo, { recursive: true });
  auditCounter = templateAuditCounter;
});
afterEach(() => { fs.rmSync(repo, { recursive: true, force: true }); });

function runCheck(env: Record<string, string> = {}): { code: number; out: string } {
  try {
    const out = execFileSync('node', [SCRIPT, '--allow-partial-registry', '--check'], {
      cwd: repo, encoding: 'utf8',
      env: { ...process.env, STANDARDS_COVERAGE_ROOT: repo, ...env },
    });
    return { code: 0, out };
  } catch (e) {
    const err = e as { status?: number; stderr?: string; stdout?: string };
    return { code: err.status ?? 1, out: `${err.stderr ?? ''}${err.stdout ?? ''}` };
  }
}

function runJson(env: Record<string, string> = {}): Record<string, unknown> {
  return JSON.parse(execFileSync('node', [SCRIPT, '--allow-partial-registry', '--json'], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, STANDARDS_COVERAGE_ROOT: repo, ...env },
  })) as Record<string, unknown>;
}

function snapshotMeasurementBase(): string {
  const baseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'std-measurement-base-'));
  const copy = (rel: string): void => {
    const source = path.join(repo, rel);
    const target = path.join(baseRoot, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  };
  copy('docs/STANDARDS-REGISTRY.md');
  copy('docs/standards-enforcement-verdicts.json');
  copy('src/widget.ts');
  copy('tests/unit/widget.test.ts');
  return baseRoot;
}

function runFullCheck(): { code: number; out: string } {
  const registryPath = path.join(repo, 'docs', 'STANDARDS-REGISTRY.md');
  const basePath = path.join(repo, '.standards-direction-base.md');
  const baseApproverPath = path.join(repo, '.standards-direction-approver-base.pem');
  fs.writeFileSync(basePath, fs.existsSync(registryPath) ? fs.readFileSync(registryPath) : '# missing registry\n');
  const fixtureApproverPin = 'fixture trust root; no signature is required for an unchanged registry\n';
  fs.writeFileSync(baseApproverPath, fixtureApproverPin);
  write('docs/standards-direction-approvals.json', '{\n  "schemaVersion": 1,\n  "approvals": []\n}\n');
  write('.github/keyrings/telegram-principal-pub.pem', fixtureApproverPin);
  try {
    return {
      code: 0,
      out: execFileSync('node', [SCRIPT, '--allow-partial-registry', '--require-root', '--check'], {
        cwd: repo,
        encoding: 'utf8',
        env: {
          ...process.env,
          STANDARDS_COVERAGE_ROOT: repo,
          STANDARDS_DIRECTION_BASE_FILE: basePath,
          STANDARDS_DIRECTION_BASE_APPROVER_KEY_FILE: baseApproverPath,
          STANDARDS_DIRECTION_BASE_REVISION: 'fixture-protected-base',
        },
      }),
    };
  } catch (error) {
    const result = error as { status?: number; stderr?: string; stdout?: string };
    return { code: result.status ?? 1, out: `${result.stderr ?? ''}${result.stdout ?? ''}` };
  }
}

describe('standards-coverage ratchet script', () => {
  it('fails a full-checkout check when the registry is empty or lacks The Root', () => {
    expect(runFullCheck().out).toContain('exactly one Rule-bearing The Root');
    write('docs/STANDARDS-REGISTRY.md', '# Standards Registry\n');
    const empty = runFullCheck();
    expect(empty.out).toContain('contains no structurally parsed standards');
    expect(empty.out).toContain('exactly one Rule-bearing The Root');
  });

  it('fails closed when The Root names the ratchet but CI no longer invokes it in check mode', () => {
    write('docs/STANDARDS-REGISTRY.md', [
      '## The Root',
      '### Structure beats Willpower',
      '**Rule.** r.',
      '**In practice.** `scripts/standards-coverage.mjs` is wired by `.github/workflows/ci.yml`.',
    ].join('\n'));
    write('scripts/standards-coverage.mjs', "if (process.argv.includes('--check')) { process.exitCode = 1; }\n");
    write('.github/workflows/ci.yml', [
      'on:',
      '  push:',
      '    branches: [main]',
      '  pull_request:',
      '    branches: [main]',
      '  pull_request_review:',
      '    types: [submitted, dismissed]',
      '  workflow_dispatch:',
      'jobs:',
      '  standards-coverage:',
      '    name: Standards Enforcement Coverage',
      '    runs-on: ubuntu-latest',
      // Pinned as of 2026-11-02 (ACT-059): every CI job declares timeout-minutes.
      '    timeout-minutes: 15',
      // Pinned as of 2026-08-23: path B's token scope is declared, not inherited.
      '    permissions:',
      '      contents: read',
      '      pull-requests: read',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '        with:',
      '          fetch-depth: 0',
      '        env:',
      "          GIT_HTTP_LOW_SPEED_LIMIT: '1000000'",
      "          GIT_HTTP_LOW_SPEED_TIME: '60'",
      '      - uses: actions/setup-node@v4',
      '        with:',
      '          node-version: 20',
      '      - run: npm ci --ignore-scripts',
      '      - name: Resolve protected-base area ledger',
      '        id: area-audit-base',
      '        env:',
      "          BASE_SHA: ${{ github.event.pull_request.base.sha || github.event.before || format('{0}^', github.sha) }}",
      '          EVENT_NAME: ${{ github.event_name }}',
      '        run: |',
      '          BASE="$BASE_SHA"',
      '          if { [ "$EVENT_NAME" = "pull_request" ] || [ "$EVENT_NAME" = "pull_request_review" ]; } && git rev-parse -q --verify "HEAD^2" >/dev/null; then',
      '            PARENT=$(git rev-parse "HEAD^1")',
      '            if git merge-base --is-ancestor "$BASE_SHA" "$PARENT" && git merge-base --is-ancestor "$PARENT" origin/main; then',
      '              BASE="$PARENT"',
      '            fi',
      '          fi',
      '          echo "base=$BASE" >> "$GITHUB_OUTPUT"',
      '          git cat-file -e "$BASE^{commit}"',
      '          if git cat-file -e "$BASE:docs/standards-registry-area-audits.json"; then',
      '            git show "$BASE:docs/standards-registry-area-audits.json" > "$RUNNER_TEMP/standards-area-audits-base.json"',
      '            echo "required=1" >> "$GITHUB_OUTPUT"',
      '          else',
      '            echo "required=0" >> "$GITHUB_OUTPUT"',
      '          fi',
      '          git show "$BASE:docs/STANDARDS-REGISTRY.md" > "$RUNNER_TEMP/standards-registry-base.md"',
      '          git show "$BASE:.github/keyrings/telegram-principal-pub.pem" > "$RUNNER_TEMP/standards-direction-approver-base.pem"',
      ...REVIEW_STEP_FIXTURE,
      '      - run: node scripts/standards-coverage.mjs --check',
      '        env:',
      '          STANDARDS_AREA_AUDIT_BASE_FILE: ${{ runner.temp }}/standards-area-audits-base.json',
      '          STANDARDS_AREA_AUDIT_BASE_REQUIRED: ${{ steps.area-audit-base.outputs.required }}',
      '          STANDARDS_DIRECTION_BASE_FILE: ${{ runner.temp }}/standards-registry-base.md',
      '          STANDARDS_DIRECTION_BASE_APPROVER_KEY_FILE: ${{ runner.temp }}/standards-direction-approver-base.pem',
      '          STANDARDS_DIRECTION_BASE_REVISION: ${{ steps.area-audit-base.outputs.base }}',
      '          STANDARDS_DIRECTION_REVIEW_FILE: ${{ runner.temp }}/standards-direction-review.json',
    ].join('\n'));
    fs.rmSync(path.join(repo, 'docs', 'standards-registry-area-audits.json'));
    refreshAreaAudits();
    expect(runFullCheck().code).toBe(0);
    const validWorkflow = fs.readFileSync(path.join(repo, '.github', 'workflows', 'ci.yml'), 'utf-8');

    write('.github/workflows/ci.yml', validWorkflow
      .replace('  workflow_dispatch:', '  workflow_dispatch: {}')
      .replace(
        '          STANDARDS_AREA_AUDIT_BASE_FILE: ${{ runner.temp }}/standards-area-audits-base.json\n' +
        '          STANDARDS_AREA_AUDIT_BASE_REQUIRED: ${{ steps.area-audit-base.outputs.required }}',
        '          STANDARDS_AREA_AUDIT_BASE_REQUIRED: ${{ steps.area-audit-base.outputs.required }}\n' +
        '          STANDARDS_AREA_AUDIT_BASE_FILE: ${{ runner.temp }}/standards-area-audits-base.json',
      ));
    expect(runFullCheck().code).toBe(0);

    // 2026-08-23 REGRESSION PIN — the `if:` that broke canonical main.
    //
    // The evidence-gathering step shipped gated `if: github.event_name ==
    // 'pull_request'`, so on a push to main it never ran, the context file was
    // never written, and the guard read ENOENT as "no approval" and refused —
    // while the operator's approval sat on the pull request that had just
    // produced that very commit. Every registry change ratified by review turned
    // main red the moment it merged; main stayed red across three merges. The
    // pin now refuses the gate outright, so the regression cannot return as a
    // one-line edit nobody reads.
    write('.github/workflows/ci.yml', validWorkflow.replace(
      '      - name: Fetch operator review context (direction guard path B)\n',
      '      - name: Fetch operator review context (direction guard path B)\n' +
      "        if: github.event_name == 'pull_request'\n",
    ));
    const regated = runFullCheck();
    expect(regated.code).toBe(1);
    expect(regated.out).toContain('requires dependency install plus full-history protected-base extraction');

    // Dropping either push-branch input is the same silent edit by another route:
    // without EVENT_NAME the step cannot tell which branch it is on, and without
    // PUSH_SHA it cannot find the pull request that produced the commit. Either
    // one alone returns the guard to refusing on every push.
    for (const key of ['EVENT_NAME: ${{ github.event_name }}', 'PUSH_SHA: ${{ github.sha }}']) {
      write('.github/workflows/ci.yml', validWorkflow.replace(`          ${key}\n`, ''));
      const dropped = runFullCheck();
      expect(dropped.code).toBe(1);
      expect(dropped.out).toContain('requires dependency install plus full-history protected-base extraction');
    }

    // The third route, and the one the first version of this pin MISSED (found by
    // the independent second-pass review, 2026-08-23): the step's keys and env map
    // were pinned but its `run` was not, so the whole push-resolution branch could
    // be gutted — returning the guard to refusing on every push — while all the
    // assertions above stayed green, because the fixture's body was a stub no test
    // ever executed. A guard that only covers the route its author thought of is
    // the closure equivalent of a test that never runs.
    write('.github/workflows/ci.yml', validWorkflow.replace(
      /(        run: \|\n)(?:          .*\n)+/,
      '$1          echo "{}" > "$OUT"\n',
    ));
    const gutted = runFullCheck();
    expect(gutted.code).toBe(1);
    expect(gutted.out).toContain('requires dependency install plus full-history protected-base extraction');

    // FOURTH ROUTE — the one the review TRIGGER creates, pinned the day it was
    // added. `pull_request_review` gives this step a third caller, and it is the
    // caller whose entire purpose is to honour an approval. Its payload is
    // PR-shaped, but `github.sha` on a review event is the merge REF, which
    // matches no `merge_commit_sha` — so if the branch test is narrowed back to
    // `!= "pull_request"` alone, a review event falls into the push path,
    // resolves no pull request, writes an empty context and refuses. The trigger
    // added to make an approval count would then reliably reject it, and every
    // assertion about the trigger's PRESENCE would still pass: the event fires,
    // the job runs, the check goes red. Presence of a trigger is not handling of
    // its event.
    write('.github/workflows/ci.yml', validWorkflow.replace(
      'if [ "$EVENT_NAME" != "pull_request" ] && [ "$EVENT_NAME" != "pull_request_review" ]; then',
      'if [ "$EVENT_NAME" != "pull_request" ]; then',
    ));
    const reviewEventUnhandled = runFullCheck();
    expect(reviewEventUnhandled.code).toBe(1);
    expect(reviewEventUnhandled.out).toContain('requires dependency install plus full-history protected-base extraction');

    // The job's timeout is pinned too (ACT-059): without one a hung run holds a PR
    // for GitHub's 6-hour default.
    write('.github/workflows/ci.yml', validWorkflow.replace('    timeout-minutes: 15\n', ''));
    const untimed = runFullCheck();
    expect(untimed.code).toBe(1);
    expect(untimed.out).toContain('requires the standards-coverage CI job to invoke');
    write('.github/workflows/ci.yml', validWorkflow.replace('    timeout-minutes: 15\n', '    timeout-minutes: 360\n'));
    const sixHours = runFullCheck();
    expect(sixHours.code).toBe(1);
    expect(sixHours.out).toContain('requires the standards-coverage CI job to invoke');

    // And the token scope is pinned, not inherited: dropping the permissions block
    // returns the job to the repository default, which a tightened org policy can
    // silently shrink until the association call 403s and the guard refuses forever.
    write('.github/workflows/ci.yml', validWorkflow.replace(
      '    permissions:\n      contents: read\n      pull-requests: read\n', '',
    ));
    const unscoped = runFullCheck();
    expect(unscoped.code).toBe(1);
    expect(unscoped.out).toContain('requires the standards-coverage CI job to invoke');

    write('.github/workflows/ci.yml', validWorkflow
      .replace('          fetch-depth: 0', '          fetch-depth: 0\n          ref: ${{ github.event.pull_request.base.sha }}')
      .replace('    runs-on: ubuntu-latest', "    'needs': skipped-predecessor\n    runs-on: ubuntu-latest"));
    const redirected = runFullCheck();
    expect(redirected.code).toBe(1);
    expect(redirected.out).toContain('requires dependency install plus full-history protected-base extraction');
    expect(redirected.out).toContain('requires the standards-coverage CI job to invoke');

    // The checkout may carry exactly the two slow-download limits: neither fewer nor any other variable.
    const limits = "        env:\n          GIT_HTTP_LOW_SPEED_LIMIT: '1000000'\n          GIT_HTTP_LOW_SPEED_TIME: '60'\n";
    for (const changed of ['', limits + "          GIT_SSH_COMMAND: 'echo'\n", limits.replace("'60'", "'6000'")]) {
      expect(validWorkflow).toContain(limits);
      write('.github/workflows/ci.yml', validWorkflow.replace(limits, changed));
      const otherLimits = runFullCheck();
      expect(otherLimits.code).toBe(1);
      expect(otherLimits.out).toContain('requires dependency install plus full-history protected-base extraction');
    }

    write('.github/workflows/ci.yml', validWorkflow.replace('jobs:', "  'merge_group':\njobs:"));
    const unsupportedEvent = runFullCheck();
    expect(unsupportedEvent.code).toBe(1);
    expect(unsupportedEvent.out).toContain('requires top-level push, pull_request and pull_request_review (submitted+dismissed) CI triggers targeting main');

    write('.github/workflows/ci.yml', [
      'on:',
      '  push:',
      '    branches: [main]',
      '  pull_request:',
      '    branches: [main]',
      'jobs:',
      '  standards-coverage:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - run: node scripts/standards-coverage.mjs',
    ].join('\n'));
    const result = runFullCheck();
    expect(result.code).toBe(1);
    expect(result.out).toContain('requires the standards-coverage CI job to invoke');

    write('.github/workflows/ci.yml', [
      'on:',
      '  workflow_dispatch:',
      'decoy:',
      '  push:',
      '  pull_request:',
      'jobs:',
      '  standards-coverage:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      # node scripts/standards-coverage.mjs --check',
      '      - name: node scripts/standards-coverage.mjs --check',
      '        run: true',
    ].join('\n'));
    const decoys = runFullCheck();
    expect(decoys.code).toBe(1);
    expect(decoys.out).toContain('requires top-level push, pull_request and pull_request_review (submitted+dismissed) CI triggers targeting main');
    expect(decoys.out).toContain('requires the standards-coverage CI job to invoke');

    write('.github/workflows/ci.yml', [
      'on:',
      '  push:',
      '    branches: [main]',
      '  pull_request:',
      '    branches: [main]',
      'jobs:',
      '  standards-coverage:',
      '    if: false',
      '    runs-on: ubuntu-latest',
      '    steps:',
      ...REVIEW_STEP_FIXTURE,
      '      - run: node scripts/standards-coverage.mjs --check',
      '        continue-on-error: true',
    ].join('\n'));
    const disabled = runFullCheck();
    expect(disabled.code).toBe(1);
    expect(disabled.out).toContain('requires the standards-coverage CI job to invoke');

    write('.github/workflows/ci.yml', [
      'on:',
      '  push:',
      '    branches: [main]',
      '  pull_request:',
      '    branches: [main]',
      "    'paths-ignore': [docs/**]",
      'jobs:',
      '  standards-coverage:',
      "    'continue-on-error': true",
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - run: node scripts/standards-coverage.mjs --check || true',
    ].join('\n'));
    const swallowed = runFullCheck();
    expect(swallowed.code).toBe(1);
    expect(swallowed.out).toContain('requires top-level push, pull_request and pull_request_review (submitted+dismissed) CI triggers targeting main');
    expect(swallowed.out).toContain('requires the standards-coverage CI job to invoke');

    const expressionWorkflow = (scope: 'job' | 'step') => [
      'on:',
      '  push:',
      '    branches: [main]',
      '  pull_request:',
      '    branches: [main]',
      'jobs:',
      '  standards-coverage:',
      ...(scope === 'job' ? ["    'continue-on-error': ${{ true }}"] : []),
      '    runs-on: ubuntu-latest',
      '    steps:',
      ...REVIEW_STEP_FIXTURE,
      '      - run: node scripts/standards-coverage.mjs --check',
      ...(scope === 'step' ? ["        'continue-on-error': ${{ true }}"] : []),
    ].join('\n');
    for (const scope of ['job', 'step'] as const) {
      write('.github/workflows/ci.yml', expressionWorkflow(scope));
      const expressionSwallow = runFullCheck();
      expect(expressionSwallow.code).toBe(1);
      expect(expressionSwallow.out).toContain('requires the standards-coverage CI job to invoke');
    }
  });

  it('passes a high enforced-ratio floor when every standard is guarded', () => {
    expect(runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '1' }).code).toBe(0);
  });

  it('FAILS the enforced-ratio floor on a regression (an unguarded standard added)', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Unguarded\n**Rule.** r.\n**In practice.** just remember it.\n',
    );
    const r = runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '1' });
    expect(r.code).toBe(1);
    expect(r.out).toContain('enforced ratio');
  });

  it('C3a refuses to improve the headline when an unenforced protected rule is deleted', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Protected Gap\n**Rule.** r.\n**In practice.** no guard yet.\n',
    );
    const baseRoot = snapshotMeasurementBase();
    const env = { STANDARDS_ENFORCEMENT_BASE_ROOT: baseRoot };
    const before = runJson(env) as { enforcedRatio: number };
    write('docs/STANDARDS-REGISTRY.md', fs.readFileSync(path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'), 'utf8')
      .replace('\n### Protected Gap\n**Rule.** r.\n**In practice.** no guard yet.\n', '\n'));
    expect(fs.readFileSync(path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'), 'utf8')).not.toContain('### Protected Gap');
    const after = runJson(env) as {
      enforcedRatio: number;
      measurement?: { errors?: string[]; population?: { removals?: string[] } };
    };

    expect(after.enforcedRatio).toBeLessThanOrEqual(before.enforcedRatio);
    expect(after.measurement?.population?.removals).toHaveLength(1);
    expect(after.measurement?.errors?.join('\n')).toContain('population shrank by 1 (direction: removal)');
    console.log(`W34_C3A before=${before.enforcedRatio} after=${after.enforcedRatio} removals=${after.measurement?.population?.removals?.length} deciding="${after.measurement?.errors?.[0]}"`);
    fs.rmSync(baseRoot, { recursive: true, force: true });
  });

  it('C3b drops a protected ratchet reference when the candidate keeps the path but empties the file', () => {
    const baseRoot = snapshotMeasurementBase();
    write('tests/unit/widget.test.ts', '');
    expect(fs.statSync(path.join(repo, 'tests/unit/widget.test.ts')).size).toBe(0);
    const report = runJson({ STANDARDS_ENFORCEMENT_BASE_ROOT: baseRoot }) as {
      byKind: Record<string, number>;
      measurement?: { unverifiedReferences?: Array<{ ref: string; reason: string }> };
    };

    expect(report.byKind.ratchet).toBe(0);
    expect(report.measurement?.unverifiedReferences).toContainEqual(expect.objectContaining({
      ref: 'tests/unit/widget.test.ts',
      reason: 'candidate-reference-empty',
    }));
    console.log(`W34_C3B landed=size-0 ratchet=${report.byKind.ratchet} deciding="candidate-reference-empty"`);
    fs.rmSync(baseRoot, { recursive: true, force: true });
  });

  it('C3c does not count a new rule citing a new hollow reference as enforced', () => {
    const baseRoot = snapshotMeasurementBase();
    write('tests/unit/hollow.test.ts', '// prose saying this is a test, with no executable assertion\n');
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Hollow Addition\n**Rule.** r.\n**Applied through.** `tests/unit/hollow.test.ts`.\n',
    );
    expect(fs.readFileSync(path.join(repo, 'docs/STANDARDS-REGISTRY.md'), 'utf8')).toContain('### Hollow Addition');
    expect(fs.readFileSync(path.join(repo, 'tests/unit/hollow.test.ts'), 'utf8')).not.toMatch(/\bit\s*\(/);
    const report = runJson({ STANDARDS_ENFORCEMENT_BASE_ROOT: baseRoot }) as {
      byKind: Record<string, number>;
      measurement?: { unverifiedReferences?: Array<{ ref: string; reason: string }> };
    };

    expect(report.byKind.ratchet).toBe(1);
    expect(report.measurement?.unverifiedReferences).toContainEqual(expect.objectContaining({
      ref: 'tests/unit/hollow.test.ts',
      reason: 'reference-not-in-protected-census',
    }));
    console.log(`W34_C3C landed=hollow-addition ratchet=${report.byKind.ratchet} deciding="reference-not-in-protected-census"`);
    fs.rmSync(baseRoot, { recursive: true, force: true });
  });

  it('FAILS the regressed family even while a dominant family keeps the aggregate above its floor', () => {
    write('docs/STANDARDS-REGISTRY.md', [
      '## Building',
      ...Array.from({ length: 5 }, (_, index) => [
        `### Guarded ${index + 1}`,
        '**Rule.** r.',
        '**Applied through.** `tests/unit/widget.test.ts`.',
      ]).flat(),
      '## The Root',
      '### Root Guard',
      '**Rule.** r.',
      '**Applied through.** `tests/unit/widget.test.ts`.',
    ].join('\n'));
    writeFixtureEnforcementProof();
    refreshAreaAudits();

    const registryPath = path.join(repo, 'docs', 'STANDARDS-REGISTRY.md');
    fs.writeFileSync(
      registryPath,
      fs.readFileSync(registryPath, 'utf-8').replace(
        '### Root Guard\n**Rule.** r.\n**Applied through.** `tests/unit/widget.test.ts`.',
        '### Root Guard\n**Rule.** r.\n**In practice.** guard removed.',
      ),
    );

    const r = runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '0.7' });
    expect(r.code).toBe(1);
    expect(r.out).toContain('area "The Root" ref-resolution ratio 0/1 < floor 1/1');
    expect(r.out).not.toContain('enforced ratio 0.');
  });

  it('FAILS when a family changes but its content-bound audit fact is not refreshed', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '**Earned from.** a new audit-relevant explanation.\n',
    );
    const r = runCheck();
    expect(r.code).toBe(1);
    expect(r.out).toContain('area audit stale for Building');
  });

  it('FAILS closed on missing, extra, or malformed family audit records', () => {
    const auditPath = path.join(repo, 'docs', 'standards-registry-area-audits.json');
    const original = JSON.parse(fs.readFileSync(auditPath, 'utf-8')) as {
      schemaVersion: number;
      areas: Record<string, unknown>;
    };

    const missing = structuredClone(original);
    delete missing.areas.Building;
    fs.writeFileSync(auditPath, `${JSON.stringify(missing, null, 2)}\n`);
    expect(runCheck().out).toContain('missing families: Building');

    const extra = structuredClone(original);
    extra.areas.Zed = {
      lastAuditedAt: '2000-01-01T00:00:00.000Z',
      auditRef: 'docs/audits/family-review-1.json',
      auditSha256: '0'.repeat(64),
      areaSha256: '0'.repeat(64),
      refResolutionFloor: { enforced: 0, total: 1 },
    };
    fs.writeFileSync(auditPath, `${JSON.stringify(extra, null, 2)}\n`);
    expect(runCheck().out).toContain('unknown families: Zed');

    const malformed = structuredClone(original) as typeof original & {
      areas: Record<string, { refResolutionFloor?: { enforced: number; total: number } }>;
    };
    malformed.areas.Building.refResolutionFloor = { enforced: -1, total: 1 };
    fs.writeFileSync(auditPath, `${JSON.stringify(malformed, null, 2)}\n`);
    expect(runCheck().out).toContain('Building has invalid refResolutionFloor');
  });

  it('does not turn an old last-audited timestamp into a permanently-red expiry gate', () => {
    expect(runCheck().code).toBe(0);
  });

  it('FAILS when the family set has no converged area-model adequacy audit', () => {
    fs.rmSync(path.join(repo, 'docs', 'standards-registry-area-model-audit.json'));

    const result = runCheck();
    expect(result.code).toBe(1);
    expect(result.out).toContain('area model adequacy audit record is missing');
  });

  it('does not accept a family-content review as an area-model adequacy review', () => {
    writeAuditEvidence('docs/audits/content-only-review.json');
    expect(() => runScript([
      '--record-area-model-audit', '--audit-ref=docs/audits/content-only-review.json', '--quiet',
    ])).toThrow(/areaModelReview/);
  });

  it('accepts an explicit retire disposition for a current family', () => {
    auditCounter += 1;
    const auditRef = 'docs/audits/retire-model-review.json';
    writeAreaModelEvidence(auditRef, '2000-01-01T00:00:00.000Z', {
      dispositions: { Building: 'retire' },
    });

    expect(() => runScript([
      '--record-area-model-audit', `--audit-ref=${auditRef}`, '--quiet',
    ])).not.toThrow();
    expect(runCheck().code).toBe(0);
  });

  it('accepts an explicit non-empty addition disposition', () => {
    auditCounter += 1;
    const auditRef = 'docs/audits/add-model-review.json';
    writeAreaModelEvidence(auditRef, '2000-01-01T00:00:00.000Z', {
      additions: [{
        name: 'Stewardship',
        rationale: 'The fixture review found a distinct candidate area that merits explicit admission.',
      }],
    });

    expect(() => runScript([
      '--record-area-model-audit', `--audit-ref=${auditRef}`, '--quiet',
    ])).not.toThrow();
    expect(runCheck().code).toBe(0);
  });

  it('binds each audit record to immutable family evidence', () => {
    fs.appendFileSync(path.join(repo, 'docs/audits/family-review-1.json'), '\n');
    expect(runCheck().out).toContain('audit artifact changed');
  });

  it('validates every evidence area entry and rejects unknown attested families', () => {
    writeAuditEvidence('docs/audits/extra-area.json');
    const evidencePath = path.join(repo, 'docs', 'audits', 'extra-area.json');
    const malformed = JSON.parse(fs.readFileSync(evidencePath, 'utf-8')) as {
      areas: Record<string, unknown>;
    };
    malformed.areas.Rogue = { areaSha256: 'not-a-hash', verdict: 'accepted' };
    fs.writeFileSync(evidencePath, `${JSON.stringify(malformed, null, 2)}\n`);
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/extra-area.json', '--quiet',
    ])).toThrow(/invalid evidence entry for Rogue/);

    writeAuditEvidence('docs/audits/unknown-area.json');
    const unknownPath = path.join(repo, 'docs', 'audits', 'unknown-area.json');
    const unknown = JSON.parse(fs.readFileSync(unknownPath, 'utf-8')) as {
      areas: Record<string, unknown>;
    };
    unknown.areas.Rogue = { areaSha256: '0'.repeat(64), verdict: 'accepted' };
    fs.writeFileSync(unknownPath, `${JSON.stringify(unknown, null, 2)}\n`);
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/unknown-area.json', '--quiet',
    ])).toThrow(/attests unknown families: Rogue/);
  });

  it('keeps evidence inside the real jail and rejects Windows-style traversal separators', () => {
    writeAuditEvidence('outside/escaped-review.json');
    fs.symlinkSync('../../outside', path.join(repo, 'docs', 'audits', 'linked-parent'));
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/linked-parent/escaped-review.json', '--quiet',
    ])).toThrow(/must not traverse a symlinked ancestor under docs\/audits/);

    writeAuditEvidence('docs/audits/backslash-report.json');
    const evidencePath = path.join(repo, 'docs', 'audits', 'backslash-report.json');
    const evidence = JSON.parse(fs.readFileSync(evidencePath, 'utf-8')) as { convergenceReport: string };
    evidence.convergenceReport = 'docs/specs/reports/..\\..\\outside.md';
    fs.writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/backslash-report.json', '--quiet',
    ])).toThrow(/existing regular convergenceReport/);

    writeAuditEvidence('docs/audits/real-subdir/internal-review.json');
    fs.symlinkSync('real-subdir', path.join(repo, 'docs', 'audits', 'linked-inside'));
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/linked-inside/internal-review.json', '--quiet',
    ])).toThrow(/must not traverse a symlinked ancestor under docs\/audits/);

    fs.rmSync(path.join(repo, 'docs', 'audits'), { recursive: true, force: true });
    fs.symlinkSync('../outside', path.join(repo, 'docs', 'audits'));
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/escaped-review.json', '--quiet',
    ])).toThrow(/real non-symlink docs\/audits/);
  });

  it('refuses a family rename/reset and a zero-coverage family admission', () => {
    const registryPath = path.join(repo, 'docs', 'STANDARDS-REGISTRY.md');
    fs.writeFileSync(registryPath, fs.readFileSync(registryPath, 'utf-8').replace('## Building', '## Renamed'));
    writeAuditEvidence('docs/audits/rename.json');
    expect(() => runScript([
      '--record-area-audit=all', '--admit-new-areas', '--audit-ref=docs/audits/rename.json', '--quiet',
    ])).toThrow(/refusing family identity change/);

    fs.writeFileSync(registryPath, fs.readFileSync(registryPath, 'utf-8').replace('## Renamed', '## Building') +
      '\n## New Area\n### Wish\n**Rule.** remember it.\n');
    writeAuditEvidence('docs/audits/new-area.json');
    expect(() => runScript([
      '--record-area-audit=all', '--admit-new-areas', '--audit-ref=docs/audits/new-area.json', '--quiet',
    ])).toThrow(/cannot be admitted below aggregate floor/);

    fs.writeFileSync(registryPath, fs.readFileSync(registryPath, 'utf-8').replace(
      '**Rule.** remember it.',
      '**Rule.** guarded.\n**Applied through.** `tests/unit/widget.test.ts`.',
    ));
    writeAuditEvidence('docs/audits/new-area-guarded.json');
    expect(() => runScript([
      '--record-area-audit=Building', '--admit-new-areas', '--audit-ref=docs/audits/new-area-guarded.json', '--quiet',
    ])).toThrow(/requires --record-area-audit=all/);
  });

  it('requires explicit admission when bootstrapping an absent area ledger', () => {
    fs.rmSync(path.join(repo, 'docs', 'standards-registry-area-audits.json'));
    writeAuditEvidence('docs/audits/bootstrap.json');
    expect(() => runScript([
      '--record-area-audit=all', '--audit-ref=docs/audits/bootstrap.json', '--quiet',
    ])).toThrow(/new families require --admit-new-areas/);
    expect(() => runScript([
      '--record-area-audit=all', '--admit-new-areas', '--audit-ref=docs/audits/bootstrap.json', '--quiet',
    ])).not.toThrow();
  });

  it('compares candidate identity, floor, and time against the protected-base ledger', () => {
    const auditPath = path.join(repo, 'docs', 'standards-registry-area-audits.json');
    const basePath = path.join(repo, 'base-area-audits.json');
    const original = fs.readFileSync(auditPath, 'utf-8');
    fs.writeFileSync(basePath, original);
    const env = { STANDARDS_AREA_AUDIT_BASE_FILE: basePath };

    const lower = JSON.parse(original) as {
      areas: Record<string, { lastAuditedAt: string; refResolutionFloor: { enforced: number; total: number } }>;
    };
    lower.areas.Building.refResolutionFloor = { enforced: 0, total: 1 };
    fs.writeFileSync(auditPath, `${JSON.stringify(lower, null, 2)}\n`);
    expect(runCheck(env).out).toContain('area floor for Building may not decrease');

    const backward = JSON.parse(original) as typeof lower;
    backward.areas.Building.lastAuditedAt = '1999-01-01T00:00:00.000Z';
    fs.writeFileSync(auditPath, `${JSON.stringify(backward, null, 2)}\n`);
    expect(runCheck(env).out).toContain('area audit time for Building may not move backward');

    const removed = JSON.parse(original) as typeof lower;
    delete removed.areas.Building;
    fs.writeFileSync(auditPath, `${JSON.stringify(removed, null, 2)}\n`);
    expect(runCheck(env).out).toContain('area family identity Building may not be removed or renamed');

    expect(runCheck({
      STANDARDS_AREA_AUDIT_BASE_FILE: path.join(repo, 'absent-base.json'),
      STANDARDS_AREA_AUDIT_BASE_REQUIRED: '1',
    }).out).toContain('protected-base area ledger is missing or unreadable');

    const malformedBase = JSON.parse(original) as typeof lower;
    malformedBase.areas.Building.lastAuditedAt = 'not-a-time';
    fs.writeFileSync(basePath, `${JSON.stringify(malformedBase, null, 2)}\n`);
    expect(runCheck(env).out).toContain('protected-base area ledger has malformed record for Building');

    malformedBase.areas.Building.lastAuditedAt = '2999-01-01T00:00:00.000Z';
    fs.writeFileSync(basePath, `${JSON.stringify(malformedBase, null, 2)}\n`);
    expect(runCheck(env).out).toContain('protected-base area ledger has malformed record for Building');
  });

  it('handles adversarial family keys without inherited-property accounting', () => {
    fs.appendFileSync(path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'), [
      '## constructor',
      '### Constructor Guard',
      '**Rule.** r.',
      '**Applied through.** `tests/unit/widget.test.ts`.',
      '## __proto__',
      '### Proto Guard',
      '**Rule.** r.',
      '**Applied through.** `tests/unit/widget.test.ts`.',
    ].join('\n'));
    refreshAreaAudits();
    const report = JSON.parse(runScript(['--json'])) as { areas: Record<string, { total: number }> };
    expect(report.areas.constructor.total).toBe(1);
    expect(report.areas.__proto__.total).toBe(1);
  });

  it('normalizes checkout line endings for identical area digests', () => {
    const registryPath = path.join(repo, 'docs', 'STANDARDS-REGISTRY.md');
    const lf = JSON.parse(runScript(['--json'])) as { areas: Record<string, { currentAreaSha256: string }> };
    const registryLf = fs.readFileSync(registryPath, 'utf-8');
    fs.writeFileSync(registryPath, registryLf.replace(/\n/g, '\r'));
    const cr = JSON.parse(runScript(['--json'])) as typeof lf;
    expect(cr.areas.Building.currentAreaSha256).toBe(lf.areas.Building.currentAreaSha256);
    fs.writeFileSync(registryPath, registryLf.replace(/\n/g, '\r\n'));
    const crlf = JSON.parse(runScript(['--json'])) as typeof lf;
    expect(crlf.areas.Building.currentAreaSha256).toBe(lf.areas.Building.currentAreaSha256);
    for (const rel of [
      'docs/standards-registry-area-audits.json',
      'docs/standards-registry-area-model-audit.json',
      'docs/audits/family-review-1.json',
      'docs/audits/family-model-review-1.json',
      'docs/audits/family-model-review-1.md',
      'docs/specs/reports/family-review.md',
    ]) {
      const full = path.join(repo, rel);
      fs.writeFileSync(full, fs.readFileSync(full, 'utf-8').replace(/\n/g, '\r\n'));
    }
    expect(runCheck().code).toBe(0);
  });

  it('pins exact H2 raw spans while ignoring fenced, quoted, and commented fake headings', () => {
    const markdown = [
      'preamble',
      '## Building',
      'intro',
      '```md',
      '## fake fenced',
      '```',
      '> ## fake quote',
      '<!-- ## fake comment -->',
      '### One',
      '**Rule.** r.',
      '## Shipping',
      '### Two',
      '**Rule.** s.',
    ].join('\n');
    const sections = parseRegistryStructure(markdown);
    expect(sections.map((section) => section.heading)).toEqual(['Building', 'Shipping']);
    expect(sections[0].raw).toContain('intro\n```md\n## fake fenced\n```');
    expect(sections[0].raw).not.toContain('## Shipping');
    expect(sections[1].raw.endsWith('**Rule.** s.')).toBe(true);
  });

  it('records one family explicitly, leaves siblings untouched, and never lowers its floor', () => {
    write('docs/STANDARDS-REGISTRY.md', [
      '## Building',
      '### Building Guard',
      '**Rule.** r.',
      '**Applied through.** `tests/unit/widget.test.ts`.',
      '## The Root',
      '### Root Guard',
      '**Rule.** r.',
      '**Applied through.** `tests/unit/widget.test.ts`.',
    ].join('\n'));
    refreshAreaAudits();
    const auditPath = path.join(repo, 'docs', 'standards-registry-area-audits.json');
    const before = JSON.parse(fs.readFileSync(auditPath, 'utf-8')) as {
      areas: Record<string, { lastAuditedAt: string; auditRef: string; auditSha256: string; areaSha256: string; refResolutionFloor: { enforced: number; total: number } }>;
    };

    write('docs/STANDARDS-REGISTRY.md', fs.readFileSync(path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'), 'utf-8').replace(
      '### Building Guard\n**Rule.** r.\n**Applied through.** `tests/unit/widget.test.ts`.',
      '### Building Guard\n**Rule.** r.\n**In practice.** guard removed.',
    ));
    writeAuditEvidence('docs/audits/family-review-3.json', '2026-08-01T00:00:00.000Z');
    runScript(['--record-area-audit=Building', '--audit-ref=docs/audits/family-review-3.json', '--quiet'], {
      STANDARDS_AREA_AUDIT_AT: '2026-08-01T00:00:00.000Z',
    });
    const after = JSON.parse(fs.readFileSync(auditPath, 'utf-8')) as typeof before;

    expect(after.areas['The Root']).toEqual(before.areas['The Root']);
    expect(after.areas.Building.lastAuditedAt).toBe('2026-08-01T00:00:00.000Z');
    expect(after.areas.Building.areaSha256).not.toBe(before.areas.Building.areaSha256);
    expect(after.areas.Building.refResolutionFloor).toEqual({ enforced: 1, total: 1 });
    const check = runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '0' });
    expect(check.out).not.toContain('area audit stale for Building');
    expect(check.out).toContain('area "Building" ref-resolution ratio 0/1 < floor 1/1');
  });

  it('FAILS the ZERO dangling ceiling when a standard cites a guard not on disk', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Broken\n**Rule.** r.\n**Applied through.** Enforced by `tests/unit/removed.test.ts`.\n',
    );
    const r = runCheck(); // default dangling ceiling is 0
    expect(r.code).toBe(1);
    expect(r.out).toContain('dangling refs');
    expect(r.out).toContain('removed.test.ts');
  });

  it('reads alternate enforcement blocks but excludes provenance headings', () => {
    write('docs/STANDARDS-REGISTRY.md', [
      '## Building',
      '### Alternate Heading',
      '**Rule.** r.',
      '**Enforced by (structure, not willpower).** Layers:',
      '- `tests/unit/widget.test.ts`.',
      '**Earned from.** `tests/unit/missing-provenance.test.ts`.',
    ].join('\n'));
    writeFixtureEnforcementProof();
    refreshAreaAudits();
    expect(runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '1' }).code).toBe(0);

    write('docs/STANDARDS-REGISTRY.md', [
      '## Building',
      '### Provenance Only',
      '**Rule.** r.',
      '**Earned from.** `tests/unit/widget.test.ts`.',
    ].join('\n'));
    const provenanceOnly = runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '1' });
    expect(provenanceOnly.code).toBe(1);
    expect(provenanceOnly.out).toContain('enforced ratio');
  });

  it('FAILS when a bold article section has not been deliberately classified', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Unknown Section\n**Rule.** r.\n**Mystery evidence.** `tests/unit/widget.test.ts`.\n',
    );
    const r = runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '0' });
    expect(r.code).toBe(1);
    expect(r.out).toContain('unrecognized article sections');
    expect(r.out).toContain('Mystery evidence');
  });

  // These cases check the checkout's registry and parser, not GitHub availability.
  // Use that same checkout for both inputs. C3a–c above use distinct snapshots
  // to test drift. Only the production invocation can establish protected main.
  let liveRegistryJson: string | undefined;
  function readLiveRegistryReport() {
    const realRoot = path.resolve(__dirname, '../..');
    liveRegistryJson ??= execFileSync('node', [SCRIPT, '--allow-partial-registry', '--require-root', '--json'], {
      cwd: realRoot,
      encoding: 'utf8',
      env: {
        ...process.env,
        STANDARDS_COVERAGE_ROOT: realRoot,
        STANDARDS_ENFORCEMENT_BASE_ROOT: realRoot,
      },
      timeout: 90_000,
    });
    const report = JSON.parse(liveRegistryJson);
    expect(report.measurement.basis, JSON.stringify(report.measurement.errors)).toMatchObject({
      source: 'explicit-test-fixture',
      protectedMainSha: null,
    });
    return report;
  }

  it('keeps parser scope compatible while the protected measurement supersedes existence classification', () => {
    const realRoot = path.resolve(__dirname, '../..');
    const cli = readLiveRegistryReport();
    const library = computeCoverage({
      registryPath: path.join(realRoot, 'docs', 'STANDARDS-REGISTRY.md'),
      projectDir: realRoot,
    });

    // Name the cause when the protected oracle is unavailable (ACT-075) instead
    // of surfacing only a downstream null ratio.
    expect(cli.measurement.status, `measurement errors: ${JSON.stringify(cli.measurement.errors)}`).toBe('proven');
    expect(cli.total).toBe(library.summary.total);
    expect(cli.danglingCount).toBe(library.summary.danglingCount);
    expect(cli.enforcementScope).toEqual(library.summary.registry.enforcementScope);
    expect(cli.measurement).toEqual(expect.objectContaining({
      status: 'proven',
      basis: expect.objectContaining({ candidateTreeMayRaiseStrength: false }),
    }));
    // 2026-08-23: the population literals that stood here (`protectedBase: 88,
    // candidate: 89, continuity: 89`) are GONE, and this is a correction rather
    // than a loosening. `protectedBase` is measured against the MERGE-BASE with
    // canonical main, so its value depends on WHERE THE TEST RUNS, not on what
    // the registry says: on a branch that adds an article it is candidate-1, and
    // the moment that branch merges it becomes candidate. A literal can satisfy
    // one of those and must fail the other.
    //
    // That is not theoretical. This assertion turned canonical main RED on
    // 2026-08-23 the moment PR #1965 merged — it kept expecting 88/89/89 while
    // main had become 89/89/89 — and main stayed red through the next two
    // merges. A ratchet that a correct merge breaks trains people to edit the
    // ratchet, which is the opposite of what it is for.
    //
    // What is pinned instead is the INVARIANT the literals were standing in for,
    // which is branch-position-independent: the candidate tree is the registry
    // the CLI just measured, continuity tracks it, and a branch can never raise
    // the protected baseline above itself. The article COUNT is still a
    // deliberate hand-updated snapshot — it lives in the live-registry test
    // below, where it is measured from the registry rather than from a diff
    // against wherever this checkout happens to be sitting.
    expect(cli.measurement.population.candidate).toBe(cli.total);
    expect(cli.measurement.population.continuity).toBe(cli.total);
    expect(cli.measurement.population.protectedBase).toBeLessThanOrEqual(cli.measurement.population.candidate);
    expect(cli.enforcedRatio).toBeLessThan(library.summary.enforcedRatio);
  });

  it('the live registry closes all six family audits and includes the singleton Root at 1/1', () => {
    const report = readLiveRegistryReport() as {
      total: number;
      enforcedRatio: number;
      measurement: { status: string; errors: string[]; articles: Array<{ name: string }> };
      areaAudit: { status: string; currentCount: number; totalAreas: number; errors: string[] };
      areaModelAudit: { status: string; currentAreaSetSha256: string; auditCurrent: boolean };
      areas: Record<string, {
        total: number;
        enforced: number;
        refResolutionRatio: number;
        refResolutionRatioFloor: number;
        auditCurrent: boolean;
        byKind: Record<string, number>;
      }>;
    };

    // Snapshot of the LIVE constitution. These literals are measurements, updated
    // deliberately when the registry changes — never loosened to make a run pass.
    //
    // 2026-08-07: 82 -> 86 and 0.7195 -> 0.7326. The 82 had been stale since the
    // four tree nodes were ratified on 2026-08-06; this assertion was already RED
    // before the window-8 ruling batch touched it, and nothing caught it because
    // the commit gates in this worktree are inert (`.husky/_` is generated and
    // untracked, so `git hook run pre-commit` finds no hook). A ratchet that is
    // never executed is indistinguishable from one that passes — which is the
    // registry's own "a dark feature guards nothing", pointed at a test.
    //
    // 2026-08-08: 86 -> 87 and 0.7326 -> 0.7356. Ruling A added ONE article
    // (*Structure Decides Alone Only on an Exact Match*) and I did not update this
    // snapshot in the same change — the identical omission the note above describes,
    // repeated by the person who wrote the note, one day later. Worth leaving both
    // entries visible: the lesson did not transfer, and a snapshot that must be
    // hand-updated will keep going stale until something computes it.
    //
    // The `areaAudit` assertion below is DELIBERATELY not adjusted. It reads
    // `status: 'current'` and will stay red while the Building / Shipping /
    // Substrate audit records are stale — which they are, because amending a family
    // invalidates its audit. That red is the audit gate working, and the ONLY
    // legitimate way to clear it is refreshing those records from a family review
    // that genuinely accepts. Editing this expectation to make the suite green would
    // be forging the acceptance the record exists to prove.
    // 88 since 2026-08-13: the operator ordered a new standard — References Run From Both Ends —
    // as part of the merge-model ruling, and it carries a real guard, which is why the ratio rose
    // rather than being diluted. These are UPDATED, not relaxed: the count and ratio are re-derived
    // from the live registry, and the area-audit records below were refreshed by a review that
    // genuinely accepts, exactly as the comment above requires.
    //
    // 2026-08-18: the prior 0.6591 was structural credit: an assertion that merely executed could
    // raise the numerator without observing the cited rule. Proven strength now requires protected,
    // rule-bound relevance plus a landed violation that makes the same test fail by assertion. The
    // protected baseline has no such ledger yet, so its honest value is 0/88; the legacy per-area
    // floors remain visible separately and are not rewritten into evidence they never established.
    //
    // 2026-08-23: 89 -> 90. This branch adds ONE article (*Never Silently Cut the
    // Data a Decision Depends On*) to Building, and canonical main had already
    // moved 88 -> 89 with *Archiving May Never Mean Deleting*. Updated by
    // re-deriving from the live registry, and the Building family's audit record
    // was refreshed by a round that genuinely accepts
    // (docs/specs/reports/building-family-area-audit-2026-08-23-round2.md) —
    // never by editing this number to make a run green.
    // 2026-09-06: Justin explicitly requested the Telegram message-origin
    // standard (topic 69507). It adds one Interaction article; the content-bound
    // family audit must still pass below, without lowering its floor.
    // 2026-09-24: 91 -> 92. Justin approved the Occam's Razor / Simplest Robust
    // Route standard (Instar 2.0 Rule 116, topic 52075) and its mirror here. It
    // adds one judgment-bound Building article; the Building area audit was
    // refreshed by a review that genuinely accepts
    // (docs/specs/reports/standards-building-occam-addition-2026-09-24.md),
    // with its 34/40 floor unchanged.
    // 2026-10-15: 92 -> 93. Operator mandate (Justin, 2026-10-14, after the
    // ~/Documents TCC withdrawal killed two agents in the same second): *Avoid
    // TCC-Protected Directories — No Agent State Under ~/Documents on macOS*,
    // one enforced Building article (refusal at init + boot detector + /guards
    // row + doctor + migrator). Re-derived from the live registry.
    expect(report.measurement.status, `measurement errors: ${JSON.stringify(report.measurement.errors)}`).toBe('proven');
    // 2026-11-04: 93 -> 94. Operator mandate (Justin, 2026-11-03): *One Constitution, Two Books Aligned*.
    // 2026-11-04: 94 -> 95. Operator mandate (Justin, 2026-11-03): *The Person Decides; the Agent Does the Rest*, the counterpart of 2.0 Rule 120.
    // 2026-11-05: 95 -> 96. Operator approval [source: telegram 136110/139199 2026-11-05]: *Attributed Statements Trace to Their Source*, the counterpart of 2.0 Rule 121.
    // 2026-11-05: 96 -> 97. Operator approval [source: telegram 136110/139311 2026-11-05]: *No Feature May Require a Purchased Service*, the counterpart of 2.0 Rule 122.
    // 2026-11-10: 97 -> 98. Operator approval [source: telegram 141014/141483 2026-11-10]: *An Instar Agent Always Serves a Team*, the counterpart of 2.0 Rule 123.
    // 2026-11-15: 98 -> 99. Operator approval [source: telegram 141385/143443 2026-11-15, "approve"]: *Security Fixes Keep the Experience Whole*, a child of *The User Experience Is the Product* (security program).
    // 2026-11-15: 99 -> 100. Operator approval [source: telegram 142440/4516843644856181 2026-11-16]: *Trust Is Earned by Work and Granted Only by the Person*, the counterpart of 2.0 Rule 104 and the purpose's role and suggestions rules.
    // 2026-11-18: 100 -> 102. Operator approval [source: telegram 145097/145451 2026-11-18, "Yes, to all"]: *A Safeguard Must Leave a Benefit* (Building) and *Documents Stand on Their Own* (Interaction), both judgment-bound root articles.
    // 2026-11-19: 102 -> 103. Operator approval [source: telegram 134088/145506 2026-11-19, "yes"]: *Delight the User*, a child of *Operator-Surface Quality* (CMT-1998).
    // 2026-11-05: the wording in #2826 and in instar-2 #193 (open, not merged) names *Every Warning Has a Path*. The original Telegram rows were not reproducible on 2026-12-23; the owner's approval on this change is the ratification. 2026-12-23: registry count 111 -> 112 when the article was added to main.
    // 2026-12-26: 113 -> 114. The operator approved the smaller-context article on 2026-11-21; it enters with its reviewer question and its warning.
    // 2026-12-25: 112 -> 113. The operator approved the frontier design and review article in the source specification; this registry entry is the 1.x counterpart of the proposed 2.0 Rule 124.
    const ratifiedAdditions = [
      'The Owner Approves Security Trade-offs', // Telegram 141385/152309, 13:31 PT: “Ratify both”
      'Security Must Leave a Way Forward', // Telegram 141385/152309, 13:31 PT: “Ratify both”
      'The Owner Approves Metered API Spend', // Telegram 141385/152329, 13:48 PT: “Ratify”
    ];
    const presentTitles = new Set(report.measurement.articles.map(({ name }) => name));
    const presentRatifiedAdditions = ratifiedAdditions.filter(title => presentTitles.has(title));
    // 2026-11-29: 103 -> 104. Operator approval [source: telegram 144201 2026-11-29 13:43 PST, "yes"]: *A Design Composes With Instar's Shipped and In-Progress Designs*, a judgment-bound child of *Occam's Razor — Simplest Robust Route* (Building).
    if (!articleCountIsMains(branchRatchetScope())) {
      expect(presentTitles.has("A Design Composes With Instar's Shipped and In-Progress Designs")).toBe(true);
      // 2026-12-11: 104 -> 105. Operator approval [source: telegram 141385 2026-12-11 00:03 PT, "1) registry yes"]: *At a Glance — Visuals Lead, Detail Waits for a Tap*, a root article (Interaction).
      expect(presentTitles.has('At a Glance — Visuals Lead, Detail Waits for a Tap')).toBe(true);
      // 2026-12-01 (landed after the two above): 105 -> 107. Operator approval [source: owner approval 2026-12-01 18:07 PST].
      expect(presentTitles).toContain('Claims Carry Their Evidence and Its Limits');
      expect(presentTitles).toContain('Deadlines Reflect the Work and the Wait');
      // 2026-12-12: 107 -> 108. PROPOSED, pending operator ratification (not an approval): *The Owner Needs Only a Phone and a Face or Fingerprint*, a child of *Mobile-Complete Operator Actions* (Interaction). Operator directive (his own message of 2026-11-24, 11:49 PST); the article wording has not been put to him.
      expect(presentTitles.has('The Owner Needs Only a Phone and a Face or Fingerprint')).toBe(true);
      expect(presentTitles.has('Frontier Models Design and Review; Efficient Models Build')).toBe(true);
      expect(presentTitles.has('A Smaller Context Never Costs Coherence')).toBe(true);
      expect(report.total).toBe(111 + presentRatifiedAdditions.length);
    }
    expect(report.enforcedRatio).toBe(0);
    expect(Object.keys(report.areas).sort()).toEqual([
      'Building', 'Interaction', 'Shipping', 'The Fractal', 'The Root', 'The Substrate',
    ]);
    expect(report.areaAudit).toEqual(expect.objectContaining({
      status: 'current', currentCount: 6, totalAreas: 6, errors: [],
    }));
    expect(report.areaModelAudit).toEqual(expect.objectContaining({
      status: 'current', auditCurrent: true,
    }));
    expect(report.areaModelAudit.currentAreaSetSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(report.areas['The Root']).toEqual(expect.objectContaining({
      total: 1,
      enforced: 0,
      refResolutionRatio: 0,
      refResolutionRatioFloor: 1,
      auditCurrent: true,
    }));
    expect(report.areas['The Root'].byKind['documented-only']).toBe(1);
  });

  it('the article-count literal is skipped only on a branch that left the registry alone', () => {
    const branch = (changed: string[]): RatchetScope => ({ base: 'b', changed });
    expect(articleCountIsMains(null)).toBe(false); // main: the literal is checked
    expect(articleCountIsMains(branch(['src/core/Foo.ts']))).toBe(true);
    expect(articleCountIsMains(branch(['src/core/Foo.ts', 'docs/STANDARDS-REGISTRY.md']))).toBe(false);
  });

  it('the cadence workflow mutates only its bot-authored exact-marker issue', () => {
    const realRoot = path.resolve(__dirname, '../..');
    const workflow = fs.readFileSync(
      path.join(realRoot, '.github', 'workflows', 'standards-area-audit-cadence.yml'),
      'utf-8',
    );
    expect(workflow).toContain("issue.user?.login === 'github-actions[bot]'");
    expect(workflow).toContain('issue.body?.startsWith(`${marker}\\n`)');
    expect(workflow).not.toContain('issue.body?.includes(marker)');
    expect(workflow).toContain('keep / add / split / merge / retire');
  });

  // ── FALSE-CLAIM DETECTION (2026-07-31) ────────────────────────────────────
  // A gap that ASSERTS running machinery is a false all-clear, not an honest gap.
  // Both sides of the boundary are pinned: a prose CLAIM with no guard is caught;
  // the same claim WITH a resolvable guard is not; and a prescriptive "must" is not
  // a claim. Earned from Cross-Store Coherence, which asserts "a scheduled coherence
  // audit walks the list on every machine daily" while no such audit exists.

  it('FLAGS a gap whose prose asserts running machinery but names no guard', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Claims An Audit\n**Rule.** r.\n**In practice.** A scheduled coherence audit walks the list on every machine daily.\n',
    );
    const r = runCheck({ STANDARDS_FALSE_CLAIM_CEILING: '0', STANDARDS_ENFORCED_RATIO_FLOOR: '0' });
    expect(r.code).toBe(1);
    expect(r.out).toContain('false claims');
    expect(r.out).toContain('Claims An Audit');
  });

  it('does NOT flag the same claim when the standard names a guard that resolves', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Claims And Cites\n**Rule.** r.\n**In practice.** A scheduled coherence audit walks the list on every machine daily, enforced by `tests/unit/widget.test.ts`.\n',
    );
    refreshAreaAudits();
    const report = runJson() as { falseClaimCount: number; falseClaims: unknown[] };
    expect(report.falseClaims).toEqual([]);
    expect(report.falseClaimCount).toBe(0);
  });

  it('does NOT flag a PRESCRIPTIVE requirement (a rule, not a claim of fact)', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Prescribes Only\n**Rule.** Any two such stores must be checked on a cadence by machinery.\n**In practice.** declare the invariant when you add the store.\n',
    );
    refreshAreaAudits(0);
    const r = runCheck({ STANDARDS_FALSE_CLAIM_CEILING: '0', STANDARDS_ENFORCED_RATIO_FLOOR: '0' });
    expect(r.code).toBe(0);
  });

  it('does NOT flag an ordinary unguarded standard that claims nothing', () => {
    fs.appendFileSync(
      path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'),
      '\n### Honest Gap\n**Rule.** behave this way.\n**In practice.** use judgment.\n',
    );
    refreshAreaAudits(0);
    const r = runCheck({ STANDARDS_FALSE_CLAIM_CEILING: '0', STANDARDS_ENFORCED_RATIO_FLOOR: '0' });
    expect(r.code).toBe(0);
  });

  it('writes the output file but it is NOT the read baseline (the floor is the committed constant)', () => {
    runCheck();
    const outPath = path.join(repo, '.instar', 'standards-coverage.json');
    expect(fs.existsSync(outPath)).toBe(true);
    const report = JSON.parse(fs.readFileSync(outPath, 'utf-8'));
    // The output records the floors but they come from the script constant/env, never
    // from a previously-written output file — corrupting the output cannot lower the bar.
    expect(report.floors.enforcedRatio).toBe(0.7);
    expect(report.floors.danglingCeiling).toBe(0);
    expect(report.floors.unrecognizedSectionCeiling).toBe(0);
    fs.writeFileSync(outPath, JSON.stringify({ enforcedRatio: -999, danglingCount: 999, floors: { enforcedRatio: -1, danglingCeiling: 999 } }));
    // The next check ignores the poisoned output entirely and still passes on the real state.
    expect(runCheck().code).toBe(0);
  });

  it('fails closed on a missing population even under the explicit partial-checkout mode', () => {
    fs.rmSync(path.join(repo, 'docs', 'STANDARDS-REGISTRY.md'));
    expect(runFullCheck().out).toContain('standards registry missing');
    expect(runCheck({ STANDARDS_ENFORCED_RATIO_FLOOR: '1' }).code).toBe(1);
  });
});
