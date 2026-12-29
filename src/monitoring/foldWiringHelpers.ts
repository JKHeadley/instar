/**
 * Wiring helpers for the shadow fold runner (context-budget-layered-summaries
 * §10 item 2, §9.7; Phase 2 slice P2-4b): the Anchor and ledger inputs, the
 * provider pin and the topic row. The passages come from foldPassages.ts.
 */
import type { TopicMessage } from '../memory/TopicMemory.js';
import { classifyRow, type OperatorResolver } from './contextLayers/userCorpus.js';
import type { IntelligenceProvider } from '../core/types.js';
import { IntelligenceRouter } from '../core/IntelligenceRouter.js';
import { CLAUDE_CODE_FRAMEWORK } from '../core/frameworkFacts.js';

/**
 * The Anchor and live-ledger inputs the audit and the probe read (§7.4, §10):
 * the framing rows' text, each live decision/evolution with its bound
 * operator row, and the deterministic dropped-decision check's input. Read
 * from the layer store's references and the TopicMemory rows (the store keeps
 * references only).
 */
export function ledgerInputs(
  store: { read(t: string, type: 'anchor', key: string): { status?: string; rows?: Array<{ messageId: number }> } | null; list(t: string, type: 'ledger-entry'): Array<{ entryKey: string; status?: string; rows?: Array<{ messageId: number }>; data: Record<string, unknown> }> },
  rows: { getRow(topicId: number, messageId: number): { text: string } | null },
  topicKey: string,
): { anchorText: string; ledgerText: string; ledgerItems: Array<{ key: string; type: 'decision' | 'evolution'; text: string }>; ledgerDecisions: Array<{ key: string; boundMessageId: number | null; text: string }> } {
  const topicId = Number(topicKey);
  const text = (id: number) => { try { return rows.getRow(topicId, id)?.text ?? null; } catch { return null; } }; // @silent-fallback-ok — an unreadable row is left out (the audit sees fewer decisions, never invented ones)
  const anchor = store.read(topicKey, 'anchor', 'current');
  const anchorText = anchor?.status === 'anchored' ? (anchor.rows ?? []).map((r) => text(r.messageId)).filter((x): x is string => !!x).join('\n') : '';
  const LIVE = new Set(['settled', 'derived-settled', 'confirmed', 'tentative', 'pending']);
  const ledgerItems: Array<{ key: string; type: 'decision' | 'evolution'; text: string }> = [];
  const ledgerDecisions: Array<{ key: string; boundMessageId: number | null; text: string }> = [];
  for (const r of store.list(topicKey, 'ledger-entry')) {
    if (!LIVE.has(r.status ?? '')) continue;
    const bound = r.rows?.[0]?.messageId ?? null;
    const t = bound !== null ? text(bound) : null;
    if (!t) continue;
    const type = r.data.type === 'evolution' ? 'evolution' : 'decision';
    ledgerItems.push({ key: r.entryKey, type, text: t });
    if (r.status === 'settled' || r.status === 'derived-settled') ledgerDecisions.push({ key: r.entryKey, boundMessageId: bound, text: t });
  }
  return { anchorText, ledgerText: ledgerItems.map((l) => `${l.key} (${l.type}): ${l.text}`).join('\n'), ledgerItems, ledgerDecisions };
}

/**
 * The model for practice-fold calls (§9): handoffs and folded spans stay on the
 * conversation's own provider family. The runner handles Claude Code sessions only,
 * so calls are pinned there. A provider that cannot honour the pin yields null, which
 * the runner records as `no-judge`: the fold stops rather than risk another vendor.
 */
export function foldPinnedIntelligence(base: IntelligenceProvider | null | undefined): IntelligenceProvider | null {
  if (!base) return null;
  if (base instanceof IntelligenceRouter) {
    return { evaluate: (prompt, options) => base.evaluate(prompt, { ...options, pinnedFramework: CLAUDE_CODE_FRAMEWORK }) };
  }
  // No router means no routing or swap, so the single provider must itself say it is Claude.
  return base.frameworkId === CLAUDE_CODE_FRAMEWORK ? base : null;
}

/**
 * A topic row for the handoff flow. `fromUser` here means the verified operator's own
 * typed message (§6.2): a forwarded, relayed or third party's row is never `operator`,
 * so it cannot be labelled or quoted as the operator's words.
 */
export function foldMessageRow(m: TopicMessage, isOperator?: OperatorResolver): { messageId: number; fromUser: boolean; fromOther: boolean; text: string; at: string | null } {
  const isHumanOrPeer = m.fromUser === true || m.origin === 'relay' || m.origin === 'a2a' || m.forwarded === true;
  const op = isHumanOrPeer && classifyRow(m, isOperator).label === 'operator';
  return { messageId: m.messageId, fromUser: op, fromOther: isHumanOrPeer && !op, text: m.text, at: m.timestamp ?? null };
}
