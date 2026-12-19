import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

// Each conversion deletes its entries. A new fixture must use a private state root.
const remaining: Record<string, number> = {
  'integration/approvals-routes.test.ts': 2,
  'integration/attention-local-without-telegram.test.ts': 1,
  'integration/attention-route-vocabulary.test.ts': 1,
  'integration/autonomous-evaluate-stop-signals.test.ts': 2,
  'integration/autonomous-evaluate-stop.test.ts': 2,
  'integration/autonomous-heartbeat-routes.test.ts': 2,
  'integration/cutover-readiness-routes.test.ts': 2,
  'integration/desktop-locked-routes.test.ts': 1,
  'integration/desktop-routes.test.ts': 2,
  'integration/desktop-setup-routes.test.ts': 1,
  'integration/growth-digest-publisher-wiring.test.ts': 1,
  'integration/growth-digest-publisher.test.ts': 3,
  'integration/mandate-routes.test.ts': 2,
  'integration/pending-logins-pool-merge.test.ts': 1,
  'integration/release-readiness-routes.test.ts': 2,
  'integration/review-exchange-routes.test.ts': 2,
  'integration/session-output-route-resolution.test.ts': 1,
  'integration/session-pool-promote-route.test.ts': 2,
  'integration/slack-forward-refusal.test.ts': 1,
  'integration/slack-reply-adapter-timeout.test.ts': 1,
  'integration/slack-reply-delivery-id.test.ts': 1,
  'integration/telegram-change-feed.test.ts': 1,
  'integration/threadline-pairing-routes.test.ts': 1,
  'integration/threadline-peer-health-route.test.ts': 1,
  'integration/threadline/relay-send-bearer-required.test.ts': 2,
  'integration/topic-messages-before.test.ts': 1,
  'unit/attention-route-tone-gate.test.ts': 1,
  'unit/commitments-patch-route.test.ts': 2,
  'unit/enforced-termination-route.test.ts': 2,
  'unit/parity-pass-timeout.test.ts': 2,
  'unit/post-update-gate-budget-route.test.ts': 1,
  'unit/sealed-handoff-self-mint-route.test.ts': 2,
  'unit/sessions-refresh-route.test.ts': 2,
  'unit/sessions-restart-all-route.test.ts': 2,
};

function literals(source: string): number {
  return (source.match(/(?:\bstateDir\b|["']stateDir["'])\s*:\s*(["'`])\/(?:private\/)?tmp\/?\1/g) ?? []).length;
}

it('recognizes shared roots without matching a child path', () => {
  for (const value of ["'/tmp'", '"/tmp/"', '`/private/tmp`']) {
    expect(literals('"stateDir":\n' + value)).toBe(1);
  }
  expect(literals("stateDir: '/tmp/isolated'")).toBe(0);
});

it('does not introduce a shared temporary state directory', () => {
  const root = path.resolve(__dirname, '..');
  const violations: string[] = [];
  function scan(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(file);
      if (!entry.isFile() || !/\.[cm]?[jt]sx?$/.test(entry.name)) continue;
      const rel = path.relative(root, file).split(path.sep).join('/');
      const count = literals(fs.readFileSync(file, 'utf8'));
      if (count > (remaining[rel] ?? 0)) violations.push(rel);
    }
  }
  scan(root);
  expect(violations).toEqual([]);
}, 30000);
