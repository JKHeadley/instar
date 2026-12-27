// safe-git-allow: test-tmpdir-cleanup — afterEach removes per-test mkdtempSync tmpdir.
/**
 * Honest Session Recycle — wiring/integration (honest-session-recycle-spec).
 *
 * Composes the REAL `autonomousRunRemainingForTopic` helper with the REAL
 * ReapNotifier over a temp stateDir — proving the two production pieces wire
 * together (the dep is non-null and delegates to the real run-window read), not
 * a mock-against-mock. This is the wiring-integrity tier for the additive
 * `autonomousRunActiveFor` dep the server provides in `commands/server.ts`.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ReapNotifier } from '../../src/monitoring/ReapNotifier.js';
import { autonomousRunRemainingForTopic } from '../../src/core/AutonomousSessions.js';

let stateDir: string;

function writeRun(topic: string, durationSeconds: number, startedAt: string) {
  fs.mkdirSync(path.join(stateDir, 'autonomous'), { recursive: true });
  fs.writeFileSync(
    path.join(stateDir, 'autonomous', `${topic}.local.md`),
    `---\nactive: true\npaused: false\niteration: 5\ngoal: "run ${topic}"\nstarted_at: "${startedAt}"\nduration_seconds: ${durationSeconds}\nreport_topic: "${topic}"\n---\n\ntask\n`,
  );
}

/** Build a notifier wired EXACTLY as server.ts wires it: the autonomousRunActiveFor
 *  dep delegates to the real helper via a topic resolver. */
function makeWiredNotifier(topicForSession: Record<string, number>) {
  const rows: Array<{ topic_id: number; text: string }> = [];
  const n = new ReapNotifier(
    {
      resolveTopic: (tmux) => topicForSession[tmux] ?? null,
      mainConversation: () => 999,
      send: () => {},
      enqueueNotice: (input) => { rows.push({ topic_id: input.topic_id, text: input.text }); return true; },
      recordNotify: () => {},
      // The production wiring (server.ts): topic → real run-window read.
      autonomousRunActiveFor: (tmux) => {
        const topic = topicForSession[tmux];
        if (topic == null) return null;
        return autonomousRunRemainingForTopic(stateDir, topic);
      },
      now: () => new Date('2026-06-14T06:57:00Z').getTime(),
    },
    { enabled: true, drainEnabled: true },
  );
  return { n, rows };
}

beforeEach(() => {
  vi.useFakeTimers();
  // Pin the system clock so BOTH the notifier's now() AND the real helper's
  // internal Date.now() (the production wiring passes no nowMs) agree.
  vi.setSystemTime(new Date('2026-06-14T06:57:00Z'));
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-recycle-'));
});
afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(stateDir, { recursive: true, force: true });
});

describe('Honest Session Recycle — real helper composed with real notifier', () => {
  it('an age-limit closing of a topic with a real in-flight run is not told: the run goes on by itself', async () => {
    writeRun('13481', 86400, '2026-06-13T18:40:00Z'); // hours left at the frozen now
    const { n, rows } = makeWiredNotifier({ 'echo-instar-exo': 13481 });
    n.onReaped({ session: { name: 'instar-exo', tmuxSession: 'echo-instar-exo' }, reason: 'age-limit', disposition: 'terminal', midWork: true });
    await n.flush();
    expect(rows).toEqual([]);
  });

  it('an age-limit closing in the middle of work with NO run file is told', async () => {
    const { n, rows } = makeWiredNotifier({ 'echo-bg': 555 });
    n.onReaped({ session: { name: 'bg', tmuxSession: 'echo-bg' }, reason: 'age-limit', disposition: 'terminal', midWork: true });
    await n.flush();
    expect(rows.map((r) => r.topic_id)).toEqual([555]);
    expect(rows[0].text).toContain('I had reached the longest time I may run in one go');
  });
});
