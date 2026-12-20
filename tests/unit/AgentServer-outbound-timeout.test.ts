/**
 * Wiring-integrity guard: the server's per-path request-timeout overrides must
 * route LLM-backed / third-party routes to their extended budgets — and the
 * fast sibling routes must stay on the default.
 *
 * This asserts against the PRODUCTION map (`buildRequestTimeoutOverrides()`) and
 * the PRODUCTION matcher (`resolveRequestTimeout()`) imported directly — not a
 * source regex and not a hand-rolled copy. A hand-rolled map would let this pass
 * while the server is misconfigured; importing the real functions closes that
 * dead-code/false-wiring trap (PR-#334 lesson). AgentServer wires these exact
 * functions, so a regression in the map or the matcher fails here.
 *
 * Background: the duplicate-outbound-message bug (30s 408 on LLM-backed outbound
 * routes), and the conformance-gate timeout fix (docs/specs/conformance-gate-timeout.md)
 * where /spec/conformance-check inherited the 30s default and 408'd on real specs.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildRequestTimeoutOverrides,
  resolveRequestTimeout,
  OUTBOUND_MESSAGING_TIMEOUT_MS,
  SPEC_REVIEW_TIMEOUT_MS,
  PARITY_PASS_TIMEOUT_MS,
  PARITY_ROUTE_SLACK_MS,
  POOL_TRANSFER_TIMEOUT_MS,
  GEMINI_PAYG_ROUTE_TIMEOUT_MS,
  UPDATE_APPLY_TIMEOUT_MS,
  BACKUP_ROUTE_TIMEOUT_MS,
} from '../../src/server/middleware.js';
import { GEMINI_API_MAX_TIMEOUT_MS } from '../../src/providers/metered/gemini-api/geminiApiTransport.js';
import { CONFORMANCE_REVIEW_TIMEOUT_MS } from '../../src/core/reviewers/standards-conformance.js';

const DEFAULT_MS = 30_000;

describe('request-timeout override map (production wiring)', () => {
  const overrides = buildRequestTimeoutOverrides();

  const outboundPrefixes = [
    '/telegram/reply',
    '/telegram/post-update',
    '/slack/reply',
    '/whatsapp/send',
    '/imessage/reply',
    '/imessage/validate-send',
  ];

  for (const prefix of outboundPrefixes) {
    it(`resolves ${prefix} to the outbound-messaging budget`, () => {
      expect(resolveRequestTimeout(prefix, DEFAULT_MS, overrides)).toBe(OUTBOUND_MESSAGING_TIMEOUT_MS);
    });
  }

  it('resolves /spec/conformance-check to the spec-review budget (the bug this fixed)', () => {
    expect(resolveRequestTimeout('/spec/conformance-check', DEFAULT_MS, overrides)).toBe(SPEC_REVIEW_TIMEOUT_MS);
  });

  it('resolves /updates/apply to the update-apply budget (npm install + native rebuild + validation run for minutes)', () => {
    // Under the 30s default the middleware 408'd mid-install and the handler's real
    // answer became a "Suppressed duplicate response send" (Echo Studio, 2026-11-21).
    expect(resolveRequestTimeout('/updates/apply', DEFAULT_MS, overrides)).toBe(UPDATE_APPLY_TIMEOUT_MS);
    expect(UPDATE_APPLY_TIMEOUT_MS).toBeGreaterThanOrEqual(10 * 60_000);
    // The pool roll's install route awaits the same install (and, on the lead, a forwarded one).
    expect(resolveRequestTimeout('/updates/apply-development', DEFAULT_MS, overrides)).toBe(UPDATE_APPLY_TIMEOUT_MS);
    // Sibling routes keep the default: the matcher is exact-or-child, never a bare prefix.
    expect(resolveRequestTimeout('/updates/auto', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
    expect(resolveRequestTimeout('/updates/rollback', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
  });

  it('resolves /backups to the backup budget (a backup took up to 104 s on the Mac Studio, 2026-12-20)', () => {
    expect(resolveRequestTimeout('/backups', DEFAULT_MS, overrides, 'POST')).toBe(BACKUP_ROUTE_TIMEOUT_MS);
    expect(BACKUP_ROUTE_TIMEOUT_MS).toBe(900_000);
    // The list shares the path.
    expect(resolveRequestTimeout('/backups', DEFAULT_MS, overrides, 'GET')).toBe(BACKUP_ROUTE_TIMEOUT_MS);
    // A restore copies the same files back, so it has the same budget.
    expect(resolveRequestTimeout('/backups/2026-12-20T071053Z/restore', DEFAULT_MS, overrides, 'POST')).toBe(BACKUP_ROUTE_TIMEOUT_MS);
    expect(resolveRequestTimeout('/backups-other', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
    // An agent that configured more than 15 minutes for every request keeps it here.
    const longer = buildRequestTimeoutOverrides({ defaultTimeoutMs: 1_200_000 });
    expect(resolveRequestTimeout('/backups', 1_200_000, longer, 'POST')).toBe(1_200_000);
  });

  it('resolves /pool/transfer to the drain budget (WS1.2 — synchronous owner drain up to ~50s)', () => {
    // Without this, the 30s default 408s mid-drain while the handler keeps
    // running to completion (lands the claim + sets the pin) — 2026-06-12
    // second-pass concern #1.
    expect(resolveRequestTimeout('/pool/transfer', DEFAULT_MS, overrides)).toBe(POOL_TRANSFER_TIMEOUT_MS);
    // Must clear the 50s remote drain-call cap with margin.
    expect(POOL_TRANSFER_TIMEOUT_MS).toBeGreaterThan(50_000);
  });

  it('gives the Gemini pay-per-use calls a budget above the longest forwarded call (the live-test holder-death drill found a 408 here)', () => {
    for (const p of ['/intelligence/gemini', '/intelligence/gemini/review', '/routing-spend/release-proof']) {
      expect(resolveRequestTimeout(p, DEFAULT_MS, overrides)).toBe(GEMINI_PAYG_ROUTE_TIMEOUT_MS);
    }
    // The longest call a non-holder waits on: the transport's ceiling plus the 60 s
    // forwarding allowance (meteredLaneRuntime.deadlineFor).
    expect(GEMINI_PAYG_ROUTE_TIMEOUT_MS).toBeGreaterThan(GEMINI_API_MAX_TIMEOUT_MS + 60_000);
    // Siblings keep the default.
    expect(resolveRequestTimeout('/intelligence/gemini-x', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
    expect(resolveRequestTimeout('/routing-spend/caps', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
  });

  it('leaves the fast sibling /pool/placement on the default (no over-reach)', () => {
    expect(resolveRequestTimeout('/pool/placement', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
  });

  it('leaves the fast sibling /spec/conformance-metrics on the default (no over-reach)', () => {
    // It is a sibling, NOT a child of /spec/conformance-check, so longest-prefix
    // matching must not catch it.
    expect(resolveRequestTimeout('/spec/conformance-metrics', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
  });

  it('leaves an arbitrary unrelated route on the default', () => {
    expect(resolveRequestTimeout('/health', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
    expect(resolveRequestTimeout('/telegram/reply-but-different', DEFAULT_MS, overrides)).toBe(DEFAULT_MS);
  });

  it('uses budgets materially larger than the 30s default', () => {
    expect(OUTBOUND_MESSAGING_TIMEOUT_MS).toBeGreaterThanOrEqual(90_000);
    expect(SPEC_REVIEW_TIMEOUT_MS).toBeGreaterThanOrEqual(90_000);
  });

  it('orders the inner provider budget strictly below the outer HTTP budget', () => {
    // The provider must kill a too-slow review cleanly (fail-open degraded
    // report) BEFORE the middleware fires a 408 at the client. If this inverts,
    // a slow spec produces a raw 408 again.
    expect(CONFORMANCE_REVIEW_TIMEOUT_MS).toBeLessThan(SPEC_REVIEW_TIMEOUT_MS);
  });

  it('AgentServer wires the production override builder (not an inline literal)', () => {
    const agentServerSrc = fs.readFileSync(
      path.join(import.meta.dirname, '../../src/server/AgentServer.ts'),
      'utf-8',
    );
    // Regression guard: the global default is still passed as the first arg, and
    // the overrides come from the shared builder (so this test's map == prod's) —
    // fed the configured parity-source total budget so the parity routes' windows
    // track the operator's degraded-source tuning, and the follow-me remote-scrape
    // budget so the cross-machine sign-in chain cannot re-invert (2026-08-20).
    // Whitespace-tolerant: the call is formatted across lines, but it must still be
    // the SHARED BUILDER receiving BOTH config-derived budgets — never an inline literal.
    expect(agentServerSrc).toMatch(
      /requestTimeout\(\s*options\.config\.requestTimeoutMs,\s*buildRequestTimeoutOverrides\(\{[^}]*paritySourceTotalTimeoutMs[^}]*\}\),?\s*\)/,
    );
    expect(agentServerSrc).toMatch(
      /buildRequestTimeoutOverrides\(\{[^}]*followMeRemoteScrapeTimeoutMs[^}]*\}\)/,
    );
    expect(agentServerSrc).toMatch(/feedbackMigration\?\.paritySource\?\.totalTimeoutMs/);
  });

  describe('parity-pass/import-dryrun route budgets track the configured source budget', () => {
    const parityRoutes = ['/cutover-readiness/parity-pass', '/cutover-readiness/import-dryrun'];

    it('without config, both resolve to the constant floor', () => {
      for (const route of parityRoutes) {
        expect(resolveRequestTimeout(route, DEFAULT_MS, buildRequestTimeoutOverrides())).toBe(PARITY_PASS_TIMEOUT_MS);
      }
    });

    it('a configured total budget ABOVE the floor widens the route window (total + slack) — the live 2026-06-05 mismatch', () => {
      // Live incident: source budgets widened to 600s/page + 4200s total for a
      // degraded Portal, but the route still 408'd at the 360s constant — every
      // feeder retry piled a CONCURRENT full fetch onto the degraded source.
      const totalMs = 4_200_000;
      const o = buildRequestTimeoutOverrides({ paritySourceTotalTimeoutMs: totalMs });
      for (const route of parityRoutes) {
        expect(resolveRequestTimeout(route, DEFAULT_MS, o)).toBe(totalMs + PARITY_ROUTE_SLACK_MS);
      }
    });

    it('a configured total budget BELOW the floor never shrinks the window', () => {
      const o = buildRequestTimeoutOverrides({ paritySourceTotalTimeoutMs: 60_000 });
      for (const route of parityRoutes) {
        expect(resolveRequestTimeout(route, DEFAULT_MS, o)).toBe(PARITY_PASS_TIMEOUT_MS);
      }
    });

    it('zero / non-finite configured totals fall back to the floor (no NaN windows)', () => {
      for (const bogus of [0, Number.NaN, Number.POSITIVE_INFINITY, -5_000]) {
        const o = buildRequestTimeoutOverrides({ paritySourceTotalTimeoutMs: bogus });
        for (const route of parityRoutes) {
          expect(resolveRequestTimeout(route, DEFAULT_MS, o)).toBe(PARITY_PASS_TIMEOUT_MS);
        }
      }
    });

    it('the derived budget never disturbs unrelated routes', () => {
      const o = buildRequestTimeoutOverrides({ paritySourceTotalTimeoutMs: 4_200_000 });
      expect(resolveRequestTimeout('/telegram/reply', DEFAULT_MS, o)).toBe(OUTBOUND_MESSAGING_TIMEOUT_MS);
      expect(resolveRequestTimeout('/health', DEFAULT_MS, o)).toBe(DEFAULT_MS);
    });
  });
});

describe('init.ts relay installers read from canonical templates (no inlined drift)', () => {
  const initSource = fs.readFileSync(
    path.join(import.meta.dirname, '../../src/commands/init.ts'),
    'utf-8',
  );

  it('installTelegramRelay uses loadRelayTemplate (not inlined bash)', () => {
    // Extract the function body and assert it delegates to loadRelayTemplate.
    // Prevents regression back to the old 70+ line inlined bash that went
    // out of sync with src/templates/scripts/telegram-reply.sh.
    const fnMatch = initSource.match(/function installTelegramRelay\([\s\S]*?\n\}/);
    expect(fnMatch).not.toBeNull();
    expect(fnMatch![0]).toContain("loadRelayTemplate('telegram-reply.sh'");
    // Sanity: it must NOT contain the old inlined 200-branch echo, which
    // would indicate a partial revert.
    expect(fnMatch![0]).not.toMatch(/echo "Sent \$\(echo "\$MSG"/);
  });

  it('installWhatsAppRelay uses loadRelayTemplate (not inlined bash)', () => {
    const fnMatch = initSource.match(/function installWhatsAppRelay\([\s\S]*?\n\}/);
    expect(fnMatch).not.toBeNull();
    expect(fnMatch![0]).toContain("loadRelayTemplate('whatsapp-reply.sh'");
    expect(fnMatch![0]).not.toMatch(/echo "Sent \$\(echo "\$MSG"/);
  });

  it('loadRelayTemplate substitutes INSTAR_PORT default with the agent port', () => {
    const fnMatch = initSource.match(/function loadRelayTemplate\([\s\S]*?\n\}/);
    expect(fnMatch).not.toBeNull();
    expect(fnMatch![0]).toMatch(/INSTAR_PORT:-4040/);
    expect(fnMatch![0]).toMatch(/INSTAR_PORT:-\$\{port\}/);
  });
});
