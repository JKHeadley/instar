/**
 * GET /never-silent/incidents — Never-Silent Conversation observability
 * (docs/specs/never-silent-conversation.md §4). Read-only. 503 while the feature is
 * off on this agent. The waiting message text never leaves the store through here.
 *
 * E2E-PAIRING: tests/e2e/never-silent-alive.test.ts.
 */
import { Router, type Request, type Response } from 'express';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import type { NeverSilentStore } from '../monitoring/neverSilent/NeverSilentStore.js';

let instance: { store: NeverSilentStore; enabled: () => boolean; noticeAfterMs?: () => number } | null = null;

/** Set by server boot once the feature is built (null when it is not). */
export function setNeverSilentInstance(next: { store: NeverSilentStore; enabled: () => boolean; noticeAfterMs?: () => number } | null): void {
  instance = next;
}

/** What this machine knows of people's messages; nothing while the feature is off. */
export function neverSilentPersonMessages(): Array<{ sessionKey: string; at: number; waiting: boolean; answeredAt?: number }> {
  if (!instance?.enabled()) return [];
  return instance.store.personMessages().map(({ conversationKey, ...m }) => ({ sessionKey: conversationKey, ...m }));
}

/** Observe an explicit conversational reply rejection; it never changes the send verdict. */
export function observeRejectedConversationReply(channel: string, key: string | undefined, conversationReply: boolean): void {
  if (channel !== 'telegram' || key === undefined || !conversationReply || !instance?.enabled()) return;
  try {
    instance.store.recordRejectedReply('telegram', key, instance.noticeAfterMs?.() ?? 120_000);
  } catch {
    DegradationReporter.getInstance().report({ feature: 'neverSilent.rejectedReply', primary: 'Record an undelivered answer',
      fallback: 'Original outbound verdict is unchanged', reason: 'Rejected-reply observation could not be saved',
      impact: 'The silence monitor may miss this undelivered answer.' });
  }
}

export function createNeverSilentRoutes(): Router {
  const router = Router();
  router.get('/never-silent/incidents', (req: Request, res: Response) => {
    if (!instance || !instance.enabled()) {
      res.status(503).json({ error: 'never-silent conversations are not switched on for this agent (monitoring.neverSilent.enabled)' });
      return;
    }
    const snap = instance.store.snapshot();
    const openOnly = req.query.open === '1' || req.query.open === 'true';
    const incidents = openOnly ? snap.incidents.filter((i) => !i.closedAt) : snap.incidents;
    const obligations = openOnly ? snap.obligations.filter((o) => o.state === 'pending' || o.state === 'told-pending') : snap.obligations;
    // lease-freshness-lapse-retry — this machine's own replies held at the send boundary for the lease: a count
    // beside the incidents (never judged, never noticed), closed with the delivery time.
    const sendHolds = openOnly ? snap.sendHolds.filter((h) => !h.closedAt) : snap.sendHolds;
    res.json({
      incidents: incidents.slice(-200).reverse(),
      obligations: obligations.slice(-500).reverse(),
      sendHolds: sendHolds.slice(-200).reverse(),
      // never-silent-notice-delivery §2.4: outcomes once per notice, first-attempt failures, late deliveries,
      // today's second-route pushes, and unfinished push batches (each incident's `pending` shows the rest).
      delivery: snap.delivery,
      counts: {
        openObligations: snap.obligations.filter((o) => o.state === 'pending' || o.state === 'told-pending').length,
        openIncidents: snap.incidents.filter((i) => !i.closedAt).length,
        openSendHolds: snap.sendHolds.filter((h) => !h.closedAt).length,
      },
    });
  });
  return router;
}
