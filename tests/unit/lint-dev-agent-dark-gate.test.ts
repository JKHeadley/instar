import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
// The SAME attributor the lint's assertion C uses — the golden-path test asserts
// THIS resolver reproduces a hand-authored map (never the resolver's own output).
import { attributeEnabledFalsePaths, VALID_CATEGORIES } from '../../scripts/lib/dark-gate-attribution.js';
import { DEV_GATED_FEATURES, DARK_GATE_EXCLUSIONS } from '../../src/core/devGatedFeatures.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const LINT = path.join(ROOT, 'scripts', 'lint-dev-agent-dark-gate.js');

const CONFIG_DEFAULTS = path.join(ROOT, 'src', 'config', 'ConfigDefaults.ts');

/**
 * The golden check of Assertion C (e), with no line number pinned. Runs the lint's real
 * attributor over `file` and returns every problem found (empty = pass):
 *  - the attributed dotted paths, in source order, must equal the hand-authored `expected`;
 *  - every attributed line must really hold an `enabled: false` literal in that file;
 *  - the attributed lines must strictly increase (no two paths on one line).
 * An insertion that adds no dark default shifts lines but changes none of these, so it
 * cannot break the canary; a new, removed, renamed or misattributed dark default still does.
 */
function goldenPathProblems(file: string, expected: readonly string[]): string[] {
  const { paths, error } = attributeEnabledFalsePaths(file);
  if (error) return [`attribution error: ${error}`];
  const lines = fs.readFileSync(file, 'utf-8').split('\n');
  const problems: string[] = [];
  const inOrder = [...paths].sort((a, b) => a.line - b.line);
  inOrder.forEach((p, i) => {
    if (!/\benabled:\s*false\b/.test(lines[p.line - 1] ?? '')) {
      problems.push(`line ${p.line} (${p.dottedPath}) holds no \`enabled: false\` literal`);
    }
    if (i > 0 && p.line <= inOrder[i - 1].line) problems.push(`line ${p.line} attributed twice`);
  });
  const actual = inOrder.map((p) => p.dottedPath);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    const missing = expected.filter((e) => !actual.includes(e));
    const extra = actual.filter((a) => !expected.includes(a));
    problems.push(`paths differ from the hand-authored list: missing [${missing.join(', ')}], unexpected [${extra.join(', ')}]${missing.length || extra.length ? '' : ', order differs'}`);
  }
  return problems;
}

/** Run the lint; return { code, out }. Never throws on non-zero exit. */
function runLint(args: string[], env?: Record<string, string>): { code: number; out: string } {
  try {
    const out = execFileSync('node', [LINT, ...args], {
      cwd: ROOT,
      encoding: 'utf-8',
      env: { ...process.env, ...(env ?? {}) },
    });
    return { code: 0, out };
  } catch (e: any) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

/**
 * Build a minimal-but-valid fixture pair (a ConfigDefaults.ts with a
 * SHARED_DEFAULTS literal + a devGatedFeatures.ts registry) in a tmpdir, and
 * return the env overrides that point the lint's assertion-C at them. The lint's
 * C-assertion reads these two files directly (independent of the file args), so
 * the overrides are the only way to exercise C's failure modes.
 */
function writeCFixture(opts: {
  defaultsBody: string;       // contents INSIDE the SHARED_DEFAULTS `{ ... }`
  gatedEntries?: string;      // contents INSIDE DEV_GATED_FEATURES `[ ... ]`
  exclusionEntries?: string;  // contents INSIDE DARK_GATE_EXCLUSIONS `[ ... ]`
}): { dir: string; env: Record<string, string> } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-C-'));
  const configDefaults = `const SHARED_DEFAULTS = {\n${opts.defaultsBody}\n};\nexport { SHARED_DEFAULTS };\n`;
  const registry = [
    'export const DEV_GATED_FEATURES = [',
    opts.gatedEntries ?? '',
    '];',
    'export const DARK_GATE_EXCLUSIONS = [',
    opts.exclusionEntries ?? '',
    '];',
    '',
  ].join('\n');
  const cdPath = path.join(dir, 'ConfigDefaults.ts');
  const regPath = path.join(dir, 'devGatedFeatures.ts');
  fs.writeFileSync(cdPath, configDefaults);
  fs.writeFileSync(regPath, registry);
  return {
    dir,
    env: {
      INSTAR_DARKGATE_CONFIG_DEFAULTS: cdPath,
      INSTAR_DARKGATE_REGISTRY: regPath,
    },
  };
}

function cleanup(dir: string) {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
}

describe('lint-dev-agent-dark-gate', () => {
  it('passes clean on the real src/ tree (migration complete, no hardcoded dark-gate defaults)', () => {
    const { code, out } = runLint([]);
    expect(out).toContain('clean');
    expect(code).toBe(0);
  });

  it('Assertion A: flags a hand-rolled `?? !!config.developmentAgent` outside the helper', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-A-'));
    const f = path.join(dir, 'someFeature.ts');
    fs.writeFileSync(f, 'export function f(cfg, config) {\n  const enabled = cfg?.enabled ?? !!config.developmentAgent;\n  return enabled;\n}\n');
    try {
      const { code, out } = runLint([f]);
      expect(code).toBe(1);
      expect(out).toContain('A: hand-rolled gate');
      expect(out).toContain('resolveDevAgentGate');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  it('Assertion A: does NOT flag a comment that merely describes the pattern', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-Aok-'));
    const f = path.join(dir, 'documented.ts');
    fs.writeFileSync(f, '// resolves enabled ?? !!config.developmentAgent at runtime (dev-gate)\nexport const x = 1;\n');
    try {
      const { code } = runLint([f]);
      expect(code).toBe(0);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  it('Assertion B: flags a hardcoded `enabled: false` under a dev-gate marker comment in ConfigDefaults.ts', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-B-'));
    const f = path.join(dir, 'ConfigDefaults.ts');
    fs.writeFileSync(
      f,
      [
        'export const defaults = {',
        '  // MyFeature — dark-feature gate (developmentAgent): dark fleet, live dev.',
        '  myFeature: {',
        '    enabled: false,',
        '  },',
        '};',
        '',
      ].join('\n'),
    );
    try {
      const { code, out } = runLint([f]);
      expect(code).toBe(1);
      expect(out).toContain('B: hardcoded enabled under gate marker');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  it('Assertion B: does NOT flag `enabled: true` (allowed fleet-flip) or comment prose under a marker', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-Bok-'));
    const f = path.join(dir, 'ConfigDefaults.ts');
    fs.writeFileSync(
      f,
      [
        'export const defaults = {',
        '  // MyFeature — dark-feature gate (developmentAgent): the fleet-flip',
        '  // registers `enabled: true` here. Default OMITS enabled.',
        '  myFeature: {',
        '    sampleIntervalMs: 1000,',
        '  },',
        '};',
        '',
      ].join('\n'),
    );
    try {
      const { code } = runLint([f]);
      expect(code).toBe(0);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  it('Assertion A: flags the `?? Boolean(config.developmentAgent)` form (not just `!!`)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-Abool-'));
    const f = path.join(dir, 'someFeature.ts');
    fs.writeFileSync(f, 'export function f(cfg, config) {\n  const enabled = cfg?.enabled ?? Boolean(config.developmentAgent);\n  return enabled;\n}\n');
    try {
      const { code, out } = runLint([f]);
      expect(code).toBe(1);
      expect(out).toContain('A: hand-rolled gate');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  it('Assertion B: catches `enabled: false` even when a LONG marker comment precedes the block (the growthAnalyst window regression)', () => {
    // Regression for the fixed-window bug: growthAnalyst ships a ~10-line marker
    // comment, which pushed its config fields past the old 8-line window so a
    // regressed `enabled: false` slipped through. Block-matching must catch it
    // regardless of comment length.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-Blong-'));
    const f = path.join(dir, 'ConfigDefaults.ts');
    const longComment = Array.from({ length: 11 }, (_, k) =>
      k === 0
        ? '  // MyFeature — dark-feature gate (developmentAgent): dark fleet, live dev.'
        : `  // continuation line ${k} of a deliberately long explanatory comment.`,
    ).join('\n');
    fs.writeFileSync(
      f,
      ['export const defaults = {', longComment, '  myFeature: {', '    enabled: false,', '  },', '};', ''].join('\n'),
    );
    try {
      const { code, out } = runLint([f]);
      expect(code).toBe(1);
      expect(out).toContain('B: hardcoded enabled under gate marker');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  // ── Assertion C — no unclassified dark default (DEV-AGENT-DARK-GATE-ENFORCEMENT) ──

  it('Assertion C (a): an unclassified `enabled: false` FAILS', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      // registries empty — myFeature is in NEITHER → violation
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('C: unclassified dark default');
      expect(out).toContain('myFeature.enabled');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C (b): the same path added to DARK_GATE_EXCLUSIONS PASSES', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'destructive', reason: 'kills things; off for everyone by design' },",
    });
    try {
      const { code } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(0);
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C (c): a path registered in DEV_GATED_FEATURES that STILL hardcodes `enabled: false` FAILS', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      gatedEntries:
        "  { name: 'myFeature', configPath: 'myFeature.enabled', description: 'x', justification: 'read-only, no spend, safe on dev' },",
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('C: registered but hardcodes false');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C (d-category): an exclusion with an UNKNOWN category FAILS', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'not-a-real-category', reason: 'this reason is plenty long enough' },",
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('C: invalid exclusion category');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C (d-reason): an exclusion with a <12-char reason FAILS', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'destructive', reason: 'too short' },",
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('C: exclusion reason too short');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C (f-brace-in-string): a `{`-bearing string default in the block region makes the lint ERROR (loud-fail, not silent desync)', () => {
    const { dir, env } = writeCFixture({
      // A string value containing a brace — codeOnly() does not strip string
      // contents, so the brace would desync depth attribution if not guarded.
      defaultsBody: "  label: 'a value with a { brace inside a string',\n  myFeature: {\n    enabled: false,\n  },",
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'destructive', reason: 'kills things; off for everyone by design' },",
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('brace-in-string in defaults block');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C (e) golden-path: the resolver reproduces the HAND-AUTHORED dotted-path list, in source order, for EVERY current `enabled: false` line in the real ConfigDefaults (regeneration FORBIDDEN — edit by hand)', () => {
    // ────────────────────────────────────────────────────────────────────────
    // DRIFT CANARY. This list is HAND-AUTHORED by reading src/config/ConfigDefaults.ts
    // directly. It is NOT a vitest snapshot and MUST NEVER be regenerated from the
    // resolver's own output (a snapshot regenerated from the resolver asserts
    // output == output and would bless any misattribution). Updating it is a manual
    // edit on a CODEOWNERS-reviewed path. If this fails, EITHER ConfigDefaults
    // changed (update the list by hand after verifying the new paths) OR the
    // attributor regressed (fix the attributor).
    // ────────────────────────────────────────────────────────────────────────
    // The list holds dotted paths in SOURCE ORDER, not line numbers: a block inserted
    // above (comments, an `enabled: true` default, a dev-gated block) shifts lines but
    // changes no path, so it no longer breaks this canary (ledger B49: a line-keyed map
    // turned the 13 Dec 2026 joint screen red on a pure insertion). Each attributed line
    // is still checked against the file itself: it must hold a real `enabled: false`.
    // Edit by hand when a dark default is added, removed, renamed or moved past another.
    const EXPECTED_PATHS: readonly string[] = [
      'notifications.selectivity.digest.enabled',
      'remoteDesktop.enabled',
      'monitoring.windowRunLiveness.cadenceExecutor.enabled',
      'monitoring.sessionReaper.enabled',
      'monitoring.agentWorktreeReaper.enabled',
      'monitoring.diskSteward.prune.enabled',
      'monitoring.mcpProcessReaper.enabled',
      'monitoring.agentSleep.enabled',
      'monitoring.correctionLearning.enabled',
      'monitoring.apprenticeshipCycleSla.enabled',
      'monitoring.geminiCapacityEscalation.enabled',
      'monitoring.greenPrAutoMerge.enabled',
      'threadline.a2aCheckIn.enabled',
      'mentor.enabled',
      'mentor.autonomousFix.enabled',
      'mentee.enabled',
      'multiMachine.placement.signedPlacement.send.enabled',
      'multiMachine.placement.signedPlacement.receive.enabled',
      'multiMachine.leaseSelfHeal.staleHolderTakeover.enabled',
      'multiMachine.leaseSelfHeal.silentStandbyRelinquish.enabled',
      'multiMachine.leaseSelfHeal.soloCaptainHold.enabled',
      'multiMachine.leaseSelfHeal.preferredCaptainHandback.enabled',
      'multiMachine.sessionPool.enabled',
      'multiMachine.sessionPool.ownershipCheckedSpawn.enabled',
      'multiMachine.sessionPool.inboundQueue.enabled',
      'multiMachine.sessionPool.holdForStability.enabled',
      'multiMachine.stateSync.sessionTranscripts.enabled',
      'multiMachine.stateSync.threadlinePairing.enabled',
      'autonomousSessions.codexTaskContinuation.enabled',
      'cartographer.freshnessSweep.enabled',
      'subscriptionPool.assistedRelogin.enabled',
    ];
    expect(goldenPathProblems(CONFIG_DEFAULTS, EXPECTED_PATHS)).toEqual([]);
  });

  it('Assertion C (e) insertion: a block that adds no dark default leaves the golden check passing; a new dark default still fails it', () => {
    const real = fs.readFileSync(CONFIG_DEFAULTS, 'utf-8');
    const expected = attributeEnabledFalsePaths(CONFIG_DEFAULTS).paths.sort((a, b) => a.line - b.line).map((p) => p.dottedPath);
    const anchor = 'const SHARED_DEFAULTS: Record<string, unknown> = {\n';
    expect(real.includes(anchor)).toBe(true);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dark-gate-shift-'));
    try {
      const file = path.join(dir, 'ConfigDefaults.ts');
      const insert = (block: string) => fs.writeFileSync(file, real.replace(anchor, anchor + block));
      // Seven lines above every mapped row: comments, an enabled: true default, a nested block.
      insert([
        '  // shift probe: comments and defaults that carry no dark default',
        '  // (the kind of insertion that failed the 13 Dec 2026 joint screen)',
        '  shiftProbeOn: { enabled: true },',
        '  shiftProbeNested: {',
        '    dryRun: true,',
        '  },',
        '  shiftProbeMs: 1000,',
        '',
      ].join('\n'));
      expect(goldenPathProblems(file, expected)).toEqual([]);
      // The same insertion with a dark default is still caught by name.
      insert(['  shiftProbeDark: {', '    enabled: false,', '  },', ''].join('\n'));
      const problems = goldenPathProblems(file, expected);
      expect(problems.join('\n')).toContain('unexpected [shiftProbeDark.enabled]');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  });

  it('Assertion C (g) destructive-not-gated: the three reapers are in DARK_GATE_EXCLUSIONS and NOT in DEV_GATED_FEATURES', () => {
    const gatedPaths = new Set(DEV_GATED_FEATURES.map((f) => f.configPath));
    const excludedPaths = new Set(DARK_GATE_EXCLUSIONS.map((e) => e.configPath));
    for (const p of [
      'monitoring.mcpProcessReaper.enabled',
      'monitoring.sessionReaper.enabled',
      'monitoring.agentWorktreeReaper.enabled',
    ]) {
      expect(excludedPaths.has(p), `${p} must be in DARK_GATE_EXCLUSIONS`).toBe(true);
      expect(gatedPaths.has(p), `${p} must NOT be in DEV_GATED_FEATURES (it is destructive)`).toBe(false);
    }
    // And each is classified `destructive`.
    for (const p of [
      'monitoring.mcpProcessReaper.enabled',
      'monitoring.sessionReaper.enabled',
      'monitoring.agentWorktreeReaper.enabled',
    ]) {
      const entry = DARK_GATE_EXCLUSIONS.find((e) => e.configPath === p)!;
      expect(entry.category).toBe('destructive');
    }
  });

  it('every DEV_GATED_FEATURES entry carries a non-trivial justification (the human-gate backstop)', () => {
    for (const f of DEV_GATED_FEATURES) {
      expect(typeof f.justification, `${f.name} justification`).toBe('string');
      expect(f.justification.replace(/\s/g, '').length, `${f.name} justification length`).toBeGreaterThanOrEqual(12);
    }
  });

  // ── CMT-1438 (DEV-AGENT-DARK-GATE-TEETH): the retired catch-all + new category ──

  it('VALID_CATEGORIES retires `deliberate-fleet-default` and adds `action-bearing` (the closed concrete-reason set)', () => {
    expect(VALID_CATEGORIES.has('deliberate-fleet-default')).toBe(false);
    expect(VALID_CATEGORIES.has('action-bearing')).toBe(true);
    // The full valid set is exactly the 5 concrete reasons.
    expect([...VALID_CATEGORIES].sort()).toEqual(
      ['action-bearing', 'cost-bearing', 'destructive', 'optional-integration', 'structural-stub'],
    );
  });

  it('Assertion C: the retired `deliberate-fleet-default` category now FAILS, and the fix points to DEV_GATED_FEATURES', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'deliberate-fleet-default', reason: 'off because we said so, no concrete reason' },",
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('C: invalid exclusion category');
      // The fix message names the concrete categories AND points safe-on-dev
      // features to DEV_GATED_FEATURES (spec D2).
      expect(out).toContain('DEV_GATED_FEATURES');
      expect(out).toContain('action-bearing');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C: the new `action-bearing` category is ACCEPTED', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'action-bearing', reason: 'auto-sends a user-facing Telegram escalation when live' },",
    });
    try {
      const { code } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(0);
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C count-match guard: a backtick/template-literal reason TRIPS the escaped-validation assertion (fail-loud, not silent skip)', () => {
    // The exact silent-skip hole the guard closes: the path regex parses the
    // configPath (so the entry is COUNTED), but the entry regex requires a
    // quote-delimited reason, so a backtick reason is invisible to category+reason
    // validation. Without the guard, a bogus category here would pass CI unseen.
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        '  { configPath: \'myFeature.enabled\', category: \'not-a-real-category\', reason: `a backtick reason that the entry regex cannot parse` },',
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(1);
      expect(out).toContain('C: exclusion entry escaped validation');
    } finally {
      cleanup(dir);
    }
  });

  it('Assertion C count-match guard: a well-formed (quote-delimited) exclusion does NOT trip the guard', () => {
    const { dir, env } = writeCFixture({
      defaultsBody: '  myFeature: {\n    enabled: false,\n  },',
      exclusionEntries:
        "  { configPath: 'myFeature.enabled', category: 'action-bearing', reason: 'auto-sends a user-facing escalation when live' },",
    });
    try {
      const { code, out } = runLint([path.join(dir, 'ConfigDefaults.ts')], env);
      expect(code).toBe(0);
      expect(out).not.toContain('escaped validation');
    } finally {
      cleanup(dir);
    }
  });

  it('the 3 D4-held features are EXCLUSIONS with concrete categories (cost-bearing / action-bearing), NOT dev-gated', () => {
    const gatedPaths = new Set(DEV_GATED_FEATURES.map((f) => f.configPath));
    const excl = new Map(DARK_GATE_EXCLUSIONS.map((e) => [e.configPath, e.category]));
    expect(excl.get('monitoring.correctionLearning.enabled')).toBe('cost-bearing');
    expect(excl.get('monitoring.apprenticeshipCycleSla.enabled')).toBe('action-bearing');
    expect(excl.get('monitoring.geminiCapacityEscalation.enabled')).toBe('action-bearing');
    for (const p of [
      'monitoring.correctionLearning.enabled',
      'monitoring.apprenticeshipCycleSla.enabled',
      'monitoring.geminiCapacityEscalation.enabled',
    ]) {
      expect(gatedPaths.has(p), `${p} must NOT be dev-gated`).toBe(false);
    }
  });

  it('the audited-safe migrants still dev-gated ARE in DEV_GATED_FEATURES and NOT in DARK_GATE_EXCLUSIONS', () => {
    const gatedPaths = new Set(DEV_GATED_FEATURES.map((f) => f.configPath));
    const excludedPaths = new Set(DARK_GATE_EXCLUSIONS.map((e) => e.configPath));
    for (const p of [
      'monitoring.parallelWorkSentinel.enabled',
      'monitoring.failureLearning.enabled',
      'monitoring.releaseReadiness.enabled',
      // monitoring.bootHealthBeacon.enabled left this list on 2026-11-16: it graduated to
      // on-for-every-agent (listen early during boot), so it is no longer dev-gated.
    ]) {
      expect(gatedPaths.has(p), `${p} must be dev-gated`).toBe(true);
      expect(excludedPaths.has(p), `${p} must NOT be an exclusion`).toBe(false);
    }
  });

  it('no DARK_GATE_EXCLUSIONS entry uses the retired `deliberate-fleet-default` category', () => {
    for (const e of DARK_GATE_EXCLUSIONS) {
      expect(e.category, `${e.configPath}`).not.toBe('deliberate-fleet-default');
    }
  });
});

/**
 * Assertion A: the gate value does not have to be spelled at the `??`.
 *
 * The shipped matcher requires `.developmentAgent` (or `['developmentAgent']`)
 * LITERALLY after the `??`. Lifting it into a local const first walks past it —
 * while resolving the gate by hand exactly as before. The header declared this
 * limit honestly ("cannot catch arbitrary aliases/wrapper helpers"); instar-codey
 * reproduced it while auditing rename-defeatable checks:
 *
 *     const da = config.developmentAgent;
 *     return enabled ?? !!da;          // exit 0 against the shipped lint
 *
 * Measured before any edit, with a positive control: the direct form exits 1, the
 * aliased form exits 0. The control firing is what makes the evasion verdict mean
 * something.
 *
 * Scope is deliberately the one instar-codey scoped — LOCAL constant aliases of
 * `<expr>.developmentAgent` feeding a `??`. Not wrapper helpers, not dataflow,
 * not cross-module. This lint fails builds, so over-matching is the more
 * expensive error.
 */
describe('Assertion A — the gate value one step away', () => {
  const withFixture = (body: string, run: (file: string) => void): void => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkgate-alias-'));
    const f = path.join(dir, 'someFeature.ts');
    fs.writeFileSync(f, body);
    try { run(f); } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lint-dev-agent-dark-gate.test.ts' });
    }
  };

  it('DEFECT: a local const alias of config.developmentAgent is caught', () => {
    withFixture(
      'export function f(cfg, config) {\n  const da = config.developmentAgent;\n  const enabled = cfg?.enabled ?? !!da;\n  return enabled;\n}\n',
      (f) => {
        const { code, out } = runLint([f]);
        expect(code, `expected a violation; output was:\n${out}`).toBe(1);
        expect(out).toContain('A: hand-rolled gate');
      },
    );
  });

  it('DEFECT: the bracket-access alias is caught too', () => {
    withFixture(
      "export function f(cfg, config) {\n  const da = config['developmentAgent'];\n  return cfg?.enabled ?? !!da;\n}\n",
      (f) => expect(runLint([f]).code).toBe(1),
    );
  });

  it('DEFECT: Boolean(alias) is caught, matching the direct form it mirrors', () => {
    withFixture(
      'export function f(cfg, config) {\n  const da = config.developmentAgent;\n  return cfg?.enabled ?? Boolean(da);\n}\n',
      (f) => expect(runLint([f]).code).toBe(1),
    );
  });

  // ── The other direction. This lint fails builds; flagging correct code costs more.
  it('CONTROL: an alias of something ELSE is not flagged', () => {
    withFixture(
      'export function f(cfg, config) {\n  const other = config.somethingElse;\n  return cfg?.enabled ?? !!other;\n}\n',
      (f) => {
        const { code, out } = runLint([f]);
        expect(code, `only a developmentAgent alias is a hand-rolled gate; output:\n${out}`).toBe(0);
      },
    );
  });

  it('CONTROL: a comment describing the aliased pattern is not flagged', () => {
    withFixture(
      '// e.g. const da = config.developmentAgent; enabled ?? !!da  (dev-gate)\nexport const x = 1;\n',
      (f) => expect(runLint([f]).code).toBe(0),
    );
  });

  it('CONTROL: a name that merely LOOKS like the gate is not flagged', () => {
    // `developmentAgentName` is not `developmentAgent`; the boundary must hold
    // through the alias just as it does at the direct callsite.
    withFixture(
      'export function f(cfg, config) {\n  const da = config.developmentAgentName;\n  return cfg?.enabled ?? !!da;\n}\n',
      (f) => expect(runLint([f]).code).toBe(0),
    );
  });

  it('CONTROL: an alias never used at a `??` is not flagged', () => {
    // Reading the flag is legal. Resolving the GATE by hand is what is banned.
    withFixture(
      'export function f(config) {\n  const da = config.developmentAgent;\n  return da ? "dev" : "fleet";\n}\n',
      (f) => expect(runLint([f]).code).toBe(0),
    );
  });
});
