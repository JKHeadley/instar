/**
 * TopicSummarizer — LLM-powered rolling summary generation for topic conversations.
 *
 * Generates and maintains rolling summaries for each Telegram topic thread.
 * Summaries compress the full conversation history into a concise context
 * that new sessions can load instantly — no need to replay hundreds of messages.
 *
 * Summary strategy:
 *   - First summary: Generated from all messages when topic exceeds threshold
 *   - Incremental updates: Previous summary + new messages → updated summary
 *   - Triggered: On session end (if threshold exceeded) or on-demand via API
 *
 * Uses IntelligenceProvider (Claude CLI by default) for LLM calls.
 * Haiku tier for cost efficiency — summaries don't need deep reasoning.
 */

import { authorshipOfRows, type TextAuthorship } from '../core/textAuthorship.js';
import { topicRef } from '../messaging/shared/topicRef.js';
import type { IntelligenceProvider } from '../core/types.js';
import type { TopicMemory, TopicMessage } from './TopicMemory.js';
import { buildBoundedContext, buildStructuredSha256Identity } from '../core/JudgmentProvenanceLog.js';
import { DP_TOPIC_SUMMARIZE } from '../data/provenanceCoverage.js';
import { mergeDefaults } from '../core/mergeDefaults.js';
import { boundedHead, BOUNDED_INPUT_MIN_CHARS } from '../core/boundedInput.js';
import { TopicSummaryTable } from './TopicSummaryTable.js';

/**
 * Per-message bound in the summarization prompt. The summary becomes the topic's
 * standing context, and the prompt asks it to preserve specific details, so a
 * silent cut could drop a detail from the summary for good. Derived: up to 200
 * messages go into one prompt (maxMessagesPerPrompt), so the 1000 characters of
 * content per message stay; disclosure room is added so a cut message says so
 * and the summary can note it, rather than read the fragment as the whole.
 */
const SUMMARIZER_MESSAGE_CHARS = 1000 + BOUNDED_INPUT_MIN_CHARS;

export const TOPIC_SUMMARIZER_PROMPT_ID = 'topic-summarize-v1';

export interface TopicSummarizerConfig {
  /** Minimum new messages before triggering a summary update */
  messageThreshold: number;
  /** Maximum messages to include in a single summarization prompt */
  maxMessagesPerPrompt: number;
  /** Maximum tokens for the summary response */
  maxSummaryTokens: number;
}

export interface SummarizeResult {
  topicId: number;
  summary: string;
  /** One-line description of the topic's current focus */
  purpose: string | null;
  messagesProcessed: number;
  isUpdate: boolean;
  durationMs: number;
}

const DEFAULT_CONFIG: TopicSummarizerConfig = {
  messageThreshold: 20,
  maxMessagesPerPrompt: 200,
  maxSummaryTokens: 1024,
};

/** Identity-only envelope for the exact bounded conversation prompt shown to the summarizer. */
export function buildTopicSummaryDecisionContext(input: {
  promptText: string;
  messages: TopicMessage[];
  existingSummary: string | null;
  topicName: string | null;
}): Record<string, unknown> {
  return buildBoundedContext({
    promptIdentitySha256: buildStructuredSha256Identity(input.promptText),
    promptChars: input.promptText.length,
    promptBytes: Buffer.byteLength(input.promptText, 'utf8'),
    messageCount: input.messages.length,
    userMessageCount: input.messages.filter((message) => message.fromUser).length,
    agentMessageCount: input.messages.filter((message) => !message.fromUser).length,
    existingSummaryAvailable: input.existingSummary !== null,
    existingSummaryIdentitySha256: input.existingSummary === null
      ? null
      : buildStructuredSha256Identity(input.existingSummary),
    existingSummaryChars: input.existingSummary?.length ?? 0,
    topicNameIdentitySha256: input.topicName === null
      ? null
      : buildStructuredSha256Identity(input.topicName),
    topicNameChars: input.topicName?.length ?? 0,
  });
}

/**
 * Build the prompt for generating a topic summary.
 */
function buildSummaryPrompt(
  messages: TopicMessage[],
  existingSummary: string | null,
  topicName: string | null,
): string {
  const lines: string[] = [];

  lines.push('You are summarizing a conversation between a user and their AI agent.');
  lines.push('Your summary will be loaded as context for future sessions so the agent can continue the conversation seamlessly.');
  lines.push('');

  if (topicName) {
    lines.push(`Topic: ${topicName}`);
    lines.push('');
  }

  lines.push('RULES:');
  lines.push('- Capture what was discussed, decisions made, current state, and any pending items');
  lines.push('- Preserve specific details: names, file paths, version numbers, URLs, technical decisions');
  lines.push('- Note the emotional tone and relationship dynamics if relevant');
  lines.push('- Keep it under 500 words — concise but complete');
  lines.push('- Write in present tense for current state, past tense for completed work');
  lines.push('- DO NOT include meta-commentary about the summarization itself');
  lines.push('');
  lines.push('FORMAT: Your response MUST start with a PURPOSE line, then a blank line, then the summary.');
  lines.push('The PURPOSE is a single sentence describing what this topic is currently about — its recent focus.');
  lines.push('It should reflect what the conversation has evolved into, not just the original topic name.');
  lines.push('Example: PURPOSE: Debugging OAuth token refresh failures in the quota collector');
  lines.push('');

  if (existingSummary) {
    lines.push('EXISTING SUMMARY (update this with the new messages below):');
    lines.push('---');
    lines.push(existingSummary);
    lines.push('---');
    lines.push('');
    lines.push('NEW MESSAGES SINCE LAST SUMMARY:');
  } else {
    lines.push('CONVERSATION TO SUMMARIZE:');
  }

  lines.push('');

  for (const m of messages) {
    const sender = m.fromUser ? 'User' : 'Agent';
    const ts = m.timestamp ? new Date(m.timestamp).toISOString().slice(0, 16).replace('T', ' ') : '';
    const text = boundedHead(m.text, SUMMARIZER_MESSAGE_CHARS);
    lines.push(`[${ts}] ${sender}: ${text}`);
  }

  lines.push('');
  lines.push('Write the PURPOSE line followed by the updated conversation summary:');

  return lines.join('\n');
}

/**
 * Parse a PURPOSE line from the LLM response.
 * Expected format: "PURPOSE: Some description\n\nSummary text..."
 * Gracefully handles missing PURPOSE line — returns the full text as body.
 */
function parsePurposeFromResponse(text: string): { purpose: string | null; body: string } {
  const match = text.match(/^PURPOSE:[ \t]*(.+?)[ \t]*(?:\r?\n|$)/i);
  if (!match) {
    return { purpose: null, body: text };
  }
  const purpose = match[1].trim();
  // Strip the PURPOSE line (and any following blank lines) from the body
  const body = text.slice(match[0].length).replace(/^\s*\n/, '').trim();
  return { purpose: purpose || null, body: body || text };
}

export class TopicSummarizer {
  private intelligence: IntelligenceProvider;
  private topicMemory: TopicMemory;
  private config: TopicSummarizerConfig;
  private table: TopicSummaryTable;

  /**
   * `table` is the summary table's single-writer funnel (context budget §6).
   * Omitted ⇒ the legacy owner (layers off): exactly today's behaviour. With
   * the context layers on the table belongs to H3 and this writer is disabled:
   * `summarize` returns null before any model call.
   */
  private readonly ownerUserId?: () => number | undefined;

  constructor(
    intelligence: IntelligenceProvider,
    topicMemory: TopicMemory,
    config?: Partial<TopicSummarizerConfig>,
    table?: TopicSummaryTable,
    /**
     * D30 (antigravity round 7): the verified owner's Telegram id (getLearningOwner). When given,
     * a batch whose user rows are all the owner's own words is marked as owner-and-agent text.
     */
    ownerUserId?: () => number | undefined,
  ) {
    this.ownerUserId = ownerUserId;
    this.intelligence = intelligence;
    this.topicMemory = topicMemory;
    this.config = mergeDefaults(DEFAULT_CONFIG, config);
    this.table = table ?? new TopicSummaryTable(topicMemory, () => false);
  }

  /** False when the summary table belongs to H3 (context layers on): this writer is disabled. */
  enabled(): boolean {
    return this.table.admits('topic-summarizer');
  }

  /**
   * Generate or update the summary for a topic.
   * Returns null if the topic doesn't need a summary update.
   */
  async summarize(topicId: number, force?: boolean): Promise<SummarizeResult | null> {
    // Disabled while H3 owns the table (context layers on): no model call, no write.
    if (!this.enabled()) return null;
    const needsUpdate = force || this.topicMemory.needsSummaryUpdate(topicId, this.config.messageThreshold);
    if (!needsUpdate) return null;

    const startTime = Date.now();

    // Get existing summary and new messages
    const existingSummary = this.topicMemory.getTopicSummary(topicId);
    const newMessages = this.topicMemory.getMessagesSinceSummary(topicId);

    if (newMessages.length === 0 && !force) return null;

    // Limit messages to prevent prompt explosion
    const messagesToProcess = newMessages.slice(-this.config.maxMessagesPerPrompt);
    const meta = this.topicMemory.getTopicMeta(topicId);

    let authorship: TextAuthorship | undefined;
    if (this.ownerUserId) {
      try { authorship = authorshipOfRows(messagesToProcess, this.ownerUserId()); } catch { authorship = undefined; /* @silent-fallback-ok — unknown author */ }
    }
    const prompt = buildSummaryPrompt(
      messagesToProcess,
      existingSummary?.summary ?? null,
      meta?.topicName ?? null,
    );
    const existingSummaryText = existingSummary?.summary ?? null;
    const topicName = meta?.topicName ?? null;

    // Generate summary via LLM (Haiku for cost efficiency)
    const summary = await this.intelligence.evaluate(prompt, {
      model: 'fast',
      maxTokens: this.config.maxSummaryTokens,
      // attribution for /metrics/features; D30 authorship only when every user row is the owner's own words
      attribution: { component: 'TopicSummarizer', ...(authorship ? { authorship } : {}) },
      provenance: {
        decisionPoint: DP_TOPIC_SUMMARIZE,
        context: buildTopicSummaryDecisionContext({
          promptText: prompt,
          messages: messagesToProcess,
          existingSummary: existingSummaryText,
          topicName,
        }),
        optionsPresented: ['write-summary'],
        promptId: TOPIC_SUMMARIZER_PROMPT_ID,
      },
    });

    if (!summary || summary.trim().length < 10) {
      throw new Error(`Summary generation returned empty/invalid result for ${topicRef(topicId)}`);
    }

    // Parse purpose from the response (first line starting with "PURPOSE:")
    const { purpose, body } = parsePurposeFromResponse(summary.trim());

    // Get the last message ID for tracking what's been summarized
    const lastMessage = newMessages[newMessages.length - 1];
    const totalMessages = this.topicMemory.getMessageCount(topicId);

    // Save the summary
    const saved = this.table.write(
      'topic-summarizer',
      topicId,
      body,
      totalMessages,
      lastMessage?.messageId ?? existingSummary?.lastMessageId ?? 0,
      purpose,
    );
    // H3 took the table between the check above and here (a restart flips the owner only at boot, so this is defensive).
    if (!saved.written) return null;

    return {
      topicId,
      summary: body,
      purpose,
      messagesProcessed: messagesToProcess.length,
      isUpdate: !!existingSummary,
      durationMs: Date.now() - startTime,
    };
  }

  /**
   * Check all topics and summarize those that need it.
   * Returns results for topics that were summarized.
   */
  async summarizeAll(): Promise<SummarizeResult[]> {
    const topics = this.topicMemory.listTopics();
    const results: SummarizeResult[] = [];

    for (const topic of topics) {
      try {
        const result = await this.summarize(topic.topicId);
        if (result) results.push(result);
      } catch (err) {
        console.error(`[TopicSummarizer] Failed to summarize ${topicRef(topic.topicId)}: ${err}`);
      }
    }

    return results;
  }

  /**
   * Check if a specific topic needs a summary update.
   */
  needsUpdate(topicId: number): boolean {
    return this.topicMemory.needsSummaryUpdate(topicId, this.config.messageThreshold);
  }
}

// Export helpers for testing
export { buildSummaryPrompt, parsePurposeFromResponse };
