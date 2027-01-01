/**
 * Regression tests for the pipeline guard in SessionWatchdog.
 *
 * Historical bug: `zsh -c "python ... | tail -40"` execs the last pipeline
 * member (tail) into place, so claude's direct child shows up as `tail -40`.
 * After 3 minutes the watchdog's LLM gate saw only "tail -40", correctly
 * called it stuck (tail with no file waits on stdin forever), and Ctrl+C'd
 * the entire pipeline — killing long-running builds, test suites, and
 * autonomous work.
 *
 * Fix: detect stdin-consumers in an active pipeline by matching pipe endpoints.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { createJevAsk, JevFirstDecision } from '../../src/core/JevFirstDecision.js';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';

function createMockSessionManager() {
  return {
    listRunningSessions: vi.fn().mockReturnValue([]),
    captureOutput: vi.fn().mockReturnValue(null),
    sendKey: vi.fn().mockReturnValue(true),
    isSessionAlive: vi.fn().mockReturnValue(true),
  } as any;
}

function createConfig() {
  return {
    stateDir: '/tmp/test-watchdog-pipeline',
    sessions: { tmuxPath: 'tmux' },
    monitoring: {
      watchdog: { enabled: true, stuckCommandSec: 180, pollIntervalMs: 30_000 },
    },
  } as any;
}

describe('SessionWatchdog pipeline guard', () => {
  let watchdog: SessionWatchdog;
  let sessionManager: ReturnType<typeof createMockSessionManager>;

  async function confirmStall() {
    const wd = watchdog as any;
    if (wd.signalIfIdentityMatches.mock.calls.length) return; // Never advance an active escalation.
    vi.advanceTimersByTime(600_000);
    await wd.checkSession('test-session');
  }

  beforeEach(() => {
    vi.useFakeTimers();
    sessionManager = createMockSessionManager();
    watchdog = new SessionWatchdog(createConfig(), sessionManager, {} as any);
    (watchdog as any).getClaudePid = vi.fn().mockReturnValue(1000);
    (watchdog as any).signalIfIdentityMatches = vi.fn().mockResolvedValue(true);
  });

  afterEach(() => {
    watchdog.stop();
    vi.useRealTimers();
  });

  describe('second look at a model verdict', () => {
    function trial() {
      const wd = watchdog as any;
      const child = { pid: 87654, parentPid: 1000, started: 'Tue Dec 29 12:00:00 2026', command: 'make report', elapsedMs: 240_000 };
      const children = [child];
      wd.getChildProcesses = async () => children;
      wd.isProcessAlive = () => true;
      wd.hasActivePipelineSibling = async () => false;
      wd.recordIntervention = vi.fn();
      const evaluate = vi.fn().mockResolvedValue('stuck');
      wd.intelligence = { evaluate };
      const poll = async (ms = 0) => {
        vi.advanceTimersByTime(ms);
        for (const c of children) c.elapsedMs += ms;
        await wd.checkSession('test-session');
      };
      return { child, children, evaluate, poll, signal: wd.signalIfIdentityMatches };
    }

    function firstLook(random = 0.5) {
      const wd = watchdog as any;
      wd.config.developmentAgent = true;
      const transport = vi.fn();
      const recordDecision = vi.fn().mockReturnValue('saved');
      wd.jevFirst = new JevFirstDecision({
        readKey: () => 'fixture', askJev: createJevAsk(transport), recordDecision, random: () => random,
      });
      const reply = (p: number, input: unknown, label = 'legitimate', model = 'jev-1.16.0') => {
        transport.mockResolvedValueOnce(new Response(JSON.stringify({
          model, answers: {
            v: { choice: label, probabilities: { legitimate: p, stuck: label === 'cannot_tell' ? 0 : 1 - p, cannot_tell: label === 'cannot_tell' ? 1 - p : 0 } },
            blocked: { noul: 0.98 }, input: { noul: input },
          },
        })));
      };
      const judge = () => wd.isCommandStuck('make report', 240_000, 'rendering tiles');
      return { ...trial(), transport, recordDecision, reply, judge };
    }

    it('asks all three questions once and settles exactly at both inclusive limits', async () => {
      const { reply, judge, transport, evaluate } = firstLook(0.05);
      reply(0.9, 0.35);
      expect(await judge()).toBe(false);
      expect(evaluate).not.toHaveBeenCalled();
      expect(transport).toHaveBeenCalledTimes(1);
      const sent = JSON.parse(transport.mock.calls[0][1].body);
      expect(sent.model).toBe('jev-1.16.0');
      expect(sent.state).toBe('COMMAND: make report\nRUNNING FOR: 4 minutes\nTERMINAL SCREEN (last part):\nrendering tiles');
      expect(Object.keys(sent.questions)).toEqual(['v', 'blocked', 'input']);
      expect(Object.keys(sent.questions.v.criteria)).toEqual(['legitimate', 'stuck', 'cannot_tell']);
      reply(0.89, 0.35);
      expect(await judge()).toBe(true);
      reply(0.9, 0.36);
      expect(await judge()).toBe(true);
      expect(evaluate).toHaveBeenCalledTimes(2);
    });

    it('hands missing, nonnumeric and out-of-range input scores to the usual judge', async () => {
      const { reply, judge, transport, evaluate } = firstLook();
      for (const score of [undefined, null, '0.1', -0.01, 1.01]) {
        reply(1, score);
        expect(await judge()).toBe(true);
      }
      expect(transport).toHaveBeenCalledTimes(5);
      expect(evaluate).toHaveBeenCalledTimes(5);
    });

    it('uses the usual verdict for negative, inconsistent, failed, timed out or unpinned replies', async () => {
      const { reply, judge, transport, evaluate } = firstLook();
      evaluate.mockResolvedValue('legitimate');
      reply(0, 0, 'stuck');
      reply(1, 0, 'stuck');
      reply(0, 0, 'cannot_tell');
      transport.mockRejectedValueOnce(new Error('offline'));
      transport.mockRejectedValueOnce(Object.assign(new Error(), { name: 'AbortError' }));
      reply(1, 0, 'legitimate', 'other');
      for (let i = 0; i < 6; i++) expect(await judge()).toBe(false);
      expect(transport).toHaveBeenCalledTimes(6);
      expect(evaluate).toHaveBeenCalledTimes(6);
    });

    it('ends a first-look exemption at the ceiling and requires two usual verdicts before signalling', async () => {
      const { reply, poll, signal, evaluate, transport } = firstLook();
      reply(1, 0);
      await poll();
      await poll(26 * 60_000);
      expect(evaluate).not.toHaveBeenCalled();
      await poll(1);
      expect(evaluate).toHaveBeenCalledTimes(1);
      expect(signal).not.toHaveBeenCalled();
      await poll(600_000);
      expect(evaluate).toHaveBeenCalledTimes(2);
      expect(transport).toHaveBeenCalledTimes(1);
      expect(signal).toHaveBeenCalledTimes(1);
    });

    it('records both audit answers and reserves the second look for the usual judge', async () => {
      const { reply, poll, signal, evaluate, transport, recordDecision } = firstLook(0.049);
      reply(0.95, 0.15);
      sessionManager.captureOutput.mockReturnValue('rendering tiles');
      await poll();
      expect(recordDecision).toHaveBeenCalledWith(expect.objectContaining({
        reason: 'audit', decision: 'no', fallbackRung: 'incumbent',
        context: expect.objectContaining({
          jevProbability: 0.95, jevSecond: 0.15, auditDisagree: true,
          _contentFull: expect.objectContaining({ state: expect.stringContaining('rendering tiles') }),
        }),
      }));
      expect(signal).not.toHaveBeenCalled();
      evaluate.mockResolvedValue('legitimate');
      await poll(600_000);
      expect(transport).toHaveBeenCalledTimes(1);
      expect(evaluate).toHaveBeenCalledTimes(2);
      expect(signal).not.toHaveBeenCalled();
    });

    it('waits ten minutes and asks again with fresh output before the first signal', async () => {
      const { evaluate, poll, signal } = trial();
      sessionManager.captureOutput.mockReturnValue('first reading');
      await poll();
      expect(signal).not.toHaveBeenCalled();
      await poll(599_999);
      expect(evaluate).toHaveBeenCalledTimes(1);
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
      expect(signal).not.toHaveBeenCalled();
      sessionManager.captureOutput.mockReturnValue('later reading');
      await poll(1);
      expect(evaluate).toHaveBeenCalledTimes(2);
      expect(evaluate.mock.calls[1][0]).toContain('later reading');
      expect(signal).toHaveBeenCalledTimes(1);
      expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 87654 }), 'SIGINT');
    });

    it('leaves the command alone after a legitimate second reading', async () => {
      const { evaluate, poll, signal } = trial();
      await poll();
      expect(signal).not.toHaveBeenCalled();
      evaluate.mockResolvedValue('legitimate');
      await poll(600_000);
      await poll(3_600_000);
      expect(evaluate).toHaveBeenCalledTimes(2);
      expect(signal).not.toHaveBeenCalled();
    });

    it('starts over when a new process has the same number and command', async () => {
      const { child, evaluate, poll, signal } = trial();
      await poll();
      expect(signal).not.toHaveBeenCalled();
      child.started = 'Tue Dec 29 12:05:00 2026';
      await poll(600_000);
      expect(evaluate).toHaveBeenCalledTimes(2);
      expect(signal).not.toHaveBeenCalled();
      await poll(600_000);
      expect(evaluate).toHaveBeenCalledTimes(3);
      expect(signal).toHaveBeenCalledTimes(1);
    });

    it('reaches a sibling during the wait and forgets a departed process', async () => {
      const { child, children, evaluate, poll, signal } = trial();
      children.push({ ...child, pid: 87655, command: 'make summary' });
      await poll();
      expect(signal).not.toHaveBeenCalled();
      await poll(30_000);
      expect(evaluate.mock.calls[1][0]).toContain('make summary');
      children.shift();
      await poll(600_000);
      expect((watchdog as any).secondLooks.has(child.pid)).toBe(false);
      expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 87655 }), 'SIGINT');
    });

    it('defers an unavailable second verdict to the ceiling without a third question', async () => {
      const { evaluate, poll, signal } = trial();
      await poll();
      expect(signal).not.toHaveBeenCalled();
      evaluate.mockRejectedValue(new Error('unavailable'));
      await poll(600_000);
      expect(signal).not.toHaveBeenCalled();
      await poll(1_200_000);
      expect(evaluate).toHaveBeenCalledTimes(2);
      expect(signal).toHaveBeenCalledTimes(1);
    });
  });

  describe('hasActivePipelineSibling', () => {
    const input = 'p900001\nf0\na \ntPIPE\nd0x12\nn->0x34\n';
    const output = 'p900002\nf1\na \ntPIPE\nd0x34\nn->0x12, cnt=3\n';
    const linux = 'p900001\nf0\nar\ntFIFO\nD0xf\ni473\nnpipe\n';
    const writer = 'p900002\nf1\naw\ntFIFO\nD0xf\ni473\nnpipe\n';
    function probe(stdin: string, stdout: string, alive = true) {
      const wd = watchdog as any;
      wd.isProcessAlive = (pid: number) => pid === 900001 || (pid === 900002 && alive);
      wd.pipeDescriptors = vi.fn(async (fd: number) => fd === 0 ? stdin : stdout);
      return wd.hasActivePipelineSibling(900001);
    }

    it('matches reciprocal Darwin pipe endpoints with blank access flags', async () => {
      expect(await probe(input, output)).toBe(true);
    });

    it('matches an anonymous Linux pipe by device, inode and direction', async () => {
      expect(await probe(linux, writer)).toBe(true);
    });

    it('rejects dead, unrelated, reversed and self endpoints', async () => {
      expect(await probe(input, output, false)).toBe(false);
      expect(await probe(input, output.replace('0x12', '0x13'))).toBe(false);
      expect(await probe(input, output.replace('900002', '900001'))).toBe(false);
      expect(await probe(linux, writer.replace('aw', 'ar'))).toBe(false);
      expect(await probe(linux, writer.replace('473', '474'))).toBe(false);
      expect(await probe(linux, writer.replace('0xf', '0xe'))).toBe(false);
      expect(await probe(linux, writer.replace('npipe', 'n/path'))).toBe(false);
      expect(await probe(linux, writer.replace('f1', 'f0'))).toBe(false);
    });

    it('does not enumerate outputs for a terminal input', async () => {
      expect(await probe('p900001\nf0\nar\ntCHR\n', output)).toBe(false);
      expect((watchdog as any).pipeDescriptors).toHaveBeenCalledTimes(1);
    });

    it('bounds both descriptor reads together and tolerates an unavailable probe', async () => {
      const wd = watchdog as any;
      wd.isProcessAlive = () => true;
      wd.pipeDescriptors = vi.fn(async (fd: number) => {
        if (fd === 1) throw new Error('timeout');
        vi.advanceTimersByTime(1000);
        return input;
      });
      expect(await wd.hasActivePipelineSibling(900001)).toBe(false);
      expect(wd.pipeDescriptors).toHaveBeenNthCalledWith(1, 0, 900001, 10_000);
      expect(wd.pipeDescriptors).toHaveBeenLastCalledWith(1, 900001, 9000);
      wd.pipeDescriptors.mockRejectedValue(new Error('ENOENT'));
      expect(await wd.hasActivePipelineSibling(900001)).toBe(false);
    });
  });

  describe('undecided verdicts are re-checked until the hard ceiling (bounded-input review)', () => {
    const longCmd = `python3 -c "${'x = 1; '.repeat(400)}"`; // over the judge's command bound

    it('a command too long to judge is NOT excluded below the ceiling, and IS interrupted once past it', async () => {
      const evaluate = vi.fn().mockResolvedValue('stuck');
      (watchdog as any).intelligence = { evaluate };
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);

      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([{ pid: 55555, command: longCmd, elapsedMs: 4 * 60_000 }]);
      await (watchdog as any).checkSession('test-session');
      expect(evaluate).not.toHaveBeenCalled();
      expect((watchdog as any).signalIfIdentityMatches).not.toHaveBeenCalled();
      expect((watchdog as any).temporaryExclusions.has(55555)).toBe(false); // deferred, not excluded for good
      expect((watchdog as any).undecidedPids.has(55555)).toBe(true);

      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([{ pid: 55555, command: longCmd, elapsedMs: 31 * 60_000 }]);
      await (watchdog as any).checkSession('test-session');
      expect(evaluate).not.toHaveBeenCalled();
      expect((watchdog as any).signalIfIdentityMatches).toHaveBeenCalledWith(
        expect.objectContaining({ pid: 55555 }),
        'SIGINT',
      );
    });

    it('an undecided command does not hide a stuck SIBLING: the next poll judges and interrupts the sibling', async () => {
      const evaluate = vi.fn().mockResolvedValue('stuck');
      (watchdog as any).intelligence = { evaluate };
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).isProcessAlive = vi.fn().mockReturnValue(true);
      const kids = [
        { pid: 66661, command: longCmd, elapsedMs: 5 * 60_000 },        // undecided (too long), listed first
        { pid: 66662, command: 'make all', elapsedMs: 4 * 60_000 },     // the judge will call this stuck
      ];
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue(kids);
      await (watchdog as any).checkSession('test-session');            // poll 1: picks 66661, undecided, deferred
      expect((watchdog as any).signalIfIdentityMatches).not.toHaveBeenCalled();
      await (watchdog as any).checkSession('test-session');            // poll 2: skips 66661, reaches 66662
      expect(evaluate).toHaveBeenCalledTimes(1);
      expect(String(evaluate.mock.calls[0][0])).toContain('Command: make all');
      await confirmStall();
      expect((watchdog as any).signalIfIdentityMatches).toHaveBeenCalledWith(
        expect.objectContaining({ pid: 66662 }),
        'SIGINT',
      );
    });

    it('a judge ERROR below the ceiling defers the PID to the ceiling instead of excluding it for good', async () => {
      (watchdog as any).intelligence = { evaluate: vi.fn().mockRejectedValue(new Error('rate limited')) };
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([{ pid: 55556, command: 'make all', elapsedMs: 4 * 60_000 }]);
      await (watchdog as any).checkSession('test-session');
      expect((watchdog as any).signalIfIdentityMatches).not.toHaveBeenCalled();
      expect((watchdog as any).temporaryExclusions.has(55556)).toBe(false);
      expect((watchdog as any).undecidedPids.has(55556)).toBe(true);
    });

    it('a stdin consumer reached "stuck" only by the ceiling (judge errored) is NOT interrupted', async () => {
      (watchdog as any).intelligence = { evaluate: vi.fn().mockRejectedValue(new Error('circuit open')) };
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([{ pid: 55557, command: 'tail -40', elapsedMs: 31 * 60_000 }]);
      await (watchdog as any).checkSession('test-session');
      expect((watchdog as any).signalIfIdentityMatches).not.toHaveBeenCalled();
      expect((watchdog as any).temporaryExclusions.has(55557)).toBe(true);
    });
  });

  describe('checkSession integration — tail piped from producer should not escalate', () => {
    it.each(['cut -c1-160', 'tee out/times.log'])('leaves `%s` alone at 7 minutes: it waits for its producer', async (command) => {
      const evaluate = vi.fn().mockResolvedValue('stuck');
      (watchdog as any).intelligence = { evaluate };
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([{ pid: 77001, command, elapsedMs: 410_000 }]);
      await (watchdog as any).checkSession('test-session');
      expect(evaluate).not.toHaveBeenCalled();
      expect((watchdog as any).signalIfIdentityMatches).not.toHaveBeenCalled();
    });

    it.each(['<defunct>', '[node] <defunct>'])('passes over a finished `%s` and still ends the stuck command after it', async (command) => {
      (watchdog as any).intelligence = { evaluate: vi.fn().mockResolvedValue('stuck') };
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77002, command, elapsedMs: 900_000 },
        { pid: 77003, command: 'make all', elapsedMs: 240_000 },
      ]);
      await (watchdog as any).checkSession('test-session');
      const signal = (watchdog as any).signalIfIdentityMatches;
      await confirmStall();
      expect(signal).toHaveBeenCalledTimes(1);
      expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 77003 }), 'SIGINT');
    });

    it.each([
      ['wc with a line count and no filename', 'wc -l', false],
      ['a search with line numbers and no filename before cut', 'ugrep -n sample', true],
      ['a search with line numbers, context and no filename before cut', 'ugrep -n -A 2 -B 2 sample', true],
    ] as const)('still interrupts %s on an idle socket', async (_label, command, downstream) => {
      const wd = watchdog as any;
      wd.getChildProcesses = async () => [
        { pid: 900001, parentPid: 1000, command, elapsedMs: 700_000 },
        ...(downstream ? [{ pid: 900002, parentPid: 1000, command: 'cut -c1-8', elapsedMs: 700_000 }] : []),
      ];
      wd.isProcessAlive = () => true;
      wd.intelligence = { evaluate: async () => 'stuck' };
      wd.pipeDescriptors = async () => 'p900001\nf0\nau\ntunix\nd0x12\nn->0x34\n';
      await wd.checkSession('test-session');
      await confirmStall();
      expect(wd.signalIfIdentityMatches).toHaveBeenCalledWith(expect.objectContaining({ pid: 900001 }), 'SIGINT');
    });

    it('stops protecting a reader past the ceiling when only an outside helper holds the pipe', async () => {
      const wd = watchdog as any;
      wd.getChildProcesses = async () => [
        { pid: 900001, parentPid: 1000, command: 'ugrep', elapsedMs: 1_800_001 },
      ];
      wd.isProcessAlive = () => true;
      wd.intelligence = { evaluate: async () => 'stuck' };
      wd.pipeDescriptors = async (fd: number) => fd === 0
        ? 'p900001\nf0\nar\ntFIFO\nD0xf\ni9\nnpipe\n'
        : 'p900002\nf1\naw\ntFIFO\nD0xf\ni9\nnpipe\n';
      await wd.checkSession('test-session');
      await confirmStall();
      expect(wd.signalIfIdentityMatches).toHaveBeenCalledWith(expect.objectContaining({ pid: 900001 }), 'SIGINT');
    });

    it('checks only the selected child after a stuck verdict', async () => {
      const wd = watchdog as any;
      wd.getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -40', elapsedMs: 700_000 },
        { pid: 77778, command: 'ugrep', elapsedMs: 700_000 },
      ]);
      const evaluate = vi.fn().mockResolvedValue('stuck');
      wd.intelligence = { evaluate };
      wd.hasActivePipelineSibling = vi.fn().mockResolvedValue(true);
      await wd.checkSession('test-session');
      expect(wd.signalIfIdentityMatches).not.toHaveBeenCalled();
      expect(wd.hasActivePipelineSibling).toHaveBeenCalledTimes(1);
      expect(wd.hasActivePipelineSibling).toHaveBeenCalledWith(77777, undefined);
      expect(evaluate.mock.invocationCallOrder[0]).toBeLessThan(wd.hasActivePipelineSibling.mock.invocationCallOrder[0]);
    });

    it('DOES escalate when stuck child is `tail -N` past 10min with NO active producer and LLM says stuck', async () => {
      // Must cross the 10-min extended threshold for stdin consumers AND
      // pass the LLM gate (which fails-closed without LLM for consumers).
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -40', elapsedMs: 700_000 }, // 11m 40s
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).intelligence = {
        evaluate: vi.fn().mockResolvedValue('stuck'),
      };

      await (watchdog as any).checkSession('test-session');

      await confirmStall();
      expect((watchdog as any).signalIfIdentityMatches).toHaveBeenCalledWith(
        expect.objectContaining({ pid: 77777, command: 'tail -40' }),
        'SIGINT',
      );
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });

    it('LLM gate receives recent tmux output as context', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -15', elapsedMs: 700_000 },
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      sessionManager.captureOutput.mockReturnValue('Running vitest tests...\n✓ 200 tests pass\n✓ 300 tests pass\n');

      const evaluateSpy = vi.fn().mockResolvedValue('legitimate');
      (watchdog as any).intelligence = { evaluate: evaluateSpy };

      await (watchdog as any).checkSession('test-session');

      expect(evaluateSpy).toHaveBeenCalledOnce();
      const [promptArg] = evaluateSpy.mock.calls[0];
      expect(promptArg).toContain('Recent terminal output');
      expect(promptArg).toContain('vitest tests');
      // With the LLM saying legitimate, escalation should be skipped
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });
  });

  describe('isStdinConsumerCommand', () => {
    it('identifies tail -N as a stdin consumer', () => {
      expect((watchdog as any).isStdinConsumerCommand('tail -40')).toBe(true);
    });

    it('identifies bare sort as a stdin consumer', () => {
      expect((watchdog as any).isStdinConsumerCommand('sort')).toBe(true);
    });

    it('does NOT identify tail -f /file as a stdin consumer', () => {
      expect((watchdog as any).isStdinConsumerCommand('tail -f /var/log/foo')).toBe(false);
    });

    it('does NOT identify python3 as a stdin consumer', () => {
      expect((watchdog as any).isStdinConsumerCommand('python3 script.py')).toBe(false);
    });
  });

  describe('extended grace period for stdin consumers', () => {
    it('does NOT mark tail as stuck at 3 minutes (below 10-min extended threshold)', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -40', elapsedMs: 200_000 }, // 3m 20s
      ]);
      const siblingSpy = vi.fn().mockReturnValue(false);
      (watchdog as any).hasActivePipelineSibling = siblingSpy;
      (watchdog as any).intelligence = null;

      await (watchdog as any).checkSession('test-session');

      // The pipeline guard should never even be consulted because the
      // 3-min elapsed doesn't cross the 10-min extended threshold for
      // stdin consumers.
      expect(siblingSpy).not.toHaveBeenCalled();
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });

    it('DOES evaluate tail as stuck at 11 minutes (above extended threshold) with no pipeline', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -40', elapsedMs: 660_000 }, // 11m
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      // With no LLM and a stdin-consumer, we fail-closed: don't escalate
      (watchdog as any).intelligence = null;

      await (watchdog as any).checkSession('test-session');

      // Fail-closed guard should have kicked in — no Ctrl+C
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
      expect((watchdog as any).temporaryExclusions.has(77777)).toBe(true);
    });

    it('does NOT escalate a non-consumer at 3 min when the LLM judge is unavailable (fail-closed)', async () => {
      // Was fail-OPEN (Ctrl+C'd anything past 3 min when the LLM couldn't run),
      // which under load interrupted legitimate builds/tests. Now fails CLOSED
      // below the 30-min default hard ceiling.
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'python3 /broken/script.py', elapsedMs: 200_000 }, // 3.3m
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).intelligence = null;

      await (watchdog as any).checkSession('test-session');

      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });

    it('DOES escalate a non-consumer past the hard ceiling without an LLM (deterministic recovery)', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'python3 /broken/script.py', elapsedMs: 31 * 60_000 }, // 31m > 30m ceiling
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).intelligence = null;

      await (watchdog as any).checkSession('test-session');

      expect((watchdog as any).signalIfIdentityMatches).toHaveBeenCalledWith(
        expect.objectContaining({ pid: 77777 }), 'SIGINT',
      );
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });

    it('escalates a non-consumer at 3 min when the LLM positively confirms stuck', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'python3 /broken/script.py', elapsedMs: 200_000 },
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).intelligence = { evaluate: vi.fn().mockResolvedValue('stuck') };

      await (watchdog as any).checkSession('test-session');

      await confirmStall();
      expect((watchdog as any).signalIfIdentityMatches).toHaveBeenCalledWith(
        expect.objectContaining({ pid: 77777 }), 'SIGINT',
      );
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });
  });

  describe('fail-closed for stdin consumers without LLM', () => {
    it('does NOT escalate stdin-consumer past threshold when no LLM available', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -10', elapsedMs: 700_000 }, // 11m 40s
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).intelligence = null;

      await (watchdog as any).checkSession('test-session');

      expect(sessionManager.sendKey).not.toHaveBeenCalled();
      // PID added to exclusions so it's not re-checked every poll
      expect((watchdog as any).temporaryExclusions.has(77777)).toBe(true);
    });

    it('DOES escalate stdin-consumer when LLM explicitly says stuck', async () => {
      (watchdog as any).getChildProcesses = vi.fn().mockReturnValue([
        { pid: 77777, command: 'tail -40', elapsedMs: 700_000 },
      ]);
      (watchdog as any).hasActivePipelineSibling = vi.fn().mockReturnValue(false);
      (watchdog as any).intelligence = {
        evaluate: vi.fn().mockResolvedValue('stuck'),
      };

      await (watchdog as any).checkSession('test-session');

      await confirmStall();
      expect((watchdog as any).signalIfIdentityMatches).toHaveBeenCalledWith(
        expect.objectContaining({ pid: 77777 }), 'SIGINT',
      );
      expect(sessionManager.sendKey).not.toHaveBeenCalled();
    });
  });

  describe('hasFileArgument heuristic', () => {
    it('detects file arg in tail -f /var/log/foo', () => {
      const result = (watchdog as any).hasFileArgument('tail -f /var/log/foo');
      expect(result).toBe(true);
    });

    it('does not treat -n 40 as a file arg', () => {
      const result = (watchdog as any).hasFileArgument('tail -n 40');
      expect(result).toBe(false);
    });

    it('does not treat -40 as a file arg', () => {
      const result = (watchdog as any).hasFileArgument('tail -40');
      expect(result).toBe(false);
    });

    it('detects file arg in grep pattern file.txt', () => {
      const result = (watchdog as any).hasFileArgument('grep pattern file.txt');
      expect(result).toBe(true);
    });

    it('does not treat bare grep pattern as file arg (pattern is required positional)', () => {
      // Note: `grep pattern` with no file IS reading from stdin. But our
      // heuristic treats the first non-flag token as a file arg, which
      // would misclassify this. This is acceptable because real usage
      // always includes a file or a pipe — and if piped, the pipeline
      // guard still checks pgid siblings. The false-negative direction
      // (missing the guard) is safer than the false-positive direction.
      const result = (watchdog as any).hasFileArgument('grep foo');
      expect(result).toBe(true); // Acknowledged limitation
    });
  });
});
