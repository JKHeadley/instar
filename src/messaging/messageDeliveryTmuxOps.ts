// RULE 3: EXEMPT — the only capture-pane here counts a pane's lines to pick inline vs file delivery (moved unchanged from
// server.ts); it infers no agent-framework state. The framework is read from the session's own INSTAR_FRAMEWORK, not a pane.
/**
 * The tmux operations `MessageDelivery` uses to type an agent-to-agent message
 * into a running session (`POST /messages/send`, sender notices).
 *
 * This body used to live inline in `src/commands/server.ts`. It typed the text
 * and pressed Enter once, for every framework. Codex's TUI discards an Enter
 * that arrives before it has committed the typed text, so messages from other
 * agents stayed unsent in the Codex composer. SessionManager's own injection
 * path already handles Codex (it waits 1.5 s instead of 0.5 s, presses Enter
 * twice, and records the stranded-draft marker StuckInputSentinel uses to rescue
 * an unsent draft), so a Codex session is now handed to it through the public
 * `sendInput` funnel. Every other session keeps the exact keystrokes this block
 * always sent.
 *
 * Kept as a factory with an injectable `exec` so its behaviour can be tested
 * without starting the server.
 */

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { studioTraceBegin, studioTraceEnd, traceStudioSync } from '../monitoring/StudioServingTrace.js';
import { chunkLiteralForTmux, buildLiteralSendArgs, noteTyped } from '../core/tmuxLiteralSend.js';
import { sanitizeTypedText } from '../core/terminalControlBytes.js';
import type { TmuxOperations } from './MessageDelivery.js';
import { CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { allFrameworkInjectionProcessNames } from '../core/frameworkInjectionProcesses.js';

const execFileAsync = promisify(execFile);
/** An answer that took longer than this may no longer be true when it is used: the direct question is asked instead. */
const FOREGROUND_ANSWER_MAX_AGE_MS = 1_000;

/** The slice of SessionManager these operations read and write through. */
export interface MessageDeliverySessionManager {
  listRunningSessions(): ReadonlyArray<{ tmuxSession: string; id: string; launchLane?: string }>;
  isSessionAlive(tmuxSession: string): boolean;
  isConfinedWriteRefused(tmuxSession: string): boolean;
  frameworkForSession(tmuxSession: string): string | undefined;
  sendInput(tmuxSession: string, input: string, onSubmitted?: () => void): boolean;
  /** Run a short pane write in turn with that pane's in-flight message submits (CMT-2537).
   *  Optional so narrow fakes keep working; without it the write runs directly. */
  runPaneWrite?(tmuxSession: string, label: string, write: () => boolean): boolean;
  /** True when the last accepted message was queued in the delivery ledger, not typed (CMT-2795). Read once. */
  consumeQueuedNotTyped?(tmuxSession: string): boolean;
  /** True when the last message was refused before anything was typed (CMT-2792). Read once. */
  consumeRefusedBeforeTyping?(tmuxSession: string): boolean;
  /** Asked right before typing: `held` = accepted, it goes in once the open menu is closed; `refused` = nothing typed. */
  holdForOpenMenu?(tmuxSession: string, text: string, opts: { onSubmitted?: () => void }): 'free' | 'held' | 'refused';
  /** True while a starting session's own first message is not in yet. */
  isFirstMessagePending?(tmuxSession: string): boolean;
}

export interface MessageDeliveryTmuxOpsDeps {
  sessionManager: MessageDeliverySessionManager;
  tmuxBin: string;
  /** Defaults to `execFileSync`; injected by tests. */
  exec?: (file: string, args: string[], opts: { encoding: 'utf-8'; timeout: number }) => string;
  /** The question before typing, asked without holding up the server. Defaults to `execFile`, or to an injected `exec`. */
  ask?: (file: string, args: string[], opts: { encoding: 'utf-8'; timeout: number }) => Promise<string>;
}

export function createMessageDeliveryTmuxOps(deps: MessageDeliveryTmuxOpsDeps): TmuxOperations {
  const { sessionManager, tmuxBin } = deps;
  const exec = deps.exec ?? ((file, args, opts) => execFileSync(file, args, opts));
  const ask = deps.ask ?? (deps.exec ? async (file, args, opts) => exec(file, args, opts)
    : async (file, args, opts) => (await execFileAsync(file, args, { ...opts, killSignal: 'SIGKILL' })).stdout);
  /** Sessions whose latest send through these ops was refused before anything was typed (CMT-2792). */
  const refusedBeforeTyping = new Set<string>();
  return {
    currentSessionGeneration: (name) => sessionManager.listRunningSessions().find((s) => s.tmuxSession === name)?.id ?? null,
    isSessionGeneration: (tmuxSession, sessionId) =>
      sessionManager.listRunningSessions().some((s) => s.tmuxSession === tmuxSession && s.id === sessionId),
    async getForegroundProcess(tmuxSession: string): Promise<string> {
      const args = ['list-panes', '-t', `=${tmuxSession}:`, '-F', '#{?pane_dead,unknown,#{pane_current_command}}'];
      const opts = { encoding: 'utf-8' as const, timeout: 5000 };
      try {
        const askedAt = performance.now();
        const answer = await ask(tmuxBin, args, opts);
        const fresh = performance.now() - askedAt <= FOREGROUND_ANSWER_MAX_AGE_MS
          ? answer : traceStudioSync('tmux-foreground', () => exec(tmuxBin, args, opts));
        return fresh.trim().split('\n')[0] || 'unknown';
      } catch { /* @silent-fallback-ok — tmux query, delivery layer handles unknown */ return 'unknown'; }
    },
    // A dead pane reads 'unknown' above, so an agent program's name proves the session alive.
    isAgentProgram: (foregroundProcess) => allFrameworkInjectionProcessNames().includes(foregroundProcess),
    isSessionAlive(tmuxSession: string): boolean {
      return traceStudioSync('tmux-session-alive', () => sessionManager.isSessionAlive(tmuxSession));
    },
    hasActiveHumanInput(_tmuxSession: string): boolean {
      // Agent sessions don't have human input — safe to inject
      return false;
    },
    isFirstMessagePending(tmuxSession: string): boolean {
      return sessionManager.isFirstMessagePending?.(tmuxSession) === true;
    },
    isOneShotRun(tmuxSession: string): boolean {
      return sessionManager.listRunningSessions().some((s) => s.tmuxSession === tmuxSession && s.launchLane === 'headless');
    },
    consumeQueuedNotTyped(tmuxSession: string): boolean {
      return sessionManager.consumeQueuedNotTyped?.(tmuxSession) === true;
    },
    consumeRefusedBeforeTyping(tmuxSession: string): boolean {
      return refusedBeforeTyping.delete(tmuxSession);
    },
    sendKeys(tmuxSession: string, text: string, onSubmitted?: () => void): boolean {
      // D3 (docs/specs/confined-spawn-subscription-reroute.md): no Instar writer types into a confined session.
      if (sessionManager.isConfinedWriteRefused(tmuxSession)) { refusedBeforeTyping.add(tmuxSession); return false; }
      // The refusal signal belongs to this send only (CMT-2792): drop any flag left by an
      // earlier send or by another caller of SessionManager before going on. (The confined
      // refusal above sets this send's flag itself, so the guard stays the first statement.)
      refusedBeforeTyping.delete(tmuxSession);
      sessionManager.consumeRefusedBeforeTyping?.(tmuxSession);
      // SEC-137: peer-authored text is typed key-by-key, so a CR, Ctrl-U or ESC inside it would act
      // as a keystroke (early submit, erased sender tag). Same cleaning as SessionManager.rawInject.
      const typed = sanitizeTypedText(text);
      // Codex drops an Enter that lands before it has committed the typed text. SessionManager's
      // framework-aware inject waits longer, presses Enter twice and records the stranded-draft
      // marker StuckInputSentinel rescues. It returns false (never throws) when the send fails.
      if (sessionManager.frameworkForSession(tmuxSession) === CODEX_CLI_FRAMEWORK) {
        const sent = onSubmitted ? sessionManager.sendInput(tmuxSession, typed, onSubmitted) : sessionManager.sendInput(tmuxSession, typed);
        if (!sent && sessionManager.consumeRefusedBeforeTyping?.(tmuxSession) === true) refusedBeforeTyping.add(tmuxSession);
        return sent;
      }
      const typeAndSubmit = (): boolean => {
        const span = studioTraceBegin('delivery-effect', () => ({
          characters: typed.length, multiline: typed.includes('\n') || typed.includes('\t'),
        }));
        try {
          const target = `=${tmuxSession}:`;
          noteTyped(tmuxSession);
          // Chunked — see src/core/tmuxLiteralSend.ts (`send-keys -l` payload
          // is one argv element and blows ARG_MAX on large text).
          for (const chunk of chunkLiteralForTmux(typed)) {
            traceStudioSync('tmux-literal', () => exec(tmuxBin, buildLiteralSendArgs(target, chunk), { encoding: 'utf-8', timeout: 5000 }));
          }
          traceStudioSync('tmux-enter', () => exec(tmuxBin, ['send-keys', '-t', target, 'Enter'], { encoding: 'utf-8', timeout: 5000 }));
          studioTraceEnd(span, 'ok');
          return true;
        } catch { /* @silent-fallback-ok — send-keys boolean return */
          studioTraceEnd(span, 'error');
          return false;
        }
      };
      const write = (): boolean => {
        if (sessionManager.isConfinedWriteRefused(tmuxSession)) { refusedBeforeTyping.add(tmuxSession); return false; }
        const menu = sessionManager.holdForOpenMenu?.(tmuxSession, typed, { onSubmitted }) ?? 'free';
        if (menu === 'refused') refusedBeforeTyping.add(tmuxSession);
        if (menu !== 'free') return menu === 'held';
        if (!typeAndSubmit()) return false;
        onSubmitted?.();
        return true;
      };
      // Same keystrokes as before, but never between another message's paste and its Enter:
      // the server thread is free during that wait now, so the write takes its turn (CMT-2537).
      return sessionManager.runPaneWrite
        ? sessionManager.runPaneWrite(tmuxSession, 'peer message', write)
        : write();
    },
  };
}
