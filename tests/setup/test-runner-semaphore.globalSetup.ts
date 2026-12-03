/**
 * test-runner-semaphore.globalSetup — THE CHOKEPOINT of the test-runner
 * concurrency bound (spec §2.2). Rides inside every root vitest config (wired
 * by tests/setup/test-runner-bound.config-eval.ts), so every invocation path
 * that loads a config is bounded — package scripts, husky pre-push, editor
 * integrations, ad-hoc `npx vitest`.
 *
 * THIN CALLER (spec L12): all lock/holders/ledger machinery lives in
 * src/core/hostTestRunnerSemaphore.ts; this file decides skip-vs-acquire,
 * prints the deterministic per-run line, and returns the release teardown.
 *
 * SHIP POSTURE IS DRY-RUN (operator-ratified): full bookkeeping, zero
 * enforcement side-effects — a run that WOULD block logs `would-block` and
 * admits. Nothing here can block at ship time; blocking exists only behind
 * the tuning-file `enforcing` flip (§2.9/§4).
 *
 * FAIL-OPEN (§1.1): any unexpected internal error admits the run with a loud
 * WARN — the chokepoint must never wedge `git push` or a `/build` gate.
 */

import fs from 'node:fs';

import type { GlobalSetupContext } from 'vitest/node';

import {
  HostTestRunnerSemaphore,
  TestRunnerCapacityTimeoutError,
  TestRunnerStormCeilingError,
  checkTuningBaseline,
  resolveAcquireBudgetMs,
  type TestLane,
  type TestPosture,
} from '../../src/core/hostTestRunnerSemaphore.js';
import {
  analyzeVitestArgv,
  checkNestedUnderHolder,
  deriveRunClass,
  isAgentContext,
  isCiEnvironment,
  isKillSwitchOff,
  resolvedPoolBound,
} from '../../src/core/testRunnerRunClassifier.js';

/** Braille spinner char — matches the silence/load-stall sentinels' liveActivity
 * indicator (§2.10: the wait must not read as a hang). */
const WAIT_SPINNER = '⠹';

type HeldFlagMap = Map<TestLane, { id: string; pid: number }>;

/** Process-global one-slot-per-process flag, LANE-SCOPED (§2.5). */
function heldFlags(): HeldFlagMap {
  const g = globalThis as Record<string, unknown>;
  if (!(g['__instarTestRunnerHeld'] instanceof Map)) {
    g['__instarTestRunnerHeld'] = new Map();
  }
  return g['__instarTestRunnerHeld'] as HeldFlagMap;
}

function line(msg: string): void {
  try {
    process.stderr.write(`[test-runner-bound] ${msg}\n`);
  } catch {
    /* @silent-fallback-ok: stderr write failure is unrecoverable noise */
  }
}

/**
 * Map the shared detector's result onto the escalation lines, or null when it does not apply.
 *
 * EXPORTED AND PURE so it can be tested against the detector's REAL output shape. The first version
 * of this inlined the mapping inside a best-effort try/catch and guessed the field names (`id`
 * instead of `pattern`, an array instead of `{findings}`). The catch then swallowed the resulting
 * error, so the escalation silently never printed — a silent fallback hiding a bug, inside a change
 * whose entire subject is warnings that get ignored. It was found by running it and looking, not by
 * the code telling me.
 */
export function sustainedOffEscalationLines(
  detectResult: { findings?: Array<{ pattern?: string; count?: number; threshold?: number }> } | null | undefined,
): string[] | null {
  const hit = detectResult?.findings?.find((f) => f?.pattern === 'sustained-off');
  if (!hit) return null;
  const count = Number(hit.count);
  const threshold = Number(hit.threshold);
  // A finding missing its numbers must produce NOTHING, not "self-disable #0 … threshold 0".
  // Defaulting them to 0 made `count < threshold` false and emitted a confident nonsense warning —
  // caught by the malformed-input test, which is precisely why that test asserts on junk rather
  // than only on the happy path. A degenerate input must not yield an authoritative-looking line.
  if (!Number.isFinite(count) || !Number.isFinite(threshold)) return null;
  if (threshold <= 0 || count < threshold) return null;
  return [
    '',
    `WARN: this is self-disable #${count} on this host within the detector's window (threshold ${threshold}).`,
    'WARN: that is no longer an exception — it is the pattern the detector exists to find.',
    'WARN: `instar dev:preflight` FAILS on this signature, so it will surface later whether or not it is noticed now.',
  ];
}

/**
 * How many times has this host ALREADY self-disabled the bound recently?
 *
 * WHY THIS EXISTS. The skip line below is deterministic and identical every time. That is right for a
 * single skip and useless for a pattern: on 2026-07-27 an agent disabled the bound 37 times in three
 * hours, saw this exact warning 37 times, and read it as routine test output. The threshold detector
 * caught it — but hours later, via a failing `dev:preflight`, long after every individual decision.
 *
 * **A warning that looks identical on the 1st and the 30th occurrence is not a warning about a
 * pattern.** This surfaces the repetition at the moment of use, the only moment the reader can still
 * choose differently.
 *
 * Reuses the SHARED detector rather than re-counting, so the threshold and window live once and this
 * line can never drift from the preflight verdict. Best-effort: a failure here leaves the
 * deterministic line intact and never affects the run.
 */
async function sustainedOffLines(): Promise<string[] | null> {
  try {
    const mod = await import('../../scripts/lib/test-runner-selfdisable-patterns.mjs');
    const { events } = mod.readLedgerEvents(mod.resolveLedgerPaths(process.env));
    return sustainedOffEscalationLines(mod.detectSelfDisablePatterns(events));
  } catch {
    /* @silent-fallback-ok: the deterministic line above already printed; escalation is additive. */
    return null;
  }
}

async function skipLine(sem: HostTestRunnerSemaphore, reason: string, posture: TestPosture, loud: boolean, extra = ''): Promise<void> {
  // Every skip prints ONE deterministic line naming reason + posture and
  // appends the same to the ledger — an inert bound is never silent (§2.6).
  if (loud) {
    line(`WARN: SKIPPING the host-wide test-runner bound (reason: ${reason}) — posture: ${posture}.${extra ? ` ${extra}` : ''} A self-disabled bound explains more incidents than a broken one.`);
    if (reason === 'off') {
      // AWAITED, not fire-and-forget. The first version used `void …then(…)` and the escalation
      // never printed: globalSetup returns before the promise settles, so the warning about an
      // ignored warning was itself silently dropped. Caught by running it.
      for (const l of (await sustainedOffLines()) ?? []) line(l);
    }
  } else {
    line(`skip (${reason}) — posture: ${posture}${extra ? ` ${extra}` : ''}`);
  }
  try {
    sem.ledger('skip', { reason, loud });
  } catch {
    /* @silent-fallback-ok: ledger append is best-effort (§2.8) */
  }
}

function inferConfigName(ctx: GlobalSetupContext): string {
  const stashed = process.env['__INSTAR_TRB_CONFIG'];
  if (stashed) return stashed;
  const include = JSON.stringify(ctx.config?.include ?? []);
  if (include.includes('tests/integration') && !include.includes('tests/unit')) return 'integration';
  if (include.includes('tests/e2e') && !include.includes('tests/unit')) return 'e2e';
  if (include.includes('tests/contract')) return 'contract';
  return 'unit';
}

export default async function setup(ctx: GlobalSetupContext): Promise<(() => Promise<void>) | void> {
  const sem = new HostTestRunnerSemaphore();
  try {
    const context = sem.resolveContext();
    const posture = context.posture.posture;

    // ── Kill switch (env-only — §2.6) ─────────────────────────────────────
    if (isKillSwitchOff()) {
      await skipLine(sem, 'off', posture, true, 'Unset INSTAR_HOST_TEST_SEMAPHORE to re-arm.');
      return;
    }

    // ── CI exemption (hardened; spoof-suspect contexts are LOUD — §2.6) ──
    if (isCiEnvironment()) {
      const spoofSuspect = isAgentContext();
      await skipLine(sem, 'CI', posture, spoofSuspect, spoofSuspect ? '(CI env in an agent context — a spoofed CI export on a dev host is graded like `off`.)' : '');
      return;
    }

    const argv = analyzeVitestArgv(process.argv);

    // ── list / collect invocations — no-op (never waits or consumes) ─────
    if (argv.isList) {
      await skipLine(sem, 'list', posture, false);
      return;
    }

    // ── watch exemption — kept, but NEVER quiet where it matters (§2.6) ──
    const watchMode = ctx.config?.watch === true || argv.explicitWatch;
    if (watchMode) {
      const defaultedIntoWatch = !argv.explicitWatch; // bare `vitest` in a TTY
      const agentCtx = isAgentContext();
      const loud = defaultedIntoWatch || agentCtx;
      await skipLine(
        sem,
        'watch',
        posture,
        loud,
        defaultedIntoWatch ? 'This run DEFAULTED into watch mode — use `vitest run` for a bounded one-shot.' : agentCtx ? '(watch in an agent-launched context is a labeled-innocent full-suite skip — soak-metered.)' : '',
      );
      return;
    }

    // ── Tuning-mutation visibility (content-hash baseline — §2.9) ─────────
    try {
      const baseline = checkTuningBaseline(sem.paths, context.tuning);
      if (baseline.changed) {
        line(
          `WARN: host-test-runner tuning file CHANGED since last observed${baseline.changedFields.length ? ` — ${baseline.changedFields.join('; ')}` : ''}`,
        );
        sem.ledger('tuning-changed', { changedFields: baseline.changedFields });
      } else if (baseline.established) {
        sem.ledger('tuning-baseline-established', { silent: baseline.silentEstablish });
      }
    } catch {
      /* @silent-fallback-ok: baseline detection is observability, never gates */
    }

    // ── Divergence loudness (bidirectional posture, cap inflation, arm) ───
    if (context.posture.divergence === 'weaker') {
      line(`WARN: resolved posture (${posture}) is WEAKER than the host-uniform authority (${context.posture.authority}) — this process is admitting past the host cap.`);
      sem.ledger('warn', { warnType: 'posture-divergence', direction: 'weaker' });
    } else if (context.posture.divergence === 'stronger') {
      line(`WARN: resolved posture (${posture}) is STRONGER than the host-uniform authority (${context.posture.authority}) — your blocks are NOT host policy (the soak's would-block evidence is being contaminated).`);
      sem.ledger('warn', { warnType: 'posture-divergence', direction: 'stronger' });
    }
    for (const [laneName, cap] of [['suite', context.suiteCap], ['targeted', context.targetedCap]] as const) {
      if (cap.divergentBeyond4x) {
        line(`WARN: resolved ${laneName} cap (${cap.cap}, env) exceeds the host-uniform authority by >4× — a lone env export is the quiet twin of the kill switch.`);
        sem.ledger('warn', { warnType: 'cap-divergence', lane: laneName, cap: cap.cap });
      }
      if (cap.coerced) {
        sem.ledger('warn', { warnType: 'cap-coerced', lane: laneName, cap: cap.cap });
      }
    }
    if (context.ttlSignal.envArmIgnored) {
      line('WARN: INSTAR_HOST_TEST_TTL_SIGNAL=1 (env) IGNORED — arming the signal arm is tuning-file-only (env can only disarm).');
      sem.ledger('warn', { warnType: 'env-arm-ignored' });
    }
    if (context.tuning.corrupt) {
      line('WARN: host-test-runner tuning file was CORRUPT — quarantined aside; code defaults apply (never a silent posture revert).');
      sem.ledger('warn', { warnType: 'tuning-corrupt-quarantined' });
    }

    if (posture === 'off') {
      // Config-file/tuning postures cannot turn the chokepoint off (§2.6) —
      // only the env kill switch (handled above). 'off' here is unreachable
      // via tuning by construction; guard anyway (fail toward bounding).
      await skipLine(sem, 'off', posture, true);
      return;
    }

    // ── Lane classification (STATE-verified — §2.3) ───────────────────────
    const configName = inferConfigName(ctx);
    let lane: TestLane = 'suite';
    let fileCount: number | undefined;
    if (configName === 'unit') {
      const stash = process.env['__INSTAR_TRB_TARGETED'];
      let targeted = false;
      if (stash) {
        try {
          const parsed = JSON.parse(stash);
          targeted = parsed?.targeted === true;
          fileCount = typeof parsed?.matchedCount === 'number' ? parsed.matchedCount : undefined;
        } catch {
          /* @silent-fallback-ok: unparseable stash → suite-class (safe superset) */
        }
      }
      // Two-point agreement BY STATE (§2.3): targeted routing requires BOTH the
      // argv classification AND the RESOLVED config's live pool bound ≤ 4 — a
      // run whose final pool exceeds 4 lands in the cap-1 suite lane BY
      // CONSTRUCTION, whatever flags produced it.
      const bound = resolvedPoolBound(ctx.config as Parameters<typeof resolvedPoolBound>[0]);
      if (targeted && argv.poolShaping.length === 0 && bound !== null && bound <= 4) {
        lane = 'targeted';
      }
    } else if (configName === 'push') {
      // The push config runs ONE worker (fileParallelism: false), so it is light by
      // construction. In the cap-1 suite lane a `git push` queued behind full suites
      // (p95 hold ~41 min) and failed with exit 75. Same state check as above: the
      // RESOLVED pool bound decides, so pool-shaping flags still land in the suite lane.
      const bound = resolvedPoolBound(ctx.config as Parameters<typeof resolvedPoolBound>[0]);
      if (argv.poolShaping.length === 0 && bound !== null && bound <= 4) {
        lane = 'targeted';
      }
    }

    // ── Re-entrancy: lane-scoped ancestry+holders cross-check (§2.5) ──────
    const flags = heldFlags();
    if (flags.has(lane)) {
      await skipLine(sem, 'reentrant', posture, false, '(in-process same-lane slot already held)');
      return;
    }
    const nested = checkNestedUnderHolder(readHoldersRaw(sem), lane, {
      envMarker: process.env['INSTAR_TEST_SEMAPHORE_HELD'],
      ownSuiteHolder: process.env['INSTAR_HOST_TEST_OWN_SUITE_HOLDER'],
    });
    if (nested.nested) {
      const helperRan = process.env['__INSTAR_TRB_CONFIG'] !== undefined;
      const clampStash = process.env['__INSTAR_TRB_CLAMPED'];
      const clampActive = context.clampActive;
      const bound = resolvedPoolBound(ctx.config as Parameters<typeof resolvedPoolBound>[0]);
      // A Local Verify run's own lane under its own suite slot was deliberately left unclamped
      // by config-eval ('own-suite'): a pool above 4 there is expected, not a novel pool flag.
      const ownSuite = nested.ownSuiteOnly && clampStash === 'own-suite';
      const poolOverride = clampActive && helperRan && !ownSuite && (bound === null || bound > 4);
      // `clamped` per §2.5 = "this child went through the GUARDED config-eval
      // path" (true) vs an unguarded config that skipped without the clamp
      // (false + WARN). It is NOT the "a reshape physically happened" dimension —
      // in dry-run the guarded path ledgers `would-clamp` and reshapes nothing
      // (§2.11); that posture nuance is carried by `clampStash` ('dry-run' vs
      // 'nested'), and the §4(e) real-clamp soak count is read from the
      // would-clamp/clamp events, not from this boolean.
      const clamped = helperRan && !poolOverride;
      if (!helperRan) {
        line('WARN: nested run reached the chokepoint WITHOUT the config-eval clamp (unguarded config) — skipping unclamped (deadlock rule); fix the config to call withTestRunnerBound().');
      } else if (poolOverride) {
        line('WARN: nested run\'s RESOLVED pool still exceeds 4 after neutralization (a novel pool flag?) — ledgered loud, not silently unbounded.');
      }
      sem.ledger('nested-skip', {
        shelteringPid: nested.shelteringPid,
        shelteringSlotId: nested.shelteringSlotId,
        clamped,
        ...(poolOverride ? { poolOverride: true } : {}),
        clampStash: clampStash ?? null,
      });
      line(`skip (reentrant-nested under pid ${nested.shelteringPid}) — posture: ${posture}, clamped: ${clamped}`);
      return;
    }

    // ── Acquire ───────────────────────────────────────────────────────────
    const runClass = deriveRunClass(configName);
    const budgetMs = resolveAcquireBudgetMs(lane, runClass, process.env, context.tuning.file);
    let lastWaitLineAt = 0;
    const outcome = await sem.acquire({
      lane,
      runClass,
      fileCount,
      budgetMs,
      onWaitTick: (elapsedMs, holders, priorityWait, waitersAhead) => {
        const now = Date.now();
        if (now - lastWaitLineAt < 60_000) return; // once a minute (§2.6)
        lastWaitLineAt = now;
        // The braille spinner char makes this frame match the silence/load-stall
        // sentinels' liveActivity indicator — a waiting run must not read as a
        // hang (§2.10).
        line(
          `${WAIT_SPINNER} waiting for a ${lane}-lane test slot (${Math.round(elapsedMs / 60000)}m elapsed; ` +
            `${holders.length} holder(s): ${holders.map((h) => `pid ${h.pid} age ${Math.round(h.ageMs / 1000)}s`).join(', ') || 'none visible'}${priorityWait ? '; merge-gate verify has the next slot' : ''}${waitersAhead > 0 ? `; ${waitersAhead} waiter(s) ahead in line` : ''}) — active work, not a hang`,
        );
      },
    });

    if (outcome.kind === 'fail-open-admit') {
      const witness = outcome.witnessFile ? 'witness recorded' : 'witness unavailable';
      line(`WARN: admitted WITHOUT a slot (fail-open: ${outcome.cause}) — posture: ${posture}. The bound is temporarily lost in the safe direction; ${witness}.`);
      return; // nothing to release (witness is liveness-swept)
    }

    // Acquired.
    const capForLane = lane === 'suite' ? context.suiteCap.cap : context.targetedCap.cap;
    line(
      `${lane}-lane slot acquired (posture: ${posture}${outcome.wouldBlock ? ', WOULD-BLOCK under enforcement — admitted (dry-run)' : ''}, cap ${capForLane}, pid ${process.pid})`,
    );
    flags.set(lane, { id: outcome.id, pid: process.pid });
    process.env['INSTAR_TEST_SEMAPHORE_HELD'] = `${process.pid}:${outcome.id}`;

    return async () => {
      try {
        sem.release(outcome.id);
        flags.delete(lane);
        delete process.env['INSTAR_TEST_SEMAPHORE_HELD'];
      } catch {
        /* @silent-fallback-ok: pid-death reclaim frees the slot if release fails */
      }
    };
  } catch (err) {
    if (err instanceof TestRunnerCapacityTimeoutError || err instanceof TestRunnerStormCeilingError) {
      // Typed capacity refusal (enforcing posture only): a DISTINCT signal —
      // "this is NOT a test failure" (§2.6). Never process.exit() (§2.2 item 4);
      // the thrown error is reported cleanly by vitest and leaves no holder.
      process.exitCode = err.exitCode;
      throw err;
    }
    // FAIL-OPEN (§1.1): an internal chokepoint error must never wedge the run.
    line(`WARN: internal error (${(err as Error)?.message ?? err}) — admitting the run (fail-open)`);
    try {
      sem.ledger('fail-open-admit', { cause: 'internal-error', detail: String((err as Error)?.message ?? err).slice(0, 256) });
    } catch {
      /* @silent-fallback-ok: ledger append is best-effort */
    }
    return;
  }
}

/** Raw holders rows for the ancestry cross-check (no lock — read-only). */
function readHoldersRaw(sem: HostTestRunnerSemaphore): unknown[] {
  try {
    const obj = JSON.parse(fs.readFileSync(sem.paths.holders, 'utf-8'));
    return Array.isArray(obj?.holders) ? obj.holders : [];
  } catch {
    // @silent-fallback-ok: no holders file → not nested (acquire normally).
    return [];
  }
}
