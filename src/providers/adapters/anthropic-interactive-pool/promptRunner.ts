/**
 * PromptRunner: inject a prompt into a pool session, wait for response,
 * extract clean text.
 *
 * Mechanic mirrors the feasibility prototype shell script:
 *   1. Snapshot pane buffer before sending
 *   2. tmux send-keys -l "$prompt" + Enter
 *   3. Poll pane buffer every second; declare done when:
 *      (a) buffer size stable for stabilitySeconds AND
 *      (b) idle marker visible
 *   4. Diff after-state against before-snapshot to extract response
 *   5. Strip status bar chrome (timing lines, idle markers)
 *
 * RULE 3.1 RATIONALE (typing the prompt; reading the pane for "done" and for the answer)
 *   Criticality: silent-corruption-if-wrong. A false "done" returns a cut-off answer as a good one.
 *   Frequency:   per prompt; the pane is read every second until the answer is there or the time is up.
 *   Stability:   unstable. The prompt line and the answer marks belong to a private terminal screen.
 *   Fallback:    a missed "done" ends in a TimeoutError. A false "done" has no second look. A send
 *                that fails is thrown at once, so the write path itself needs no detector.
 *   Verdict:     deterministic + canary. canary/emptyPromptCanary.ts checks the empty prompt line at
 *                the start of a session and on a schedule, and derives it anew when it has changed.
 *                The marks that extractResponse reads have no canary yet; the state-detector
 *                registry lists them as missing.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { AbortError, TimeoutError, UnexpectedError } from '../../errors.js';
import { ANTHROPIC_INTERACTIVE_POOL_ID } from './errors.js';
import type { InteractivePoolConfig } from './config.js';
import type { InteractivePool, PoolSession } from './pool.js';
import { getSignature } from './canary/emptyPromptSignature.js';
import { chunkLiteralForTmux, buildLiteralSendArgs } from '../../../core/tmuxLiteralSend.js';
import { classifyTmuxFailure, describeTmuxFailure, formatExitValues, safeErrorDetail } from '../../../core/safeErrorDetail.js';

const execFileAsync = promisify(execFile);

const ANSI_RE = /\[[0-9;?]*[A-Za-z]/g;

/**
 * Test whether the buffer indicates Claude Code is at an idle prompt
 * (response complete).
 *
 * Why this exists: the original detector used `buf.includes(marker)` against
 * the whole buffer, where `marker` was a static Claude UI string like
 * `"? for shortcuts"`. Two problems with that:
 *   1. Those strings live in the status bar at all times (during generation
 *      AND when idle), so they don't actually distinguish complete from
 *      generating — every check passes as soon as the REPL is up.
 *   2. A model response that legitimately contains a marker substring
 *      (e.g., "Press shift+tab to cycle through panels") matches too, so
 *      even a brief mid-generation stall can false-trigger completion.
 *
 * The structural signal we actually want is Claude Code's MOST RECENT
 * prompt line. While the user's prompt is being processed, the most-
 * recent prompt line is the echoed prompt itself (`❯ what is 2+2?`).
 * After a response completes, Claude Code prints a fresh empty prompt
 * line below the response — the UI's "your turn again" cue. So the test
 * is: walk the buffer from the bottom up, find the first prompt line,
 * and check whether it's empty.
 *
 * The pattern is read from {@link getSignature} — at startup the canary
 * (see canary/emptyPromptCanary.ts) verifies the signature is still
 * valid and re-derives it from a known-good response if Claude Code's
 * UI has evolved. This is the Rule 3 self-heal path: deterministic
 * state-detection against an evolving upstream must self-heal rather
 * than silently fail.
 *
 * The legacy `idleMarkers` parameter is kept on the signature for backward
 * compatibility but is no longer consulted — static UI strings can't
 * distinguish state.
 */
export function statusBarHasIdleMarker(
  buffer: string,
  _idleMarkers: ReadonlyArray<string>,
  _zoneLines?: number,
): boolean {
  const sig = getSignature();
  const lines = buffer.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (sig.anyPromptLinePattern.test(line)) {
      return sig.emptyPromptPattern.test(line);
    }
  }
  return false;
}

export interface RunPromptOptions {
  signal?: AbortSignal;
  /** Override the default max-wait. */
  maxWaitSeconds?: number;
}

export interface RunPromptResult {
  /** Clean response text (status bar stripped). */
  text: string;
  /** Raw extracted text including any chrome. */
  raw: string;
  /** Wall-clock milliseconds from send to completion. */
  durationMs: number;
}

export async function runPrompt(
  pool: InteractivePool,
  session: PoolSession,
  prompt: string,
  config: InteractivePoolConfig,
  options: RunPromptOptions = {},
): Promise<RunPromptResult> {
  if (options.signal?.aborted) {
    throw new AbortError('aborted before send', ANTHROPIC_INTERACTIVE_POOL_ID);
  }

  const tmuxName = session.tmuxName;
  const maxWaitMs = (options.maxWaitSeconds ?? config.maxPromptWaitSeconds) * 1000;
  const stabilityMs = config.stabilitySeconds * 1000;

  const beforeBuffer = (await pool.capturePane(tmuxName, 500)) ?? '';
  const beforeLength = beforeBuffer.length;
  const startTs = Date.now();

  // Send prompt + Enter.
  //
  // The prompt goes out in ceiling-safe chunks: `send-keys -l` passes its
  // payload as ONE argv element, so a large prompt (these routinely run tens of
  // KB) fails with a bare `command too long`. Untreated, that failure reached
  // LlmCircuitBreaker as an opaque send error and was reported as
  // `provider rate-limited`, tripping the breaker every 15 minutes and taking
  // ten LLM-backed components down with it (2026-08-04). See
  // `src/core/tmuxLiteralSend.ts` for the measured ceiling and why chunking is
  // used rather than load-buffer/paste-buffer.
  try {
    for (const chunk of chunkLiteralForTmux(prompt)) {
      await execFileAsync(
        config.tmuxPath,
        buildLiteralSendArgs(`=${tmuxName}:`, chunk),
        { timeout: 5000 },
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
    await execFileAsync(
      config.tmuxPath,
      ['send-keys', '-t', `=${tmuxName}:`, 'Enter'],
      { timeout: 5000 },
    );
  } catch (err) {
    // The tmux error's message is "Command failed: tmux send-keys ... -l -- <prompt chunk>\n<stderr>",
    // and its `cmd`/`stderr`/`stdout` fields repeat the same. None of that may travel: the message
    // reaches AnthropicSubscriptionRouter's degradation report, the circuit breaker and any caller's
    // log. Only a fixed tmux failure kind (read from stderr here, never copied) and structured exit
    // values leave this function; the raw error is not kept as `cause` either.
    //
    // The message deliberately carries no LLM error class: callers (LlmCircuitBreaker's
    // classifyRateLimit, classifyTripCause, classifyLlmError) read this message, and a send
    // failure must read as a transport failure, never as a rate limit.
    const detail = safeErrorDetail(err);
    throw new UnexpectedError(
      `Failed to send prompt to pool session: ${describeTmuxFailure(classifyTmuxFailure(err))}${formatExitValues(detail)}`,
      ANTHROPIC_INTERACTIVE_POOL_ID,
      { exitCode: detail.exitCode, signal: detail.signal, errno: detail.errno, timedOut: detail.timedOut },
    );
  }

  // Poll for completion
  let lastSize = -1;
  let stableSince = 0;
  let elapsed = 0;
  while (elapsed < maxWaitMs) {
    if (options.signal?.aborted) {
      throw new AbortError('aborted during wait', ANTHROPIC_INTERACTIVE_POOL_ID);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
    elapsed = Date.now() - startTs;
    const buf = (await pool.capturePane(tmuxName, 1000)) ?? '';
    const size = buf.length;
    if (size === lastSize) {
      if (stableSince === 0) stableSince = Date.now();
      if (Date.now() - stableSince >= stabilityMs) {
        if (statusBarHasIdleMarker(buf, config.idleMarkers)) {
          // Done — extract response. Markers are checked only in the
          // status-bar zone (bottom STATUS_BAR_ZONE_LINES lines), not the
          // whole buffer, so a response that legitimately mentions the
          // marker substring does not false-trigger completion.
          return extractResponse(beforeBuffer, beforeLength, buf, startTs);
        }
        // Stable but no idle marker — reset and wait more
        stableSince = 0;
      }
    } else {
      stableSince = 0;
      lastSize = size;
    }
  }

  throw new TimeoutError(
    `Prompt did not complete within ${maxWaitMs / 1000}s`,
    ANTHROPIC_INTERACTIVE_POOL_ID,
    Date.now() - startTs,
    { budgetMs: maxWaitMs },
  );
}

function extractResponse(
  _beforeBuffer: string,
  _beforeLength: number,
  afterBuffer: string,
  startTs: number,
): RunPromptResult {
  // Claude's tmux pane is a rotating window, not an append-only log. The
  // pane shows a fixed slice that scrolls as content arrives, so slicing by
  // `beforeLength` discards the response when the window has rolled. We
  // instead parse the after-buffer directly for Claude's marker grammar.
  //
  //   ❯ <echoed prompt>
  //   ⏺ <response line>
  //     [continuation lines]
  //   (optional) ⏺ Ran N stop hooks (…)
  //   ✻ Crunched for Ns
  //   <horizontal rule>
  //   ❯
  //   <horizontal rule>
  //   <status bar>
  //
  // Strategy:
  //   1. Strip ANSI.
  //   2. Find the LAST `❯ ` line that isn't the empty post-prompt prompt.
  //   3. From there, walk forward to the first `⏺ ` line — that's the start
  //      of the actual response.
  //   4. Stop at the next `⏺ Ran`, `✻ `, or horizontal-rule line.
  const cleanAfter = afterBuffer.replace(ANSI_RE, '');
  const lines = cleanAfter.split('\n');

  // Find the most-recent non-empty `❯ ` echo line. We treat that as the
  // prompt we just sent.
  let echoIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i]!.match(/^❯\s+(\S.*)$/);
    if (m) {
      echoIdx = i;
      break;
    }
  }

  let text = '';
  if (echoIdx >= 0) {
    const collected: string[] = [];
    let started = false;
    for (let i = echoIdx + 1; i < lines.length; i++) {
      const line = lines[i]!;
      // Stop conditions
      if (started && /^⏺\s+Ran\b/.test(line)) break;
      if (started && /^✻\s+/.test(line)) break;
      if (started && /^─{5,}/.test(line)) break;
      if (started && /^❯\s*$/.test(line)) break;
      if (started && /^❯\s+/.test(line)) break;

      if (!started) {
        const m = line.match(/^⏺\s+(.*)$/);
        if (m) {
          started = true;
          collected.push(m[1]!);
        }
        continue;
      }

      // Continuation: blank line, or `  <text>` indented continuation,
      // or `  ⎿  <text>` tool-result indent.
      if (line.trim() === '') {
        // Empty line might be inside the response; include it but stop
        // accumulating if the next non-empty is a marker.
        collected.push('');
        continue;
      }
      // Strip leading indent / box-drawing markers, then accept.
      const cleaned = line.replace(/^\s*[│⎿]?\s{0,2}/, '');
      collected.push(cleaned);
    }
    text = collected.join('\n').trim();
  }

  // Fall back to the legacy heuristic if marker parsing didn't find anything.
  if (!text) {
    const responseStart = cleanAfter.lastIndexOf('⏺');
    if (responseStart >= 0) {
      let tail = cleanAfter.slice(responseStart + 1);
      const timingMarker = tail.indexOf('✻');
      if (timingMarker >= 0) tail = tail.slice(0, timingMarker);
      text = tail
        .split('\n')
        .map((line) => line.replace(/^\s*[│]?\s{0,2}/, ''))
        .join('\n')
        .trim();
    }
  }

  return {
    text,
    raw: cleanAfter.trim(),
    durationMs: Date.now() - startTs,
  };
}
