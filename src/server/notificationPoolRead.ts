import { poolList, ListFailure } from './poolListRead.js';
import { isPeerUrlAllowedForCredentials } from './peerUrlGuard.js';
import { peerReadAllowed, poolPeerFetch, signedPoolRouteGet } from './poolPeerFetch.js';
import type { RouteContext } from './routes.js';
import { OWN_REPORTS } from '../messaging/ownReports.js';
import type { QuietNotification } from '../messaging/QuietNotificationStore.js';
export type NotificationPoolContext = Pick<RouteContext, 'config' | 'resolvePeerUrls' | 'recordRopeResult'>;
/** Bounded, credential-guarded pull; absent peers remain explicitly unknown. */
export async function readPeerNotifications(ctx: NotificationPoolContext, query: URLSearchParams, cursors: Record<string, string> = {}): Promise<{ items: QuietNotification[]; unavailable: string[]; unread: number; ownReports: number }> {
  const items: QuietNotification[] = [], unavailable: string[] = [];
  let unread = 0, ownReports = 0;
  const category = query.get('category') === OWN_REPORTS ? null : query.get('category');
  const allow = (ctx.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist;
  const peers = (ctx.resolvePeerUrls?.() ?? []).slice(0, 16);
  await Promise.all(peers.map(async peer => {
    const canMarkRead = isPeerUrlAllowedForCredentials({ url: peer.url, kind: peer.kind }, allow).ok;
    try {
      const peerQuery = new URLSearchParams(query); if (cursors[peer.machineId]) peerQuery.set('before', cursors[peer.machineId]);
      const target = '/notifications/quiet?' + peerQuery.toString();
      const signal = AbortSignal.timeout(1800);
      const signed = await signedPoolRouteGet(peer.machineId, target, signal);
      if (!signed && !canMarkRead) { unavailable.push(peer.machineId); return; }
      const response = signed ?? await poolPeerFetch(ctx.recordRopeResult ?? undefined, peer, target, {
        headers: { Authorization: `Bearer ${ctx.config.authToken}` }, signal,
      });
      if (!response.ok) throw new Error('Peer unavailable');
      const text = await response.text(); if (text.length > 1024 * 1024) throw new Error('Peer page too large');
      const data = JSON.parse(text);
      if (canMarkRead) unread += Math.min(1000000000, Math.max(0, Number(data.unread) || 0));
      // The number of folded reports counts all that can be opened there, also those to be marked on their own computer.
      ownReports += Math.min(1000000000, Math.max(0, Number(data.ownReports) || 0));
      for (const raw of Array.isArray(data.items) ? data.items.slice(0, 200) : []) {
        if (!raw || typeof raw.id !== 'string' || typeof raw.text !== 'string' || typeof raw.category !== 'string' || typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) continue;
        if (category && raw.category !== category || query.get('topicId') && raw.topicId !== Number(query.get('topicId')) || query.get('unread') === 'true' && raw.read === true) continue;
        items.push({ ...(!canMarkRead ? { canMarkRead: false } : {}), id: raw.id.slice(0, 200), machineId: peer.machineId, category: raw.category.slice(0, 80), sourceContext: String(raw.sourceContext ?? '').slice(0, 160),
          text: raw.text.slice(0, 16000), count: Math.min(1000000000, Math.max(1, Number(raw.count) || 1)), read: raw.read === true,
          createdAt: raw.createdAt, updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : raw.createdAt,
          ...(Number.isSafeInteger(raw.topicId) ? { topicId: raw.topicId } : {}),
        });
      }
    } catch { unavailable.push(peer.machineId); }
  }));
  return { items, unavailable, unread, ownReports };
}
/** Job lists are not replicated, so a choice about a job on another machine reads that machine. */
export async function readPeerJobs(ctx: NotificationPoolContext, pages = poolList<{ jobs?: unknown }>(5000, false), waiting = false) {
  const jobs: Array<{ slug: string; name: string; enabled: boolean; machineId: string }> = [], unavailable: string[] = [];
  const allow = (ctx.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist;
  const peers = (ctx.resolvePeerUrls?.() ?? []).slice(0, 16);
  const read = pages(peers, waiting);
  await Promise.all(peers.map(async peer => {
    if (!peerReadAllowed(peer, '/jobs', allow)) { read.forget(peer.machineId); unavailable.push(peer.machineId); return; }
    try {
      const data = await read.read(peer.machineId, '/jobs', async () => {
        const response = await poolPeerFetch(ctx.recordRopeResult ?? undefined, peer, '/jobs', { headers: { Authorization: `Bearer ${ctx.config.authToken}` }, signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new ListFailure('unavailable', response.status >= 500);
        const text = await response.text(); if (text.length > 4 * 1024 * 1024) throw new ListFailure('too-large');
        return JSON.parse(text) as { jobs?: unknown };
      }, () => unavailable.push(peer.machineId), true);
      if (!data) return;
      for (const raw of Array.isArray(data.jobs) ? data.jobs.slice(0, 500) as Array<Record<string, unknown>> : []) {
        if (typeof raw?.slug === 'string') jobs.push({ slug: raw.slug.slice(0, 100), name: String(raw.name ?? raw.slug).slice(0, 200), enabled: raw.enabled !== false, machineId: peer.machineId });
      }
    } catch { unavailable.push(peer.machineId); }
  }));
  const fields = read.fields(unavailable.map(machineId => ({ machineId })));
  return { jobs, unavailable, ...(fields.waiting ? { pool: fields } : {}) };
}
