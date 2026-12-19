/**
 * Integration control for the `send-keys -l` argv ceiling.
 *
 * This is the CONTROL for the 2026-08-04 internal-LLM outage: a ~40 KB prompt
 * sent as a single `send-keys -l` fails with `command too long`, that failure
 * reached LlmCircuitBreaker as an opaque send error and was reported as
 * `provider rate-limited`, and the breaker then tripped every 15 minutes while
 * ten LLM-backed components sat at 76-100% error rate.
 *
 * Against PRE-FIX code the "chunked" case here fails exactly as production did.
 * The unchunked case is kept deliberately: it pins that the ceiling is REAL, so
 * if someone raises TMUX_SEND_KEYS_CHUNK_BYTES above it this suite goes red
 * instead of silently restoring the outage.
 *
 * Real tmux, real pane, byte-exact assertion. Skipped when tmux is absent.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  chunkLiteralForTmux,
  buildLiteralSendArgs,
  TMUX_SEND_KEYS_CHUNK_BYTES,
} from '../../src/core/tmuxLiteralSend.js';
import { shortTmuxSocketPath } from '../helpers/shortTmuxSocket.js';

const tmuxPath = (() => {
  const r = spawnSync('which', ['tmux'], { encoding: 'utf-8' });
  return r.status === 0 ? r.stdout.trim() : '';
})();

const HAVE_TMUX = tmuxPath.length > 0;

/** The payload size that actually took production down. */
const OUTAGE_PAYLOAD = `HEAD_7f3a${'X'.repeat(39_960)}TAIL_9c2b`;

/** Every tmux server this file started (one private socket per receiver); afterEach stops each. */
const sockets: string[] = [];
const dirs: string[] = [];

/** A new tmux server that exits as it starts: setup, not the send-keys ceiling under test. */
const SERVER_EXITED_AT_START = /server exited unexpectedly/;

/** Stop one of this file's own servers, bounded; a server already gone is fine. */
function stopServer(socket: string): void {
  try { execFileSync(tmuxPath, ['-S', socket, 'kill-server'], { stdio: 'ignore', timeout: 5_000 }); } catch { /* already gone */ }
}

/**
 * Each receiver runs on its OWN tmux server (a private socket, as every other real-tmux test here
 * does), never the lane's shared default server. On 18 Dec 2026 (#4759, Studio) the default
 * server exited as `new-session` started it, before anything was measured, and the file failed
 * a 45-minute run. A server that exits at start is retried ONCE on a fresh socket; any other
 * failure, a second exit, or a receiver that never becomes ready still fails the test.
 */
function startReceiver(): { session: string; outFile: string; socket: string } {
  const session = `ceiling-test-${process.pid}-${sockets.length}`;
  // `stty raw` matters: in canonical mode the tty line discipline caps a single
  // line at ~1 KB, which would truncate the payload and produce a FALSE
  // failure that looks like the bug under test.
  // Each start gets its own folder (ready and output files) and its own socket, so a retry never
  // sees the first attempt's ready byte or shares its output file with a dying first receiver.
  const start = (): { socket: string; outFile: string; readyFile: string } => {
    const dir = mkdtempSync(join(tmpdir(), 'tmux-ceiling-'));
    dirs.push(dir);
    const outFile = join(dir, 'received.txt');
    const readyFile = join(dir, 'receiver-ready');
    const socket = shortTmuxSocketPath();
    sockets.push(socket);
    execFileSync(tmuxPath, [
      '-S', socket, 'new-session', '-d', '-s', session, '-x', '200', '-y', '50',
      `stty raw -echo; printf 1 > ${readyFile}; cat > ${outFile}`,
    ], { encoding: 'utf-8', timeout: 10_000 });
    return { socket, outFile, readyFile };
  };
  let started: { socket: string; outFile: string; readyFile: string };
  try {
    started = start();
  } catch (e) {
    if (!SERVER_EXITED_AT_START.test(String((e as { stderr?: unknown })?.stderr ?? '') + String((e as Error)?.message ?? ''))) throw e;
    stopServer(sockets[sockets.length - 1]);
    started = start();
  }
  // tmux creating the pane does not mean the child shell has applied raw mode.
  // Sending before this handshake races the canonical TTY line limit (4095 B
  // on Linux), which looks exactly like a dropped tmux chunk.
  if (drain(started.readyFile, 1, 10_000, 30_000) !== 1) throw new Error('tmux receiver did not become ready');
  return { session, outFile: started.outFile, socket: started.socket };
}

/**
 * Wait for the pane to finish delivering, bounded by PROGRESS rather than by a
 * wall-clock guess.
 *
 * The previous form waited a flat 10s. That is a constant standing in for
 * "however long this machine needs to push ~40 KB through a tmux pane in ten
 * chunks" — a number with no derivation, which is fine until the machine is
 * slow. On 2026-08-23 a loaded CI runner delivered 4,095 of 39,978 bytes inside
 * the window and the test reported a byte-exactness failure for what was only
 * an unfinished write. (The same shape as the article this branch adds: a bound
 * on the input to a judgment, picked as a constant, silently deciding the
 * verdict.)
 *
 * Progress is the honest signal. Keep waiting while the file is still growing;
 * give up only once it has STALLED for `stallMs` with the payload short. A real
 * regression — a chunk dropped, a ceiling raised past what tmux accepts —
 * stalls immediately and still fails, and fails FASTER than the old form. A
 * merely slow machine now finishes. The absolute cap remains so a pathological
 * hang cannot run forever.
 */
function drain(outFile: string, expectBytes: number, stallMs = 10_000, maxMs = 120_000): number {
  const hardDeadline = Date.now() + maxMs;
  let size = 0;
  let lastGrowthAt = Date.now();
  while (Date.now() < hardDeadline) {
    if (existsSync(outFile)) {
      const observed = readFileSync(outFile).length;
      if (observed > size) { size = observed; lastGrowthAt = Date.now(); }
      if (size >= expectBytes) return size;
    }
    if (Date.now() - lastGrowthAt >= stallMs) return size;
    execFileSync('/bin/sleep', ['0.25']);
  }
  return size;
}

afterEach(() => {
  for (const s of sockets.splice(0)) stopServer(s);
  // Payload files are left in the OS temp dir deliberately: they are a few tens
  // of KB and the OS reclaims them, whereas a direct rmSync here would violate
  // the destructive-containment guard (lint-no-direct-destructive) that exists
  // precisely so tests cannot hand-roll deletes.
  dirs.splice(0);
});

describe.skipIf(!HAVE_TMUX)('tmux send-keys -l argv ceiling', () => {
  it('a single send-keys -l REJECTS the outage payload (the ceiling is real)', () => {
    const { session, socket } = startReceiver();
    const r = spawnSync(
      tmuxPath,
      ['-S', socket, 'send-keys', '-t', `=${session}:`, '-l', '--', OUTAGE_PAYLOAD],
      { encoding: 'utf-8', timeout: 10_000 },
    );
    expect(r.status).not.toBe(0);
    expect(`${r.stderr}`.toLowerCase()).toContain('too long');
  });

  it('the chunked path delivers the same payload byte-exact', () => {
    const { session, outFile, socket } = startReceiver();
    const chunks = chunkLiteralForTmux(OUTAGE_PAYLOAD);
    expect(chunks.length).toBeGreaterThan(1);

    let deliveredBytes = 0;
    for (const chunk of chunks) {
      const r = spawnSync(tmuxPath, ['-S', socket, ...buildLiteralSendArgs(`=${session}:`, chunk)], {
        encoding: 'utf-8',
        timeout: 10_000,
      });
      expect(r.status, `chunk send failed: ${r.stderr}`).toBe(0);

      // `send-keys` returning only proves that tmux accepted the key batch; it
      // does not prove the receiving pseudo-terminal has drained it. On a
      // loaded runner, enqueueing every chunk back-to-back can overflow that
      // transient queue and lose a suffix even though every command exits 0.
      // Production consumers continuously drain their interactive pane. This
      // deliberately primitive `cat` receiver needs the equivalent backpressure
      // so the control measures argv chunking rather than PTY scheduling luck.
      deliveredBytes += Buffer.byteLength(chunk, 'utf-8');
      expect(drain(outFile, deliveredBytes)).toBe(deliveredBytes);
    }

    const expected = Buffer.byteLength(OUTAGE_PAYLOAD, 'utf-8');
    expect(drain(outFile, expected)).toBe(expected);

    const received = readFileSync(outFile, 'utf-8');
    expect(received).toBe(OUTAGE_PAYLOAD);
  });

  it('the configured chunk size is actually under the live ceiling', () => {
    // Guards against someone "optimising" the chunk size back over the limit.
    const { session, socket } = startReceiver();
    const probe = 'a'.repeat(TMUX_SEND_KEYS_CHUNK_BYTES);
    const r = spawnSync(tmuxPath, ['-S', socket, ...buildLiteralSendArgs(`=${session}:`, probe)], {
      encoding: 'utf-8',
      timeout: 10_000,
    });
    expect(r.status, `a full-size chunk must send in ONE call: ${r.stderr}`).toBe(0);
  });
});
