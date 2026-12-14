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

/** Run the lint's real attributor over the REAL ConfigDefaults.ts → { line→path }. */
function attributeRealConfigDefaults(): Record<string, string> {
  const { paths, error } = attributeEnabledFalsePaths(
    path.join(ROOT, 'src', 'config', 'ConfigDefaults.ts'),
  );
  if (error) throw new Error(`attribution error: ${error}`);
  const out: Record<string, string> = {};
  for (const { line, dottedPath } of paths) out[String(line)] = dottedPath;
  return out;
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

  it('Assertion C (e) golden-path: the resolver reproduces the HAND-AUTHORED dotted-path map for EVERY current `enabled:` line in the real ConfigDefaults (regeneration FORBIDDEN — edit by hand)', () => {
    // ────────────────────────────────────────────────────────────────────────
    // DRIFT CANARY. This map is HAND-AUTHORED by reading src/config/ConfigDefaults.ts
    // directly. It is NOT a vitest snapshot and MUST NEVER be regenerated from the
    // resolver's own output (a snapshot regenerated from the resolver asserts
    // output == output and would bless any misattribution). Updating it is a manual
    // edit on a CODEOWNERS-reviewed path. If this fails, EITHER ConfigDefaults
    // changed (update the map by hand after verifying the new paths) OR the
    // attributor regressed (fix the attributor).
    // ────────────────────────────────────────────────────────────────────────
    // WS1.3 reconcile: the seamlessness block gained the 7-line
    // ws13Reconcile/ws13DryRun/ws13TickMs sub-block, shifting every entry at or
    // after multiMachine.sessionPool by +7. Verified by hand against
    // ConfigDefaults.ts after the post-#1079 merge.
    // CMT-1438 (DEV-AGENT-DARK-GATE-TEETH): 4 paths LEFT this map because their
    // `enabled: false` literal was REMOVED from ConfigDefaults so the dev-gate
    // resolves them live (they moved to DEV_GATED_FEATURES): bootHealthBeacon,
    // parallelWorkSentinel, failureLearning, releaseReadiness — they have NO
    // attributed path now (dev-gated). The 3 D4-held additions
    // (correctionLearning=cost-bearing, apprenticeshipCycleSla/geminiCapacityEscalation
    // =action-bearing) KEEP their `enabled: false` and stay in this map.
    // REBASE onto upstream/main @ v1.3.538 (credential-repointing Step 5/6 #1128/#1130
    // + build-session-yield-safety #1129): those PRs added ConfigDefaults blocks above
    // mcpProcessReaper (yieldSafety is dev-gated → NO new attributed path), shifting
    // every entry from mcpProcessReaper down by +13; sessionReaper/agentWorktreeReaper
    // unchanged. Every line below RE-VERIFIED by hand via the attributor against the
    // MERGED ConfigDefaults.ts (each maps to a real `enabled: false,` line).
    // tmux-event-loop-resilience Increment 1 (2026-06-22): a new `tmuxResilience`
    // block + a dev-gated `degradedTmuxGuard` block (~29 lines total) were inserted
    // near the TOP of SHARED_DEFAULTS (above sessionReaper). BOTH OMIT the `enabled:`
    // literal (dev-gated via resolveDevAgentGate — a hardcoded `false` would dark dev
    // agents, the #1001 anti-pattern), so they add NO new attributed path; they only
    // shift EVERY `enabled: false` line below them DOWN by +29. The attributed path
    // SET is UNCHANGED (still 22 entries, same dotted paths) — only line numbers moved.
    // RE-VERIFIED by hand via the attributor on the edited ConfigDefaults (path set
    // identical, uniform +29 shift, no new entries).
    // F5 interactive-priority-lane (2026-06-26): added a 6-line
    // `intelligence.spawnCap.interactivePriority` block (NO `enabled` literal — rides
    // the dev-gate, NO new attributed path), shifting every key below it DOWN by +6.
    // RE-VERIFIED via the attributor.
    // REBASE onto JKHeadley/main @ v1.3.711 (U4.3+U4.5 #1323 + tone-gate #1325):
    // main inserted monitoring.ropeHealth (+14, OMITS enabled — dev-gated) near the
    // top and multiMachine.meshTransport.ropeRecoveryProbe (~25 lines, OMITS enabled
    // — dev-gated) above sessionPool. NEITHER adds an attributed path; they shift
    // every `enabled: false` line below them. Every key below RE-VERIFIED via the
    // attributor against the MERGED ConfigDefaults (25 entries, each a real
    // `enabled: false,` line).
      // duplicate-session-standdown (2026-08-18, this PR): the
      // `monitoring.standDown` defaults block (18 lines: comment + dryRun +
      // seven tuning knobs) was inserted above monitoring.sessionReaper. It
      // OMITS the `enabled` literal (dev-gated via resolveDevAgentGate — a
      // hardcoded `false` would dark dev agents, the #1001 anti-pattern), so it
      // adds NO attributed path — it only shifts every `enabled: false` line
      // below it DOWN by +18. Path SET unchanged (still 25 entries, same dotted
      // paths); every shifted line RE-VERIFIED by hand against the edited
      // ConfigDefaults (each maps to a real `enabled: false,` in its named
      // block; uniform +18 shift, no new/removed entries).
    // jev-signal-live (2026-09-29): a 6-line `intelligence.jevSignalLive` block
    // (OMITS `enabled` — dev-gated, NO new attributed path) was inserted at the top
    // of the intelligence block, shifting every entry below it DOWN by +6.
    // RE-VERIFIED by hand: the first entry moved 118 → 124 in ConfigDefaults.ts.
    // jev-circles-shadow (2026-09-30): a 6-line `intelligence.jevCirclesShadow` block
    // (OMITS `enabled` — dev-gated, NO new attributed path) inserted right after
    // jevSignalLive, shifting every entry below it DOWN by +6.
    // RE-VERIFIED by hand: the first entry moved 124 → 130 in ConfigDefaults.ts.
    // threadline-encryption-ships-on (2026-10-20): an 18-line block (comments +
    // `threadline.encryptToPinned: { enabled: true }` + `threadline.refuseDowngrade:
    // { enabled: true }`) was added at the end of the threadline block. `enabled: true`
    // adds NO attributed path; every entry from mentor.enabled down shifts by +18.
    // RE-VERIFIED by hand: each shifted line (1052 … 2219) is a real `enabled: false,`.
    // jev-review-flag-shadow (2026-10-05): a 6-line `intelligence.jevReviewFlagShadow`
    // block (OMITS `enabled` — dev-gated, NO new attributed path) inserted right after
    // jevCirclesShadow, shifting every entry below it DOWN by +6.
    // RE-VERIFIED by hand: the first entry moved 130 → 136 in ConfigDefaults.ts.
    // a2a-single-agent-identity §3 (2026-10-09): the `threadline` block gained the
    // 15-line peerDarkNotice sub-block (no `enabled:` line — dev-gated via
    // DEV_GATED_FEATURES), shifting every entry after line 979 by +15. Verified by
    // hand against ConfigDefaults.ts (mentor.enabled now 1026, prGate.classClosure 1138,
    // multiMachine.leaseSelfHeal.staleHolderTakeover 1254).
    // maturation-followthrough-fix Standards A+B (2026-10-23, this PR): the
    // `monitoring.growthAnalyst` block gained a 7-line `darkFlagInventory`
    // sub-block (6 comment lines + `darkFlagInventory: { dryRun: true }`) right
    // after `digestSendOnCalmWeeks`. It OMITS the `enabled` literal (it rides
    // resolveDevAgentGate — a hardcoded `false` would dark dev agents, the
    // #1001 anti-pattern this lint exists to catch; it caught exactly that on
    // the first draft of this change), so it adds NO attributed path — it only
    // shifts every `enabled: false` line at or below line 757 DOWN by +7. Path
    // SET unchanged (still 28 entries, same dotted paths); every shifted line
    // RE-VERIFIED by hand against the edited ConfigDefaults (each remains a real
    // `enabled: false,` in its named block; uniform +7 shift, nothing added or
    // removed).
    // retire-staged-features-2026-10-25 (CMT-1004): four default blocks were
    // DELETED from ConfigDefaults.ts, none of which carried an attributed path of
    // its own except the last two: `intelligence.jevReviewFlagShadow` (-6 lines,
    // top of the file: every row from windowRunLiveness down shifts -6);
    // `multiMachine.sessionPool.moveIntent` (-18 lines under sessionPool: the
    // sessionPool sub-entries and everything after shift a further -18, i.e. -24);
    // `cartographer.conformanceAudit.llmEnrichment` + `cartographer.subtreeNav.llmRerank`
    // (their two `enabled: false` rows are REMOVED from the map — the structural
    // stubs are retired with their DARK_GATE_EXCLUSIONS rows; -9 and -6 lines);
    // and `topicProfiles.intentClassifier` (-21 lines, no `enabled:` literal). Path
    // SET is now 26 entries (28 - 2). After the 2026-10-28 merge of main the 26
    // attributed rows sit at 141, 394, 452, 571, 585, 656, 787, 795, 825, 891,
    // 1064, 1076, 1091, 1176, 1292, 1296, 1303, 1313, 1552, 1585, 1595, 1624,
    // 1885, 1952, 2080, 2179 — each a real `enabled: false,` in its named block
    // (the map below is checked against the live file by attributeRealConfigDefaults).
    // Fleet reporting shortens the heartbeat defaults block by five lines.
    // Every later literal below was checked against its named config block;
    // the path set and the first two rows are unchanged.
    // reaper-orphan-ppid-and-closeout-gate-default: a 3-line
    // `closeoutLivenessGate: true` (with its comment) is inserted after
    // sessionReaper's `dryRun` (line 434), so every row below 434 shifts +3.
    const EXPECTED: Record<string, string> = {
      // skill-learning-sentinel slice 0 (2026-11-06): `SKILL_LEARNING_DEFAULTS` (24 lines,
      // an exported const ABOVE SHARED_DEFAULTS — its `enabled: false` is the kill switch
      // of a staged feature with a ladder entry, and the attributor does not read it) plus
      // the 2-line `monitoring.skillLearning` reference inside `monitoring` shift every
      // row by +24 above that reference (line 728) and +26 below it. Path SET unchanged
      // (still 28 entries); RE-VERIFIED via attributeEnabledFalsePaths on the edited file.
      // The six-line remoteDesktop default adds one dark path and shifts all later rows.
      // Quiet by Default adds one new explicit opt-in digest and shifts the existing rows by eleven.
      // web-chat-durable-outbox adds a 3-line mobilePairing.browser outbox default (2 comment lines + 1)
      // at the top of SHARED_DEFAULTS; it has no `enabled:` literal, so every row shifts by +3.
      '64': 'notifications.selectivity.digest.enabled',
      '74': 'remoteDesktop.enabled',
      // Line->attributed-path map for every `enabled: false` literal in
      // ConfigDefaults.ts. REGENERATED via attributeEnabledFalsePaths on the
      // MERGED ConfigDefaults after rebasing echo/hubcommands-llm onto upstream/main
      // (which now carries #1367's move-intent conversion). Two dev-gated blocks that
      // OMIT `enabled` (so add NO attributed path, only shift the lines below them):
      //   (a) threadline.hubIntent (Conversion #3, docs/specs/keyword-intent-conversions-1-and-3.md,
      //       +20 lines) inserted after threadline.verifiedPairing — shifts everything
      //       from mentor.enabled onward DOWN;
      //   (b) multiMachine.sessionPool.moveIntent (#1367,
      //       docs/specs/nickname-move-intent-llm-rebuild.md, +18 lines) inserted under
      //       sessionPool — shifts the sessionPool sub-entries + everything after DOWN.
      // Still 25 attributed paths (none added or removed); every entry maps to a real
      // `enabled: false,` line in its named block.
      // doorway-model-registry inc3 (2026-07-04, PR #1377): the config-knob migration
      // seeds a `maintenance.doorwayScan` defaults block (~22 lines) near the TOP of
      // SHARED_DEFAULTS (above monitoring.sessionReaper). Per spec D6 (deny-wins) it
      // OMITS the `enabled` literal, so it adds NO attributed path — it only shifts
      // EVERY `enabled: false` line below it DOWN by +22. Path SET unchanged (still 25
      // entries, same dotted paths); RE-VERIFIED via attributeEnabledFalsePaths on the
      // edited ConfigDefaults (uniform +22 shift, no new/removed entries).
      // external-hog-zombie-autokill-sentinel (2026-07-04, PR #1370): the
      // `monitoring.externalHogSentinel` defaults block (28 lines, at line 359 between
      // agentWorktreeReaper and mcpProcessReaper) OMITS the `enabled` literal (it rides
      // resolveDevAgentGate — a hardcoded `false` would dark dev agents, the #1001
      // anti-pattern; the KILL side is separately gated by the PIN arm marker, never
      // config). It adds NO attributed path — it only shifts every `enabled: false`
      // line below it DOWN by +28. Path SET unchanged (still 25 entries, same dotted
      // paths); RE-VERIFIED by hand against the edited ConfigDefaults (each shifted
      // line remains a real `enabled: false,` in its named block; uniform +28 shift,
      // no new/removed entries).
      // dashboard-live-insights (2026-07-09, this PR): the `dashboard.liveInsights`
      // default sub-block (17 lines: 9 comment + `dashboard:{ liveInsights:{ dryRun,
      // ttlSeconds, maxLines, llmTimeoutMs } }`) was inserted at the TOP of
      // SHARED_DEFAULTS (right after `maintenance`), ABOVE every attributed row. It
      // OMITS `enabled` (it rides resolveDevAgentGate — a hardcoded `false` would
      // dark dev agents, the #1001 anti-pattern), so it adds NO attributed path — it
      // only shifts every `enabled: false` line below it DOWN by +17. Path SET
      // unchanged (still 25 entries, same dotted paths); RE-VERIFIED via
      // attributeRealConfigDefaults on the edited ConfigDefaults (uniform +17 shift,
      // no new/removed entries).
      //
      // non-gating-swap-timeout (2026-07-10): a 6-line numeric timeout default
      // (`intelligence.nonGatingSwapTimeoutMs`, no `enabled` literal) was inserted
      // above monitoring. It adds NO attributed dark-gate path and shifts every
      // existing `enabled: false` row below it DOWN by +6.
      // autonomous-throughput-floor adds a 5-line fleet-dark default block above
      // the existing monitoring gates. Its `enabled` value is true only inside the
      // development-agent override and adds no attributed `enabled: false` row.
      // SingleMachineFailoverGapDetector wiring (increment 2) inserts a ~10-line
      // `monitoring.singleMachineFailoverGap: { dryRun: true }` default block above
      // the monitoring gates — `enabled` OMITTED (rides resolveDevAgentGate), so it
      // adds NO attributed row and shifts EVERY row below it DOWN by +10.
      // MissingLoginSessionDetector wiring (increment 2, #1561) inserts a ~10-line
      // `monitoring.missingLoginSession: { dryRun: true }` default block above the
      // monitoring gates — `enabled` OMITTED (rides resolveDevAgentGate), so it adds
      // NO attributed row and shifts EVERY row below it DOWN by +10.
      // SessionPoolFailoverRunner wiring (drive10, this PR) inserts a 15-line
      // `multiMachine.sessionPool.failoverRunner: { dryRun, tickIntervalMs,
      // checkTimeoutMs }` default block INSIDE the sessionPool block (below the
      // holdForStability row) — `enabled` OMITTED (rides resolveDevAgentGate), so it
      // adds NO attributed row and shifts ONLY the 4 rows BELOW that insertion
      // (threadlinePairing + the three cartographer rows) DOWN by +15. So the rows
      // above sessionPool carry only the +10 (missingLogin) shift; the 4 trailing
      // rows carry BOTH (+10 and +15). RE-VERIFIED via attributeRealConfigDefaults on
      // the rebased ConfigDefaults (25 entries, none added/removed).
      // goalRealignment adds a 12-line, dev-gated, dry-run-only monitoring
      // default block above the existing dark rows. It rides the parent dev
      // gate and adds no `enabled: false` literal, so all audited rows shift +12.
      // job-cost-reduction adds an 11-line exported first-wave slug list above
      // SHARED_DEFAULTS. Its jobs block is after every dark row and adds no
      // `enabled: false` literal. Verified every existing row at +10 against
      // ConfigDefaults.ts; the attributed path set remains unchanged.
      // CMT-1004 retire bundle (rebased on main): removing the jevReviewFlagShadow
      // default (-6) and the cartographer llmEnrichment/llmRerank blocks shifts
      // later rows up; re-attributed from the merged ConfigDefaults, path set unchanged
      // except the two retired cartographer rows.
      '185': 'monitoring.windowRunLiveness.cadenceExecutor.enabled',
      '433': 'monitoring.sessionReaper.enabled',
      '494': 'monitoring.agentWorktreeReaper.enabled',
      // disk-steward (2026-11-08, PR #2951): the 21-line `monitoring.diskSteward`
      // block sits right after agentWorktreeReaper. Its `prune.enabled: false` is a
      // real dark default (cache deletion, off for everyone; the update migration
      // writes an explicit true on development agents only) and is registered in
      // DARK_GATE_EXCLUSIONS as destructive — so it ADDS one attributed row here,
      // and every row below it shifts by +21. RE-VERIFIED via attributeEnabledFalsePaths
      // on the merged ConfigDefaults (28 -> 29 entries, uniform +21 shift below 509).
      '517': 'monitoring.diskSteward.prune.enabled',
      '636': 'monitoring.mcpProcessReaper.enabled',
      '650': 'monitoring.agentSleep.enabled',
      '721': 'monitoring.correctionLearning.enabled',
      // Claim Verification v1 adds a six-line completion-claim provider-policy
      // default above these rows. It introduces no new `enabled: false` literal,
      // so the hand-audited path set is unchanged and later rows shift by +6.
      '854': 'monitoring.apprenticeshipCycleSla.enabled',
      '862': 'monitoring.geminiCapacityEscalation.enabled',
      '892': 'monitoring.greenPrAutoMerge.enabled',
      // red-pr-watchdog (2026-07-09): a 4-line `redPrWatchdog` default sub-block
      // (3 comment lines + `redPrWatchdog: { enabled: true, ... }`) was inserted
      // INSIDE the greenPrAutoMerge block, BELOW its `enabled: false` (668). It
      // OMITS an `enabled: false` literal (its `enabled: true` is not a dark-gate
      // row), so it adds NO attributed path — it only shifts every `enabled: false`
      // line below it DOWN by +4. Path SET unchanged (still 25 entries, same dotted
      // paths); RE-VERIFIED via attributeEnabledFalsePaths on the edited
      // ConfigDefaults (uniform +4 shift, no new/removed entries).
      // greenPrAutoMerge.agentNamespace adds an explicit four-line namespace
      // default/comment below that block's own dark `enabled` row. It adds no
      // `enabled: false` literal, so every later attribution shifts by +4.
      // a2a-single-agent-identity (CMT-706): an 8-line `agentIdentity: { adoption:
      // { enabled: true } }` default block (5 comment lines + 3) was inserted ABOVE
      // threadline. Its `enabled: true` is a fleet-live kill switch, not a dark-gate
      // row, so it adds NO attributed path and shifts every row below it DOWN by +8.
      // Hand-verified against `grep -n 'enabled: false' src/config/ConfigDefaults.ts`
      // on the merged branch: 879, 1019, 1031, 1046, 1131, 1247, 1251, 1258, 1268,
      // 1505, 1556, 1566, 1595, 1856, 1923, 2051, 2096, 2121, 2186.
      // reaper-removal-out-of-process adds a 2-line net `reapIntervalMs` hourly default (+ comment)
      // in agentWorktreeReaper; no dark row is added and every later row shifts by +2.
      '958': 'threadline.a2aCheckIn.enabled',
      // a2a-inbound-id-ledger adds a 9-line dev-gated `threadline.inboundIdLedger`
      // block (omits `enabled`); no dark row is added, later rows shift by +9.
      '1131': 'mentor.enabled',
      // mentor.visibleEcho is a fleet-on child setting under the existing dark
      // mentor gate. It adds no `enabled: false` row and shifts every later
      // attribution down by one; the hand-audited dotted-path set is unchanged.
      '1143': 'mentor.autonomousFix.enabled',
      '1158': 'mentee.enabled',
      // evolutionActions.autoExpiry adds a 10-line fleet-on/dry-run-first block;
      // no dark row is added, and every later attribution shifts by +10.
      // undatedResurfacer adds a further 15-line dev-gated block that omits
      // `enabled`, so it also shifts later rows without adding a dark default.
      // retire-unharmful-gates (2026-12-08): the 9-line prGate.classClosure default
      // block is DELETED (its row is removed: nothing reads the flag any more), so
      // every row below it shifts -9; the 7-line sessionPool.commitmentCustodyTransfer
      // block (no `enabled:` literal, never read by runtime code) is also deleted, so
      // rows below it shift a further -7 (-16 total). RE-VERIFIED with
      // `grep -n 'enabled: false' src/config/ConfigDefaults.ts` on the edited file.
      // +21 lines below: spec #3's multiMachine.seamlessOrchestrator dev-gated
      // sub-block (docs/specs/llm-seamlessness-orchestrator.md) was inserted at the
      // TOP of the multiMachine block; it OMITS `enabled` (rides resolveDevAgentGate),
      // adds no map row, and shifts every subsequent `enabled:` line by +21.
      // Mutual SSH adds a 12-line dev-gated, dry-run-first block at the top of
      // multiMachine. It has no `enabled: false` literal and therefore shifts
      // every subsequent attribution without changing the audited path set.
      // ACT-897 peerExecution adds an 8-line dev-gated dry-run block.
      // Server-down recovery adds four tuning/comment lines with enabled omitted.
      // Hand-checked each affected enabled:false line below in ConfigDefaults.
      // signed-helper-placement: a 16-line block at the top of multiMachine (4 comment lines and a
      // 12-line `placement.signedPlacement` default with separate send/receive switches, each an
      // action-bearing DARK_GATE_EXCLUSIONS entry) adds these two rows and shifts every row below by +16.
      '1274': 'multiMachine.placement.signedPlacement.send.enabled',
      '1277': 'multiMachine.placement.signedPlacement.receive.enabled',
      '1370': 'multiMachine.leaseSelfHeal.staleHolderTakeover.enabled',
      '1374': 'multiMachine.leaseSelfHeal.silentStandbyRelinquish.enabled',
      '1381': 'multiMachine.leaseSelfHeal.soloCaptainHold.enabled',
      '1391': 'multiMachine.leaseSelfHeal.preferredCaptainHandback.enabled',
      // job-claim cutover readiness adds two explanatory lines above sessionPool.
      '1630': 'multiMachine.sessionPool.enabled',
      // #1367's moveIntent dev-gated sub-block was inserted under sessionPool
      // (docs/specs/nickname-move-intent-llm-rebuild.md); it OMITS `enabled` (rides
      // resolveDevAgentGate), adds no map row, and shifts the subsequent lines.
      '1665': 'multiMachine.sessionPool.ownershipCheckedSpawn.enabled',
      '1675': 'multiMachine.sessionPool.inboundQueue.enabled',
      '1704': 'multiMachine.sessionPool.holdForStability.enabled',
      // native-conversation-any-machine-access §3f: the 7-line `stateSync.sessionTranscripts` block
      // (an explicit dark default, a DARK_GATE_EXCLUSIONS entry) adds this row and shifts every row below by +7.
      '1866': 'multiMachine.stateSync.sessionTranscripts.enabled',
      // replicated-journal-compaction adds a 5-line compaction default block
      // above stateSync. It uses `run:false` (not an `enabled` gate), so the
      // attributed path set is unchanged and the four rows below shift by +5.
      // ownership-gated-spawn (2026-07-11): four dev-gated sub-blocks
      // (ownershipGatedSpawn / duplicateReconciler / judgmentArbiters /
      // commitmentCustodyTransfer) inserted under sessionPool — each OMITS
      // `enabled` (rides resolveDevAgentGate), adds NO map row, and shifts
      // stateSync.threadlinePairing by +37. Tier 1.4 adds the four-line
      // enforceLiveOwner default/comment without adding an `enabled:` row.
      // The three top-level blocks (ownerDarkLadder / provenance / standards,
      // +32 lines, no `enabled:` literals) shift the cartographer rows below.
      // +15 below the #1561 baseline: this row is BELOW the failoverRunner insert,
      // so it carries both the +10 (missingLogin) and +15 (failoverRunner) shifts.
      '1965': 'multiMachine.stateSync.threadlinePairing.enabled',
      // commitment-auto-expiry (2026-07-10): a 6-line `commitments.autoExpiry`
      // default sub-block was inserted above `promiseBeacon`/`cartographer`.
      // Its `enabled: true` literal is an explicit fleet-on default, not a dark
      // default, so it adds NO attributed dark-gate row; it shifts the cartographer
      // `enabled: false` rows below it DOWN by +6.
      // PromiseBeacon's four-line default-silent user-output boundary adds no
      // `enabled:` row, so only the three cartographer rows below it shift +4.
      // Below the failoverRunner insert → both +10 (missingLogin) and +15 shifts.
      '2032': 'autonomousSessions.codexTaskContinuation.enabled',
      // promise-review-and-priority: a 13-line `commitments.promiseReview` block
      // (enabled omitted for the dev gate) shifts the two rows below by +13.
      '2173': 'cartographer.freshnessSweep.enabled',
      // Assisted relogin is intentionally fleet-dark until a per-agent
      // promotion; the exclusion registry classifies it as action-bearing.
      // The default-on subscriptionPool.wallRescue block above it (+9 lines,
      // `enabled: true`, no dark-gate row) shifts it down. Attribution adds
      // seven more lines, without a new enabled:false row: 2202 + 7 = 2209,
      // then +13 for the promiseReview block, then +1 for
      // topicProfiles.proposalConfirmTtlMs (#4222) above it.
      '2289': 'subscriptionPool.assistedRelogin.enabled',
    };
    const actual = attributeRealConfigDefaults();
    expect(actual).toEqual(EXPECTED);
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
