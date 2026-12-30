/**
 * LiveOutputStream implementation for openai-codex.
 *
 * Sessions run inside tmux, so we observe via `capture-pane` exactly as
 * the Anthropic adapter does. For unstructured live-view consumers
 * (dashboards, stall triage) this is the right surface.
 *
 * RULE 3.1 RATIONALE
 *   Criticality: medium (output observability)
 *   Frequency:   per-call (snapshot) / continuous (tail)
 *   Stability:   stable (tmux capture-pane is a fixed contract)
 *   Fallback:    return empty snapshot if capture fails
 *   Verdict:     deterministic OS-level call; weekly canary cadence appropriate
 */

import { execFileSync } from 'node:child_process';
import type { SessionHandle } from '../../../types.js';
import type {
  LiveOutputStream,
  OutputChunk,
  OutputSnapshot,
  SnapshotOptions,
  TailOptions,
} from '../../../primitives/observability/liveOutputStream.js';
import { CapabilityFlag } from '../../../capabilities.js';
import { tmuxSessionFromHandle } from '../transport/agenticSessionHeadless.js';
import type { OpenAiCodexConfig } from '../config.js';

function stripAnsi(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');
}

class OpenAiCodexLiveOutputStream implements LiveOutputStream {
  readonly capability = CapabilityFlag.LiveOutputStream;

  constructor(private readonly config: OpenAiCodexConfig) {}

  async snapshot(session: SessionHandle, options?: SnapshotOptions): Promise<OutputSnapshot> {
    const tmuxName = tmuxSessionFromHandle(session);
    const maxLines = options?.maxLines ?? 200;
    let text = '';
    let truncated = false;
    try {
      text = execFileSync(
        this.config.tmuxPath,
        ['capture-pane', '-p', '-J', '-S', `-${maxLines}`, '-t', `=${tmuxName}:`],
        { encoding: 'utf-8', timeout: 5000 },
      );
    } catch {
      text = '';
    }
    if (!options?.includeAnsi) text = stripAnsi(text);
    const lines = text.split('\n');
    if (lines.length > maxLines) {
      truncated = true;
      text = lines.slice(-maxLines).join('\n');
    }
    return { text, capturedAt: new Date().toISOString(), truncated };
  }

  tail(session: SessionHandle, options?: TailOptions): AsyncIterable<OutputChunk> {
    const stream = this;
    return {
      async *[Symbol.asyncIterator]() {
        let lastText = '';
        const flushMs = options?.flushIntervalMs ?? 250;
        if (options?.includeBacklog) {
          const initial = await stream.snapshot(session);
          if (initial.text) {
            yield { text: initial.text, emittedAt: initial.capturedAt };
            lastText = initial.text;
          }
        }
        while (!options?.signal?.aborted) {
          await new Promise((r) => setTimeout(r, flushMs));
          const next = await stream.snapshot(session);
          if (next.text.length > lastText.length) {
            yield { text: next.text.slice(lastText.length), emittedAt: next.capturedAt };
            lastText = next.text;
          }
          if (next.text === '') return;
        }
      },
    };
  }
}

export function createLiveOutputStream(config: OpenAiCodexConfig): LiveOutputStream {
  return new OpenAiCodexLiveOutputStream(config);
}
