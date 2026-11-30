/**
 * A failed `tmux send-keys` must not leak the prompt into the error.
 *
 * Node's execFile rejects with `Command failed: <cmd> <args...>` — and the
 * prompt is one of those args (`send-keys -l <prompt>`). That message used to
 * be copied verbatim into "Failed to send prompt: …", which the subscription
 * router forwards as the degradation reason, so private conversation text
 * ended up in feedback reports.
 */

import { describe, it, expect, vi } from 'vitest';

const MARKER = 'ZZ-SYNTHETIC-PRIVATE-MARKER-7f3a';

vi.mock('node:child_process', () => ({
  execFile: (
    file: string,
    args: string[],
    _opts: unknown,
    cb: (err: unknown, out?: unknown) => void,
  ) => {
    const err = Object.assign(
      new Error(`Command failed: ${file} ${args.join(' ')}\ncan't find session: instar-pool-x\n`),
      { code: 1, killed: false, signal: null, cmd: `${file} ${args.join(' ')}`, stdout: '', stderr: "can't find session: instar-pool-x\n" },
    );
    cb(err);
  },
}));

import { runPrompt } from '../../../../../src/providers/adapters/anthropic-interactive-pool/promptRunner.js';

describe('runPrompt send failure', () => {
  it('reports tmux send-keys failure without prompt text', async () => {
    const pool = { capturePane: async () => '' } as never;
    const session = { tmuxName: 'instar-pool-x' } as never;
    const config = { tmuxPath: '/usr/bin/tmux-fake', maxPromptWaitSeconds: 5, stabilitySeconds: 1, idleMarkers: [] } as never;
    const prompt = `Extract facts.\n<<<DATA\nUser said: ${MARKER}\nDATA>>>`;

    let caught: unknown;
    try {
      await runPrompt(pool, session, prompt, config);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
    const err = caught as Error & { cause?: unknown };
    expect(err.message).toMatch(/^Failed to send prompt/);
    expect(err.message).not.toContain(MARKER);
    expect(err.message).toContain("can't find session");
    expect(JSON.stringify(err.cause ?? null)).not.toContain(MARKER);
    expect(String((err.cause as Error | undefined)?.message ?? '')).not.toContain(MARKER);

  });
});
