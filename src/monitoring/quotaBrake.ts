/**
 * Whether the quota reading stops a background part of the server.
 *
 * The tracker reads ONE account. When that is a Claude account, its "critical" or "stop" says nothing about a
 * part that runs on another engine: that part goes on. Everything else stops as before: a part that runs on
 * Claude, one whose engine cannot be named, one that may reach Claude through another program (pi-cli), and
 * every reading that is not known to come from a Claude account.
 */
import type { IntelligenceProvider, QuotaState } from '../core/types.js';
import { IntelligenceRouter } from '../core/IntelligenceRouter.js';
import { mayUseClaudeLogin } from '../core/frameworkFacts.js';

export function quotaBrakes(
  tracker: { getRecommendation(): QuotaState['recommendation']; getState(): QuotaState | null } | null | undefined,
  intelligence: IntelligenceProvider | null | undefined,
  component: string,
): boolean {
  const r = tracker?.getRecommendation();
  if (r !== 'critical' && r !== 'stop') return false;
  const source = tracker?.getState()?.source;
  if (source !== 'anthropic-oauth' && source !== 'claude-jsonl') return true;
  // Asked anew each time: the engine of a part can be changed while the server runs.
  return mayUseClaudeLogin(intelligence instanceof IntelligenceRouter ? intelligence.previewPrimary(component)?.framework : undefined);
}
