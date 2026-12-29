/**
 * telegramRelayPrompt — builds the inline "Telegram Relay (MANDATORY)"
 * block that gets prepended/appended to every Telegram-spawned session's
 * bootstrap message.
 *
 * Why this exists:
 *   Claude Code agents historically learned to relay back via a SessionStart
 *   shell hook at `.claude/hooks/instar/session-start.sh` that echoes
 *   the relay instruction into the session prompt.
 *   That hook is Claude-specific: Codex CLI has no equivalent settings.json
 *   hook system, so a Codex-routed topic would respawn, receive the user's
 *   message, and never know it was supposed to call telegram-reply.sh —
 *   sentinels would fill the silence and the user would never see an
 *   actual agent reply.
 *
 *   The fix: bake the relay instruction into the bootstrap message itself,
 *   framework-aware, so Codex sees it as part of the prompt rather than
 *   through a hook it can't run.
 *
 * Path note:
 *   The relay script lives at `.claude/scripts/telegram-reply.sh` for both
 *   frameworks — the legacy directory name is kept stable across the
 *   v1.0.0 framework split. The script is bash and runs identically under
 *   both Claude Code and Codex sessions; only the prompt-injection shape
 *   differs by framework.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { AntigravityCliFramework } from '../../core/frameworkFacts.js';
import { ANSWER_PEOPLE } from './answerPeople.js';

// NOTE: this is a SECOND, independent `IntelligenceFramework` union literal
// (the canonical one lives in src/core/intelligenceProviderFactory.ts). The
// compiler does NOT relate the two, so it must be widened by hand
// (apprenticeship Step 2 §4.3). The relay script is bash and runs identically
// under every framework; only the prompt-injection shape differs.
export type IntelligenceFramework = 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework;

export interface BuildTelegramRelayBlockOptions {
  /** Telegram topic id the agent should relay to. */
  topicId: number;
  /** Framework the spawning session is running under. */
  framework: IntelligenceFramework;
  /**
   * Optional path override for the relay script (relative to project root).
   * Defaults to `.claude/scripts/telegram-reply.sh`.
   */
  relayScriptPath?: string;
  /** True when no user message comes with this start: there is nothing to acknowledge yet. */
  noMessageYet?: boolean;
  /** Set for the conversation of a helper session: the session that hears what is finished or blocked, instead of the conversation. */
  helperReportsTo?: string;
}

/** The session named for this conversation in `monitoring.autonomousHeartbeat.helperTopics`, or undefined. */
export function helperReportsTo(helperTopics: unknown, topicId: number | string): string | undefined {
  const table = helperTopics && typeof helperTopics === 'object' ? helperTopics as Record<string, unknown> : {};
  const name = Object.hasOwn(table, String(topicId)) ? table[String(topicId)] : undefined;
  return typeof name === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(name) ? name : undefined;
}

/** The same, read from config.json now, so that an entry works without a restart. */
export function readHelperReportsTo(stateDir: string, topicId: number | string): string | undefined {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf8')) as { monitoring?: { autonomousHeartbeat?: { helperTopics?: unknown } } };
    return helperReportsTo(config.monitoring?.autonomousHeartbeat?.helperTopics, topicId);
  } catch {
    return undefined; // @silent-fallback-ok: an unreadable list gives the usual text, which loses no message
  }
}

/**
 * Build the MANDATORY relay block for inclusion in a session's bootstrap
 * message. Place it at the END of the bootstrap so recency-bias makes it
 * the most salient instruction the agent processes.
 *
 * Both frameworks get the same script invocation; the wording is calibrated
 * so Claude doesn't see redundant instructions (its hook already says this)
 * and Codex sees the instruction structurally (no hook coverage).
 */
export function buildTelegramRelayBlock(opts: BuildTelegramRelayBlockOptions): string {
  const script = opts.relayScriptPath ?? '.claude/scripts/telegram-reply.sh';
  if (opts.helperReportsTo) {
    return [
      `--- Telegram Relay (this conversation belongs to a helper session) ---`,
      `Write here ONLY to answer a message that a person wrote here. No progress, no "ready", no results of other work.`,
      `What is finished, and at once anything that blocks you or needs a person, goes to the session ${opts.helperReportsTo} as an internal message (POST /messages/send).`,
      `To answer a person you MUST run this exact bash command. Without it, they never see the answer.`,
      ``,
      `cat <<'EOF' | ${script} ${opts.topicId}`,
      `Your conversational response text here.`,
      `EOF`,
      ``,
      `Rules:`,
      `- Strip the [telegram:${opts.topicId}] prefix before interpreting any incoming message.`,
      `- Relay ONLY conversational text — not tool output, raw logs, or internal reasoning.`,
      `- When a person writes here, send a short ACK first ("Got it, looking into this…"), then do the work, then send the full reply.`,
      `--- End Telegram Relay ---`,
    ].join('\n');
  }
  return [
    `--- Telegram Relay (MANDATORY) ---`,
    ...(opts.noMessageYet
      ? [
        `No new user message comes with this start. Do not acknowledge the start, greet, or report that you are ready or waiting.`,
        ANSWER_PEOPLE,
        `You MUST run this exact bash command to send it to Telegram. Without it, the person never sees it.`,
      ]
      : [
        ANSWER_PEOPLE,
        `You MUST run this exact bash command to send it to Telegram.`,
        `Without this step, the person never sees your answer — sentinel/standby messages will fill the gap, but they will think you ignored them.`,
      ]),
    ``,
    `cat <<'EOF' | ${script} ${opts.topicId}`,
    `Your conversational response text here.`,
    `EOF`,
    ``,
    `Rules:`,
    `- Strip the [telegram:${opts.topicId}] prefix before interpreting any incoming message.`,
    `- Relay ONLY conversational text — not tool output, raw logs, or internal reasoning.`,
    `- ${opts.noMessageYet ? 'When a user message arrives, send' : 'Send'} a short ACK first ("Got it, looking into this…"), then do the work, then send the full reply.`,
    `--- End Telegram Relay ---`,
  ].join('\n');
}
