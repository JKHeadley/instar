/**
 * Commitment Sentinel — LLM-powered scanner that detects unregistered commitments.
 *
 * Periodically scans Telegram topic messages to find commitments the agent
 * made but didn't register via the CommitmentTracker API. Closes the gap
 * between "the agent said it would" and "the system knows about it."
 *
 * Uses IntelligenceProvider (Haiku by default) for lightweight scanning.
 * Tracks a high-water mark per topic so it only reads new messages each cycle.
 *
 * This is the "trust but verify" layer — instead of brittle string matching,
 * an LLM reads the conversation and understands intent.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { IntelligenceProvider } from '../core/types.js';
import type { Commitment, CommitmentTracker, CommitmentType } from './CommitmentTracker.js';
import { PROMISED_UPDATE_KEY_PREFIX, promisedUpdateDay } from './PromisedUpdateCapture.js';
import { DegradationReporter } from './DegradationReporter.js';
import { readJsonlTailLines } from '../utils/jsonl-tail.js';
import { buildBoundedContext, buildStructuredSha256Identity } from '../core/JudgmentProvenanceLog.js';
import { DP_COMMITMENT_DETECT } from '../data/provenanceCoverage.js';
import type { JevFirstDecision, JevPoint } from '../core/JevFirstDecision.js';

export const COMMITMENT_SENTINEL_PROMPT_ID = 'commitment-detect-v3';
/** Messages of the agent in one call of the light model; more of them take further calls. */
const MESSAGES_PER_CALL = 25;
/** Open promises of the conversation shown to the light model, so that a repeat in other words is not recorded again. */
const OPEN_PROMISES_SHOWN = 20;
/**
 * The agent's messages in one conversation are gathered into one question: it is asked when none has come for this
 * long, or when the oldest one has waited MAX_WAIT_MS. Nobody waits for the record, and a promise with a time is
 * recorded at once elsewhere (PromisedUpdateCapture).
 */
const QUIET_MS = 2 * 60 * 60_000;
const MAX_WAIT_MS = 12 * 60 * 60_000;
/** After a failed call the conversation is asked again in the next cycle, then each time this much later, QUIET_MS at most. */
const RETRY_STEP_MS = 30 * 60_000;

/** Identity-only envelope for the exact exchange set shown to the detector. */
export function buildCommitmentDecisionContext(input: {
  promptText: string;
  conversationText: string;
  pairCount: number;
}): Record<string, unknown> {
  return buildBoundedContext({
    promptIdentitySha256: buildStructuredSha256Identity(input.promptText),
    promptChars: input.promptText.length,
    promptBytes: Buffer.byteLength(input.promptText, 'utf8'),
    conversationIdentitySha256: buildStructuredSha256Identity(input.conversationText),
    conversationChars: input.conversationText.length,
    pairCount: input.pairCount,
  });
}

// ── Types ─────────────────────────────────────────────────────────

export interface CommitmentSentinelConfig {
  /** State directory (.instar/) */
  stateDir: string;
  /** LLM provider for scanning */
  intelligence: IntelligenceProvider;
  /** CommitmentTracker to register detected commitments */
  commitmentTracker: CommitmentTracker;
  /** Scan interval in ms. Default: 300_000 (5 minutes) */
  scanIntervalMs?: number;
  /** A tenth of the messages looked at in one cycle, over all topics. Default: 50 */
  maxMessagesPerScan?: number;
  /** Optional Jev first pass; omitted means the incumbent path is byte-compatible. */
  jevFirst?: JevFirstDecision;
  getJevPoint?: () => JevPoint;
}

interface ScanState {
  /**
   * Highest message number per topic. Kept only so that an older version finds its marks again. It does not decide
   * what is read: a message from the app has a number far above every Telegram number, so after the first one every
   * later Telegram message of that conversation counted as read.
   */
  topicHighWaterMark: Record<number, number>;
  /** When the last scan ran */
  lastScanAt: string | null;
  /** Time of the agent's last message that was read, per topic. */
  readTo?: Record<number, string>;
  /**
   * The same for topics without such a time. Set once, from `lastScanAt`, when the state comes from an older version:
   * the messages it left behind must not all be read at the first start.
   */
  readsFrom?: string | null;
}

/** One message of the agent, with the person's message it follows. */
interface ConversationPair {
  /** Number of the agent's message. */
  messageId: number;
  /** The person's last message before it; null = not in the part of the log that is read. */
  user: string | null;
  agent: string;
  timestamp: string;
  /** The first message of the agent after the person's one, and that one asked for something. */
  answersRequest: boolean;
}

interface TelegramMessage {
  messageId: number;
  topicId: number;
  text: string;
  fromUser: boolean;
  timestamp: string;
  sessionName?: string | null;
  provenance?: 'user' | 'agent' | 'automation';
}

interface DetectedCommitment {
  exchange?: number;
  openDays?: unknown;
  type: CommitmentType;
  userRequest: string;
  agentResponse: string;
  configPath?: string;
  configExpectedValue?: unknown;
  behavioralRule?: string;
}

// ── Over-detection guard ──────────────────────────────────────────
// The #1 source of false-positive commitments is a bare approval/continuation
// user message ("please proceed", "yes please") paired with an agent reply —
// the LLM then registers a "commitment" for a message that asked for nothing
// durable. A deterministic pre-filter finds those messages and the LLM is told that
// they ask for nothing. The exchange itself is still read: after a bare "yes" the
// agent can make a promise of its own, and that one counts.

const BARE_CONTINUATION_PHRASES = new Set<string>([
  'yes', 'yes please', 'yep', 'yeah', 'ya', 'sure', 'ok', 'okay', 'k', 'kk',
  'proceed', 'please proceed', 'go ahead', 'go for it', 'do it', 'please do', 'please',
  'continue', 'keep going', 'carry on', 'next', 'go', 'yes go', 'yes go ahead',
  'sounds good', 'sounds great', 'looks good', 'lgtm', 'great', 'perfect', 'awesome',
  'nice', 'cool', 'excellent', 'wonderful', 'amazing', 'thanks', 'thank you', 'ty', 'thx',
  'got it', 'makes sense', 'agreed', 'approved', 'yes approved', 'ship it', 'merge it',
  'no', 'nope', 'not now', 'stop', 'wait', 'hold on', 'done', 'cool thanks',
]);

/**
 * True when a user message is a bare approval / acknowledgement / continuation
 * that requests nothing durable — so it must NOT seed a commitment. Pure +
 * exported for unit tests of both sides of the boundary.
 */
export function isBareContinuation(text: string): boolean {
  if (!text) return true;
  const norm = text
    .toLowerCase()
    .replace(/[^\x00-\x7F]/g, ' ') // strip emoji / non-ASCII
    .replace(/[^a-z0-9\s]/g, ' ')  // strip punctuation
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return true; // emoji-only / punctuation-only
  // EXACT-match only — deliberately precise. A heuristic that filtered by an
  // opener word ("do…", "go…") wrongly dropped real requests ("do something",
  // "go deploy"); the safe direction for a detection pre-filter is to drop ONLY
  // known-bare phrases and let anything ambiguous reach the LLM (favor false-
  // negatives on the filter). Multi-word bare variants are enumerated above.
  if (BARE_CONTINUATION_PHRASES.has(norm)) return true;
  return false;
}

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Is `found` the promise `open` already records? Its own words decide. A short "Will do" says nothing by itself:
 * there the request has to be the same too. A repeat in other words is the light model's to see.
 */
export function isSamePromise(
  open: Pick<DetectedCommitment, 'type' | 'userRequest' | 'agentResponse' | 'configPath' | 'configExpectedValue'>,
  found: Pick<DetectedCommitment, 'type' | 'userRequest' | 'agentResponse' | 'configPath' | 'configExpectedValue'>,
): boolean {
  if (found.type === 'config-change' && open.type === 'config-change' && open.configPath === found.configPath) {
    return JSON.stringify(open.configExpectedValue) === JSON.stringify(found.configExpectedValue);
  }
  const own = words(found.agentResponse);
  return words(open.agentResponse) === own && (own.length >= 25 || words(open.userRequest) === words(found.userRequest));
}

/** Is `found` the dated promise PromisedUpdateCapture took from the same messages, whole or in part? */
function isInDatedPromise(dated: Pick<Commitment, 'agentResponse'>, found: DetectedCommitment): boolean {
  const own = words(found.agentResponse);
  const theirs = words(dated.agentResponse);
  return own === theirs || (own.length >= 25 && theirs.includes(own));
}

/** Does the exchange with this number answer a request? Without a usable number, only if all of them do. */
function answersRequest(pairs: ConversationPair[], exchange: unknown): boolean {
  const pair = pairs[Number(exchange) - 1];
  return pair ? pair.answersRequest : pairs.every(p => p.answersRequest);
}

// ── Implementation ────────────────────────────────────────────────

export class CommitmentSentinel {
  private config: CommitmentSentinelConfig;
  private scanState: ScanState;
  private scanStatePath: string;
  private messagesPath: string;
  private interval: ReturnType<typeof setInterval> | null = null;
  private isScanning = false;
  /** Conversations whose last call failed, with the time before which they are not asked again. */
  private failedCalls = new Map<number, { times: number; notBefore: number }>();

  constructor(config: CommitmentSentinelConfig) {
    this.config = config;
    this.scanStatePath = path.join(config.stateDir, 'state', 'commitment-sentinel.json');
    this.messagesPath = path.join(config.stateDir, 'telegram-messages.jsonl');
    this.scanState = this.loadScanState();
  }

  // ── Lifecycle ──────────────────────────────────────────────────

  start(): void {
    if (this.interval) return;

    const intervalMs = this.config.scanIntervalMs ?? 300_000;

    // First scan after a delay (let messages accumulate)
    setTimeout(() => this.scan(), 60_000);

    this.interval = setInterval(() => this.scan(), intervalMs);
    this.interval.unref();

    console.log(`[CommitmentSentinel] Started (every ${Math.round(intervalMs / 60_000)}m)`);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  // ── Scanning ───────────────────────────────────────────────────

  /**
   * Scan recent messages for unregistered commitments.
   */
  async scan(): Promise<number> {
    if (this.isScanning) return 0;
    this.isScanning = true;

    try {
      const { messages, earlier } = this.readNewMessages();
      if (messages.length === 0) {
        this.isScanning = false;
        return 0;
      }

      // Group messages by topic for context
      const byTopic = new Map<number, TelegramMessage[]>();
      for (const msg of messages) {
        const existing = byTopic.get(msg.topicId) ?? [];
        existing.push(msg);
        byTopic.set(msg.topicId, existing);
      }

      let detected = 0;

      for (const [topicId, topicMessages] of byTopic) {
        const times = topicMessages.filter(m => !m.fromUser).map(m => Date.parse(m.timestamp));
        if (times.length === 0) continue; // the person's message is read together with the agent's next one
        const newest = Math.max(...times);
        if (Date.now() - newest < QUIET_MS && Date.now() - Math.min(...times) < MAX_WAIT_MS) continue;
        const failed = this.failedCalls.get(topicId);
        if (failed && Date.now() < failed.notBefore) continue;

        // Look for conversation pairs: user request → agent response
        const pairs = this.extractConversationPairs(topicMessages, earlier.get(topicId));

        // Ask LLM to identify commitments in these pairs
        let answered = true;
        for (let from = 0; from < pairs.length; from += MESSAGES_PER_CALL) {
          const part = pairs.slice(from, from + MESSAGES_PER_CALL);
          // A promise with a time is recorded when its message goes out, and closed by the next message: it is no longer open here.
          const keys = new Set(part.map(p => `${PROMISED_UPDATE_KEY_PREFIX}${topicId}:${p.messageId}`));
          const dated = this.config.commitmentTracker.getAll().filter(e => keys.has(e.externalKey ?? ''));
          const commitments = await this.detectCommitments(part, topicId, dated);
          answered = commitments !== null;
          if (commitments === null) break;
          for (const c of commitments) {
            // Check if this commitment is already registered
            const existing = this.config.commitmentTracker.getActive();
            if (existing.some(e => e.topicId === topicId && isSamePromise(e, c))) continue;
            if (dated.some(e => isInDatedPromise(e, c))) continue;
            const due = c.type === 'one-time-action' && typeof c.exchange === 'number'
              ? promisedUpdateDay(part[c.exchange - 1], c.agentResponse, c.openDays)
              : undefined;
            this.config.commitmentTracker.record({
              // Field by field: a time the model adds by itself would write to the person.
              type: c.type,
              userRequest: c.userRequest,
              agentResponse: c.agentResponse,
              configPath: c.configPath,
              configExpectedValue: c.configExpectedValue,
              behavioralRule: c.behavioralRule,
              topicId,
              source: 'sentinel',
              // The record is for the session of this conversation. Without this the tracker turns
              // its reminder messages on by itself as soon as the promise names a time.
              beaconEnabled: false,
              ...(due ? {
                nextUpdateDueAt: due,
                followThroughOptOutReason: 'The promised day is for the session only.',
              } : {}),
            });
            detected++;
            console.log(`[CommitmentSentinel] Detected commitment in topic ${topicId}: "${c.userRequest}"`);
          }
        }

        if (!answered) {
          // Nobody read these messages: the mark stays, and they are read again. What was recorded is not doubled (isSamePromise).
          const times = (failed?.times ?? 0) + 1;
          this.failedCalls.set(topicId, { times, notBefore: Date.now() + Math.min((times - 1) * RETRY_STEP_MS, QUIET_MS) });
          continue;
        }

        // Update the marks for this topic
        this.failedCalls.delete(topicId);
        this.scanState.readTo = { ...this.scanState.readTo, [topicId]: new Date(newest).toISOString() };
        const maxMsgId = Math.max(...topicMessages.map(m => m.messageId));
        this.scanState.topicHighWaterMark[topicId] = maxMsgId;
      }

      this.scanState.lastScanAt = new Date().toISOString();
      this.saveScanState();
      this.isScanning = false;

      if (detected > 0) {
        console.log(`[CommitmentSentinel] Scan complete: ${detected} new commitment(s) detected`);
      }

      return detected;
    } catch (err) {
      this.isScanning = false;
      DegradationReporter.getInstance().report({
        feature: 'CommitmentSentinel.scan',
        primary: 'Scan messages for unregistered commitments',
        fallback: 'Scan skipped, returning 0 detected',
        reason: `Scan error: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Unregistered commitments may go undetected until next successful scan',
      });
      console.error(`[CommitmentSentinel] Scan error:`, err);
      return 0;
    }
  }

  // ── Message Reading ────────────────────────────────────────────

  /**
   * Read messages newer than the high-water mark from the JSONL log.
   */
  private readNewMessages(): { messages: TelegramMessage[]; earlier: Map<number, string> } {
    /** The person's newest message before the ones that are read now, per topic. */
    const earlier = new Map<number, string>();
    if (!fs.existsSync(this.messagesPath)) return { messages: [], earlier };

    try {
      // Bounded TAIL read — never the whole file. This scanner only ever
      // inspects the last `maxPerScan*10` lines, so loading the full multi-MB
      // telegram-messages.jsonl on a 5-minute timer was a pure event-loop
      // freeze (2026-06-22 batch). The 512KB window holds ~2,600 recent lines,
      // far more than maxPerScan*10, while staying O(window) regardless of size.
      const lines = readJsonlTailLines(this.messagesPath).lines;
      const messages: TelegramMessage[] = [];
      const maxPerScan = this.config.maxMessagesPerScan ?? 50;

      // Read from the end to get the most recent messages
      const written = new Set<number>(); // topics where a message of the agent that is read already came up
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const msg = JSON.parse(lines[i]) as TelegramMessage;
          if (!msg.messageId || !msg.topicId || !msg.text) continue;

          // Skip if we've already scanned past this message. The agent's messages carry our own clock; a person's
          // message is behind us when one of the agent's that is read already stands after it.
          if (!msg.fromUser && !(Date.parse(msg.timestamp) > this.readTo(msg.topicId))) {
            if (msg.provenance !== 'automation') written.add(msg.topicId);
            continue;
          }
          if (messages.length < maxPerScan * 10 && !(msg.fromUser && written.has(msg.topicId))) messages.push(msg);
          else if (msg.fromUser && !earlier.has(msg.topicId)) earlier.set(msg.topicId, msg.text);
        } catch {
          // @silent-fallback-ok — skip individual malformed JSONL lines, other lines still parsed
        }
      }

      return { messages: messages.reverse(), earlier }; // Chronological order
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'CommitmentSentinel.readNewMessages',
        primary: 'Read new Telegram messages from JSONL log',
        fallback: 'Returning empty array, no messages processed',
        reason: `Read failed: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Commitment detection skipped for this cycle',
      });
      return { messages: [], earlier };
    }
  }

  private readTo(topicId: number): number {
    const at = Date.parse(this.scanState.readTo?.[topicId] ?? this.scanState.readsFrom ?? '');
    return Number.isNaN(at) ? -Infinity : at;
  }

  /**
   * Every message of the agent that is no automation, with the person's message it follows.
   * Legacy outbound rows have no provenance and are read as the agent's.
   */
  private extractConversationPairs(messages: TelegramMessage[], earlier: string | undefined): ConversationPair[] {
    const pairs: ConversationPair[] = [];
    let user = earlier ?? null;
    let unanswered = false;

    for (const message of messages) {
      if (message.fromUser) {
        user = message.text;
        unanswered = !isBareContinuation(message.text);
        continue;
      }
      // Automation may legitimately appear between a user request and the
      // conversational reply (health notice, proxy update, watcher status).
      if (message.provenance === 'automation') continue;
      pairs.push({ messageId: message.messageId, user, agent: message.text, timestamp: message.timestamp, answersRequest: unanswered });
      unanswered = false;
    }

    return pairs;
  }

  // ── LLM Detection ─────────────────────────────────────────────

  /**
   * Ask the LLM to detect commitments in conversation pairs. `null` when no answer came; an answer that
   * cannot be read is an empty list, because asking again would bring the same one for ever.
   */
  private async detectCommitments(
    pairs: ConversationPair[],
    topicId: number,
    dated: Commitment[],
  ): Promise<DetectedCommitment[] | null> {
    if (pairs.length === 0) return [];

    const userLine = (i: number) => {
      const { user } = pairs[i];
      if (user === null) return 'User: (no message known; the agent writes on its own)';
      if (i > 0 && !pairs[i].answersRequest && pairs[i - 1].user === user) return 'User: (nothing new; the agent writes again)';
      return isBareContinuation(user) ? `User (only an approval, it asks for nothing): ${user}` : `User: ${user}`;
    };
    const conversationText = pairs.map((p, i) =>
      `--- Exchange ${i + 1} ---\n${userLine(i)}\nAgent: ${p.agent}`
    ).join('\n\n');
    const active = this.config.commitmentTracker.getActive().filter(e => e.topicId === topicId && !dated.some(d => d.id === e.id));
    const open = [...active.slice(-OPEN_PROMISES_SHOWN), ...dated];
    const openText = open.length === 0 ? '' : `
These commitments of this conversation are recorded already (of the open ones the newest ${OPEN_PROMISES_SHOWN} at most). Do not return one of them again, also not when it is said in other words:
${open.map(e => `- ${e.agentResponse} (about: ${e.userRequest})`).join('\n')}
`;

    const prompt = `You are analyzing agent-user conversations to detect commitments the agent made.

A "commitment" is when the agent says it WILL do something, or will keep to something, in one of these two cases:
1. The user asks the agent to change a setting, behavior, or perform a durable action, and the agent acknowledges and agrees to do it
2. Nobody asks, and the agent promises by itself to tell, send, or do something for the user later (e.g., "I'll send you the list tomorrow", "I'll water the plants again when the trip is over"). A promise in a later message counts like one in the first answer.

In case 2 these are NOT commitments:
- a step of the agent's own running work ("I'm running the test now", "next I'll read the log")
- "if X, then Y" about the agent's own work ("if the test passes, I'll merge it")

Types of commitments:
- "config-change": ONLY when the user asks for it: User asks to change a GLOBAL agent setting (e.g., "turn off auto-updates", "set max sessions to 5"). configPath must be a real agent-wide config key. A request scoped to one topic or conversation ("swap this topic to Opus", "use gpt-6-sol here") is NOT config-change — record it as "one-time-action" with no configPath.
- "behavioral": User asks agent to change ongoing behavior (e.g., "always check with me before deploying", "stop sending daily reports")
- "one-time-action": User asks agent to do something once (e.g., "deploy the latest version", "clean up old logs"), or the agent promises by itself to do something once

Analyze these conversation exchanges and identify any commitments:

${conversationText}
${openText}
Respond in JSON format. If no commitments found, return an empty array.
Example response:
[{"type":"config-change","exchange":1,"keptIn":null,"userRequest":"turn off auto-updates","agentResponse":"Turning off auto-updates now","configPath":"updates.autoApply","configExpectedValue":false}]

For behavioral commitments, include a "behavioralRule" field with a clear imperative rule.
For one-time-action, omit configPath.
For each one-time-action include "openDays", an array of exact day expressions copied from its "agentResponse" in that exchange. Include only days the agent promises for this action that are still owed, even if overdue. Omit completed or superseded steps, other people's dates and background dates. Keep all open days for the same promise together. Copy the full date including any year, without surrounding prepositions (examples ["April 8, 2032", "10 April"], ["tomorrow"], ["next Friday"], ["in 3 days"]). For no day, vague timing, an event alone, or uncertainty return []. Never supply a calculated date.
"exchange" is the number of the exchange the promise stands in. "keptIn" is the number of the LATER exchange in which the agent already does what it promised (the promised thing is given, sent or reported as done there); null if none does. Saying it again, or that it is still coming, does not keep it. "agentResponse" is the sentence with the promise, copied from the agent's message, and nothing else of it. Each promise gets its own entry: when one sentence holds two promises, return two entries, each with only its own part of the sentence and its own "keptIn". "userRequest" is what the promise is about, in a few words; if nobody asked, say so in your own words. The same promise in several exchanges is ONE entry, two different promises are two entries.

IMPORTANT: Only return genuine commitments of case 1 or case 2. Do NOT flag: questions, status updates, informational responses, things the agent says it has already done, or bare approvals / continuations ("yes", "please proceed", "go ahead", "sounds good") — those request nothing durable and are never commitments by themselves. Return ONLY the JSON array, nothing else.`;

    let response: string | undefined;
    try {
      const callIncumbent = async () => {
        let model = 'unknown-incumbent';
        let tokensIn: number | undefined;
        let tokensOut: number | undefined;
        const started = Date.now();
        response = await this.config.intelligence.evaluate(prompt, {
        model: 'fast',
        maxTokens: 1500, // up to MESSAGES_PER_CALL messages: a cut answer would lose all promises in it
        temperature: 0,
        onModel: (info) => { model = info.model; },
        onUsage: (usage) => { tokensIn = usage.inputTokens; tokensOut = usage.outputTokens; },
        attribution: { component: 'CommitmentSentinel' }, // attribution for /metrics/features
        provenance: {
          decisionPoint: DP_COMMITMENT_DETECT,
          context: buildCommitmentDecisionContext({
            promptText: prompt,
            conversationText,
            pairCount: pairs.length,
          }),
          optionsPresented: ['no-commitment', 'config-change', 'behavioral', 'one-time-action'],
          promptId: COMMITMENT_SENTINEL_PROMPT_ID,
        },
        // Observable Intelligence: the sentinel ACTS (fired) when it detects at
        // least one genuine commitment; an empty array is a no-op. Mirrors the
        // parse below so /metrics/features reports a real fireRate.
        classifyVerdict: (result) => {
          try {
            const t = result.trim();
            const j = t.startsWith('```') ? t.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '') : t;
            const arr = JSON.parse(j);
            const acted = Array.isArray(arr) && arr.some((c: any) =>
              c?.type && c.userRequest && c.agentResponse &&
              ['config-change', 'behavioral', 'one-time-action'].includes(c.type));
            return { acted };
          } catch {
            return { acted: false };
          }
        },
        });
        let any = false;
        try {
          const trimmed = response.trim();
          const jsonStr = trimmed.startsWith('```') ? trimmed.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '') : trimmed;
          const parsed = JSON.parse(jsonStr);
          any = Array.isArray(parsed) && parsed.some((c: any) =>
            c?.type && c.userRequest && c.agentResponse &&
            ['config-change', 'behavioral', 'one-time-action'].includes(c.type));
        } catch { /* the existing parse below turns this into an empty result */ }
        return { answer: any, model, ms: Date.now() - started, tokensIn, tokensOut };
      };
      if (this.config.jevFirst && this.config.getJevPoint) {
        const point = this.config.getJevPoint();
        if (point.stage === 'off') await callIncumbent();
        else {
          const decision = await this.config.jevFirst.decide({
            point, state: conversationText, fallback: callIncumbent,
          });
          if (decision.source === 'jev' && decision.answer === false) return [];
        }
      } else {
        await callIncumbent();
      }
      if (response === undefined) return [];

      // Parse JSON from response
      const trimmed = response.trim();
      // Handle case where LLM wraps in markdown code block
      const jsonStr = trimmed.startsWith('```')
        ? trimmed.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
        : trimmed;

      const parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed)) return [];

      return parsed.filter((c: any) =>
        c.type && c.userRequest && c.agentResponse &&
        ['config-change', 'behavioral', 'one-time-action'].includes(c.type)
      ).filter((c: any) => // done already in the same stretch: nothing is open
        !(c.type === 'one-time-action' && Number(c.keptIn) > Number(c.exchange) && Number(c.keptIn) <= pairs.length)
      ).map(({ keptIn: _keptIn, ...c }: DetectedCommitment & { keptIn?: unknown }) =>
        // A setting is checked at once, and the person is told when it is not (or no longer) set. That is right
        // only for the answer to their request, never for a promise found further on.
        c.type === 'config-change' && (!c.configPath || c.configExpectedValue === undefined || !answersRequest(pairs, c.exchange))
          ? { ...c, type: 'one-time-action' as const, configPath: undefined, configExpectedValue: undefined }
          : c
      ) as DetectedCommitment[];
    } catch (err) {
      // @silent-fallback-ok — LLM detection is best-effort; infrastructure enforcement still works
      console.error(`[CommitmentSentinel] LLM detection failed:`, err instanceof Error ? err.message : String(err));
      return response === undefined ? null : [];
    }
  }

  // ── Persistence ────────────────────────────────────────────────

  private loadScanState(): ScanState {
    try {
      if (fs.existsSync(this.scanStatePath)) {
        const state = JSON.parse(fs.readFileSync(this.scanStatePath, 'utf-8')) as ScanState;
        return state.readsFrom === undefined ? { ...state, readsFrom: state.lastScanAt } : state;
      }
    } catch { /* start fresh */ }
    return { topicHighWaterMark: {}, lastScanAt: null, readsFrom: null };
  }

  private saveScanState(): void {
    try {
      const dir = path.dirname(this.scanStatePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.scanStatePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.scanState, null, 2));
      fs.renameSync(tmpPath, this.scanStatePath);
    } catch {
      // @silent-fallback-ok — scan state loss just means re-scanning some messages
    }
  }
}
