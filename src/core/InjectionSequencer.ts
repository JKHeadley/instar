/**
 * InjectionSequencer — one writer per tmux pane, without blocking the event loop.
 *
 * Delivering a message into a session is a short synchronous paste followed by
 * a timed submit: the TUI needs 0.5 s (Claude Code) or 1.5 s (Codex) before it
 * accepts Enter, and Codex gets a second Enter 0.3 s later. Those waits used to
 * be `execFileSync('/bin/sleep')` on the server thread, which made every inject
 * atomic for free and froze the whole server for ~516 s a day (CMT-2537).
 *
 * With awaited timers the server thread is free during the wait, so something
 * else must keep any other write from reaching the same pane before the first
 * message's Enter lands (that would submit both as one turn, or submit the
 * second with the first's Enter). This class is that something: a per-key FIFO.
 * A step whose key is idle runs its synchronous head right now, so a paste
 * failure still reaches the caller synchronously; a step whose key is busy waits
 * its turn behind the in-flight submit, exactly as it used to wait out the
 * frozen thread.
 *
 * It also keeps the physical-effect lease safe: a synchronous lease acquire
 * blocks the thread (Atomics.wait), so it must never run while an in-process
 * submit still holds the lease for the same pane. Routing every pane write
 * through here means it never does.
 *
 * The queue is in memory. A queued step is lost if the process exits before it
 * runs; `drainAll` (called on shutdown) gives queued steps a bounded chance to
 * finish first, and `depth` bounds how much a single pane can accumulate.
 */

export interface SequencedStepResult<R> {
  /** What the synchronous head produced (returned to the caller when it ran now). */
  value: R;
  /** The awaited remainder (post-paste wait + Enter). The key stays busy until it settles. */
  tail?: Promise<unknown>;
}

export type SequencedRun<R> =
  | { mode: 'now'; value: R }
  | { mode: 'queued' }
  /** The pane already has `maxDepth` steps waiting; nothing was queued. */
  | { mode: 'refused'; reason: 'pane-queue-full' | 'shutting-down' };

export interface InjectionSequencerOptions {
  /**
   * Most steps that may wait behind one pane's in-flight submit. Beyond it the
   * step is refused so the caller keeps custody (its existing `false` path).
   */
  maxDepth?: number;
}

/**
 * Default per-pane wait-queue depth. Each waiting step drains in about 0.5–1.8 s
 * plus its tmux calls, so 8 bounds one pane's backlog to roughly 15 s of submits:
 * well past any real burst of messages to one session, short enough that the
 * stuck-input recovery and the prepared-row drain are never starved for long.
 */
export const DEFAULT_PANE_QUEUE_DEPTH = 8;

/** One worst-case submit (Codex: 1.5 s settle + 0.3 s between Enters, plus tmux calls). */
const QUEUED_START_MARGIN_MS = 2_000;

export class InjectionSequencer {
  private readonly chains = new Map<string, Promise<void>>();
  private readonly waiting = new Map<string, number>();
  private readonly maxDepth: number;
  private closed = false;
  /** After close(): a queued step may still START only before this instant (ms epoch). */
  private startCutoff = Number.POSITIVE_INFINITY;

  constructor(options: InjectionSequencerOptions = {}) {
    this.maxDepth = Math.max(1, options.maxDepth ?? DEFAULT_PANE_QUEUE_DEPTH);
  }

  /** True while a step for this key is running its head or tail, or waiting in line. */
  isBusy(key: string): boolean {
    return this.chains.has(key);
  }

  /** Keys with a step in flight or waiting (for the journal reconcile's exclusion list). */
  busyKeys(): string[] {
    return [...this.chains.keys()];
  }

  /** Steps waiting behind the in-flight one for this key. */
  depth(key: string): number {
    return this.waiting.get(key) ?? 0;
  }

  /**
   * Run `step` for `key` in order. Idle key → the head runs synchronously and a
   * thrown error propagates to the caller. Busy key → the step runs after every
   * earlier step for that key has settled; its errors go to `onDeferredError`,
   * and its head's value to `onDeferredValue`. Tail failures always go to
   * `onDeferredError` (the caller already returned).
   */
  run<R>(
    key: string,
    /** `deferred` is true when the step runs from the queue, so it can re-check that its
     *  pane is still the one it was accepted for (the session may have died or respawned). */
    step: (ctx: { deferred: boolean }) => SequencedStepResult<R>,
    onDeferredError: (err: unknown) => void,
    /** Receives the head's value when the step ran from the queue (the caller already
     *  returned), so a refusal returned as a value is still reported, never dropped. */
    onDeferredValue?: (value: R) => void,
  ): SequencedRun<R> {
    // After close() (shutdown), nothing new starts: a paste now would have its Enter timer
    // killed at process exit, leaving an unsubmitted draft the next message would merge with.
    // Refusing keeps the write with its caller.
    if (this.closed) return { mode: 'refused', reason: 'shutting-down' };
    const prior = this.chains.get(key);
    if (!prior) {
      // Mark the key busy BEFORE the head runs, so a head that (directly or through a
      // callback) writes to the same pane queues behind itself instead of interleaving.
      let release!: () => void;
      const placeholder = new Promise<void>((resolve) => { release = resolve; });
      this.chains.set(key, placeholder);
      let result: SequencedStepResult<R>;
      try {
        result = step({ deferred: false });
      } catch (err) {
        release();
        this.untrack(key, placeholder);
        throw err;
      }
      const tail = result.tail;
      if (tail) {
        void settle(tail, onDeferredError).then(() => { release(); this.untrack(key, placeholder); });
      } else {
        release();
        this.untrack(key, placeholder);
      }
      return { mode: 'now', value: result.value };
    }
    if (this.depth(key) >= this.maxDepth) return { mode: 'refused', reason: 'pane-queue-full' };
    this.waiting.set(key, this.depth(key) + 1);
    const runQueued = async (): Promise<void> => {
      this.waiting.set(key, Math.max(0, this.depth(key) - 1));
      if (this.closed && Date.now() > this.startCutoff) {
        // Shutting down and too late for a full submit before exit: starting now would paste
        // with an Enter the exit kills. Not started, and reported instead.
        safeCall(onDeferredError, new Error('shutting-down: not started before the shutdown deadline'));
        return;
      }
      let result: SequencedStepResult<R>;
      try { result = step({ deferred: true }); } catch (err) { safeCall(onDeferredError, err); return; }
      try { onDeferredValue?.(result.value); } catch (err) { safeCall(onDeferredError, err); }
      if (result.tail) await settle(result.tail, onDeferredError);
    };
    // prior never rejects (every link catches), but chain on both outcomes regardless so a
    // single failure can never skip the queued writes behind it.
    const done = prior.then(runQueued, runQueued);
    this.chains.set(key, done);
    void done.then(() => this.untrack(key, done));
    return { mode: 'queued' };
  }

  /** Stop accepting new pane writes (shutdown). Writes already running or queued still finish. */
  close(): void {
    this.closed = true;
  }

  /** True once close() ran: callers that start work before calling run() check this first. */
  isClosed(): boolean {
    return this.closed;
  }

  /** Snapshot the current tail without waiting for writes queued later. */
  async waitForCurrentWrites(key: string): Promise<void> {
    await this.chains.get(key);
  }

  /** Resolves when every step currently queued for `key` has settled. */
  async drain(key: string): Promise<void> {
    while (this.chains.has(key)) await this.chains.get(key);
  }

  /**
   * Wait (at most `timeoutMs`) for every pane's queue to settle; resolves with the keys that
   * were still busy at the deadline. Used on shutdown so accepted messages get submitted.
   */
  async drainAll(timeoutMs: number): Promise<string[]> {
    // Re-snapshot until nothing is busy or the deadline passes: a pane that starts a write
    // while another drains must get the remaining time too, not be reported as timed out.
    const deadlineAt = Date.now() + Math.max(0, timeoutMs);
    if (this.closed) {
      // A queued step may still start only while one full submit (Codex: 1.5 s + 0.3 s plus
      // its tmux calls, ~2 s) fits before the deadline; later ones are dropped and reported.
      this.startCutoff = Math.min(this.startCutoff, deadlineAt - QUEUED_START_MARGIN_MS);
    }
    while (this.chains.size > 0) {
      const left = deadlineAt - Date.now();
      if (left <= 0) break;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<void>((resolve) => { timer = setTimeout(resolve, left); });
      try {
        await Promise.race([Promise.all(this.busyKeys().map((k) => this.drain(k))), deadline]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    if (this.closed) this.startCutoff = Math.min(this.startCutoff, Date.now()); // drain over: start nothing more
    return this.busyKeys();
  }

  private untrack(key: string, link: Promise<void>): void {
    if (this.chains.get(key) === link) {
      this.chains.delete(key);
      this.waiting.delete(key);
    }
  }
}

async function settle(tail: Promise<unknown>, onError: (err: unknown) => void): Promise<void> {
  try { await tail; } catch (err) { safeCall(onError, err); }
}

/** An error reporter that throws must never break the chain or raise an unhandled rejection. */
function safeCall(onError: (err: unknown) => void, err: unknown): void {
  try { onError(err); } catch (reportErr) {
    console.error(`[InjectionSequencer] error reporter threw while reporting a pane-write failure: ${reportErr instanceof Error ? reportErr.message : String(reportErr)}`);
  }
}

/** Awaited delay used instead of a synchronous `/bin/sleep` on the server thread. */
export function injectionDelay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
