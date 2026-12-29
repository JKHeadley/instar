/**
 * A session that ended its turn and waits at an empty prompt is not stuck:
 * no notice, no key press, and it is not found again every tick. A session that
 * really hangs is still reported, also when it rested before. Only Codex sessions are
 * asked; what happens to a Claude session did not change.
 */
import { describe, expect, it } from 'vitest';
import type { CodexComposerFrame } from '../../../src/core/CodexComposerAdapter.js';
import { IDLE_PROMPT_PATTERNS } from '../../../src/core/SessionManager.js';
import { ActiveWorkSilenceSentinel, type SessionRegistryEntry } from '../../../src/monitoring/ActiveWorkSilenceSentinel.js';
import { buildActiveWorkSilenceDeps, type OutputActivityTracker } from '../../../src/monitoring/sentinelWiring.js';

const T0 = 1_000_000_000_000;
const MIN = 60_000;
const NAME = 'example-build';
const CLAUDE_DRAFT = '⏺ Read(notes.txt)\n\n❯ a pasted line without its Enter\n  ⏵⏵ bypass permissions on (shift+tab to cycle)';
const HANGING = 'half a line of output and nothing after it';
const PLACEHOLDER = '\x1b[1m›\x1b[0m \x1b[2mAsk Codex to do anything\x1b[0m';
const MODEL_LINE = '  example-model default · /tmp/example · Main';
const lines = (...rows: string[]) => `${rows.join('\n')}\n`;

function codexFrame(over: Partial<CodexComposerFrame> = {}): CodexComposerFrame {
  return {
    ansiViewport: lines('• Ran ls', '', PLACEHOLDER, '', MODEL_LINE, ''),
    joinedViewport: lines('• Ran ls', '', '› Ask Codex to do anything', '', MODEL_LINE, ''),
    cursorX: 2, cursorY: 2, width: 80, height: 6,
    alternateOn: false, paneInMode: false, stableMetadata: true,
    ...over,
  };
}

type Wiring = Omit<Parameters<typeof buildActiveWorkSilenceDeps>[0], 'tracker' | 'sessions' | 'escalate'>;

/** One quiet session behind the wiring the server uses; only the clock and the terminal are stand-ins. */
function watch(wiring: Wiring, names = [NAME], pane = HANGING) {
  let now = T0;
  const notices: string[] = [];
  const sessions = names.map((sessionName): SessionRegistryEntry => ({ sessionName, lastOutputAt: T0 - 31 * MIN, paused: false }));
  const seen = { keys: [] as string[], found: 0 };
  const sentinel = new ActiveWorkSilenceSentinel({
    ...buildActiveWorkSilenceDeps({
      isCleanIdlePrompt: (frame) => IDLE_PROMPT_PATTERNS.some((p) => frame.includes(p)),
      ...wiring,
      tracker: { snapshotForMonitoring: () => sessions } as unknown as OutputActivityTracker,
      sessions: {
        captureOutput: () => pane, isSessionAlive: () => true, listRunningSessions: () => [],
        sendKey: (name: string) => { seen.keys.push(name); return true; },
      },
      escalate: async (_name, text) => { notices.push(text); },
    }),
    now: () => now,
    setTimer: (fn) => { fn(); return 0 as unknown as ReturnType<typeof setTimeout>; },
    clearTimer: () => {},
  });
  sentinel.on('silence', () => { seen.found++; });
  return {
    sentinel, notices, session: sessions[0], seen,
    status: () => sentinel.listActive().map((s) => `${s.sessionName} ${s.status}`).sort(),
    async tick(times = 1) {
      for (let i = 0; i < times; i++) {
        now += MIN;
        sentinel.tick();
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    },
    /** The session prints something now and then says nothing for 31 minutes. */
    printsThenGoesQuiet() { sessions[0].lastOutputAt = now; now += 31 * MIN; },
  };
}

/** A Codex session; `read` answers each reading of its full screen. */
function codex(read: () => CodexComposerFrame | null | Promise<CodexComposerFrame | null>, over: Partial<Wiring> = {}, names?: string[], pane?: string) {
  const asked: string[] = [];
  const wiring = {
    captureFrame: () => HANGING,
    frameworkForSession: () => 'codex-cli' as const,
    captureCodexFrame: async (name: string) => { asked.push(name); return read(); },
    ...over,
  };
  return { asked, ...watch(wiring, names, pane) };
}

const DRAFT = codexFrame({
  ansiViewport: lines('• Ran ls', '', '› half a thought', '', MODEL_LINE, ''),
  joinedViewport: lines('• Ran ls', '', '› half a thought', '', MODEL_LINE, ''), cursorX: 16,
});

describe('ActiveWorkSilenceSentinel: a resting Codex session', () => {
  it('is found and recorded once, gets no key press and no notice, and its screen is read once, however often the watcher looks', async () => {
    const recorded: string[] = [];
    const w = codex(() => codexFrame(), { recordEvent: (event) => { recorded.push(event); } });
    await w.tick(6);
    expect(recorded.filter((event) => event === 'suppressed_resting')).toHaveLength(1);
    expect(w.seen).toEqual({ keys: [], found: 1 });
    expect(w.notices).toEqual([]);
    expect(w.asked).toEqual([NAME]);
  });

  it('does not count as being recovered, so the clean-up of idle sessions still reaches it', async () => {
    const w = codex(() => codexFrame());
    await w.tick(2);
    expect(w.status()).toEqual([`${NAME} resting`]);
    expect(w.sentinel.isRecoveryActive(NAME)).toBe(false);
  });

  it('is reported when it gets new work and hangs in it', async () => {
    let frame = codexFrame();
    const w = codex(() => frame);
    await w.tick(2);
    expect(w.notices).toEqual([]);
    frame = DRAFT;
    w.printsThenGoesQuiet();
    await w.tick(2);
    expect(w.notices).toHaveLength(1);
  });

  it('is looked at again once its screen could not be read for a while', async () => {
    let frame = codexFrame();
    const w = codex(() => frame);
    await w.tick();
    expect(w.notices).toEqual([]);
    w.session.observationUnavailable = true;
    await w.tick();
    w.session.observationUnavailable = false;
    frame = DRAFT;
    await w.tick();
    expect(w.notices).toHaveLength(1);
  });

  it('gets one key press and no notice when the turn ends between the two looks', async () => {
    let looks = 0;
    const w = codex(() => (looks++ === 0 ? DRAFT : codexFrame()));
    await w.tick(4);
    expect(w.seen).toEqual({ keys: [NAME], found: 1 });
    expect(w.notices).toEqual([]);
  });

  it('gets no key press when the first two readings give nothing', async () => {
    let looks = 0;
    const w = codex(() => (looks++ < 2 ? null : codexFrame()));
    await w.tick(3);
    expect(w.asked).toHaveLength(3);
    expect(w.seen.keys).toEqual([]);
    expect(w.notices).toEqual([]);
  });

  it('is read after the other one when two rest at once, also when a reading fails', async () => {
    let reading = 0;
    let most = 0;
    let looks = 0;
    const w = codex(async () => {
      most = Math.max(most, ++reading);
      await Promise.resolve();
      reading--;
      if (looks++ === 0) throw new Error('no answer');
      return codexFrame();
    }, {}, ['example-one', 'example-two']);
    await w.tick(4);
    expect(most).toBe(1);
    expect(w.seen.keys).toEqual(['example-one']);
    expect(w.notices).toEqual([]);
    expect(w.status()).toEqual(['example-one resting', 'example-two resting']);
  });

  it('is not assumed while a helper works', async () => {
    const w = codex(() => codexFrame(), { hasActiveSubagents: () => true });
    await w.tick();
    expect(w.status()).toEqual([`${NAME} suppressed-active`]);
  });

  const DIALOG = lines('Allow this command?', '', '› 1. Yes', '  2. No', '', '');
  it.each<[string, () => CodexComposerFrame | null, string?]>([
    ['a half-typed draft', () => DRAFT],
    ['a turn that hangs', () => codexFrame({
      ansiViewport: lines('Working (9m 02s • esc to interrupt)', '', PLACEHOLDER, '', MODEL_LINE, ''),
      joinedViewport: lines('Working (9m 02s • esc to interrupt)', '', '› Ask Codex to do anything', '', MODEL_LINE, ''),
    })],
    ['an open dialog, without a key that would answer it,', () => codexFrame({ ansiViewport: DIALOG, joinedViewport: DIALOG }), DIALOG],
    ['a screen that changed while it was read', () => codexFrame({ stableMetadata: false })],
    ['no screen at all', () => null],
    ['a reading that fails', () => { throw new Error('no answer'); }],
  ])('%s is still reported', async (_what, read, dialog) => {
    const w = codex(read, {}, undefined, dialog);
    await w.tick();
    expect(w.seen.keys).toEqual(dialog ? [] : [NAME]);
    expect(w.notices).toHaveLength(1);
  });
});

describe('ActiveWorkSilenceSentinel: after a notice', () => {
  it('reports a second hang when the session worked on in between', async () => {
    const w = codex(() => DRAFT);
    await w.tick(2);
    expect(w.notices).toHaveLength(1);
    w.printsThenGoesQuiet(); // unseen by a tick in between
    await w.tick(2);
    expect(w.notices).toHaveLength(2);
    w.session.lastOutputAt += 31 * MIN; // and once with ticks while it works
    await w.tick(40);
    expect(w.notices).toHaveLength(3);
  });

  it('sends no second notice when the session worked on and then rests', async () => {
    let frame = DRAFT;
    const w = codex(() => frame);
    await w.tick(2);
    frame = codexFrame();
    w.printsThenGoesQuiet();
    await w.tick(3);
    expect(w.notices).toHaveLength(1);
    expect(w.status()).toEqual([`${NAME} resting`]);
  });

  it('never reports the same hang twice, however long it lasts', async () => {
    const w = codex(() => DRAFT);
    await w.tick(300);
    expect(w.notices).toHaveLength(1);
    expect(w.seen.keys).toEqual([NAME]);
  });
});

describe('ActiveWorkSilenceSentinel: a Claude session is treated as before', () => {
  it('still gets its Enter for a text that waits in the input line, and no Codex screen is read for it', async () => {
    const w = codex(() => codexFrame(), { captureFrame: () => CLAUDE_DRAFT, frameworkForSession: () => 'claude-code' });
    await w.tick(3);
    expect(w.seen).toEqual({ keys: [NAME, NAME, NAME], found: 3 });
    expect(w.notices).toEqual([]);
    expect(w.asked).toEqual([]);
  });
});
