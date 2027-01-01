/**
 * takeoverReadiness — may this machine lead, and could it answer if it did?
 *
 * Every machine says it about itself in its capacity heartbeat (`seamlessnessFlags.takeover`). A machine
 * that is online but may not lead, or that leads and cannot answer, saves nobody: the owner writes and
 * hears nothing. Pure and injected; no reading here changes who leads.
 */

/** What a leading machine needs to answer its owner. */
export type TakeoverPart = 'telegram' | 'owner' | 'model';
const PARTS: readonly TakeoverPart[] = ['telegram', 'owner', 'model'];

type LeadRestriction = 'polling-default' | 'explicit-role';

export interface TakeoverAdvert {
  /** Optional for peers that only report the decision. */
  leadRestriction?: LeadRestriction;
  mayLead: boolean;
  /** Known to be missing. */
  lacks: TakeoverPart[];
  /** Could not be read. Never counted as there. */
  unsure: TakeoverPart[];
}

/** Can this machine use a model account? Without a quota record, one that is signed in for new conversations is enough. */
export function modelUsable(quota: { blocked: boolean } | undefined, signedIn: boolean | undefined): boolean | undefined {
  if (quota) return !quota.blocked;
  return signedIn ? true : undefined;
}

/** One look at this machine. A probe answers true (there), false (missing), undefined (cannot tell). */
export function ownTakeover(probes: {
  mayLead: () => boolean;
  multiMachine?: Pick<import('./types.js').MultiMachineConfig, 'telegramPolling' | 'leaseSelfHeal'>;
} & Record<TakeoverPart, () => boolean | undefined>): TakeoverAdvert {
  const lacks: TakeoverPart[] = [];
  const unsure: TakeoverPart[] = [];
  for (const part of PARTS) {
    let there: boolean | undefined;
    try { there = probes[part](); } catch { there = undefined; /* @silent-fallback-ok: reported as `unsure`, which never reads as ready */ }
    if (there === false) lacks.push(part);
    else if (there === undefined) unsure.push(part);
  }
  const report: TakeoverAdvert = { mayLead: probes.mayLead(), lacks, unsure };
  // Only explain the coordinator's decision. An explicit role takes precedence over polling.
  if (!report.mayLead) {
    if (probes.multiMachine?.leaseSelfHeal?.leaseRole === 'observe-only') report.leadRestriction = 'explicit-role';
    else if (probes.multiMachine?.telegramPolling === false) report.leadRestriction = 'polling-default';
  }
  return report;
}

export type TakeoverReason = 'offline' | 'may-not-lead' | TakeoverPart | 'no-report' | 'old-report';
export interface TakeoverReading {
  machineId: string;
  name: string;
  ready: 'yes' | 'no' | 'unknown';
  reasons: TakeoverReason[];
  leadRestriction?: LeadRestriction;
}

export interface TakeoverPeer {
  machineId: string;
  nickname?: string;
  online?: boolean;
  seamlessnessFlags?: { takeover?: unknown };
  seamlessnessFlagsReceivedAt?: string;
}

/** Older than this, a report says nothing about now. */
export const TAKEOVER_REPORT_MAX_AGE_MS = 5 * 60_000;

const partsOf = (v: unknown): TakeoverPart[] | null =>
  Array.isArray(v) && v.every((p) => PARTS.includes(p as TakeoverPart)) ? (v as TakeoverPart[]) : null;

/**
 * Another machine, as the leading one sees it. An older version, a stale or an odd report is `unknown`,
 * never ready. `selfLacks`: what the leading machine lacks too is no reason against the other one's owner
 * record (an agent that keeps no owner anywhere answers all the same).
 */
export function readPeer(peer: TakeoverPeer, nowMs: number, selfLacks: readonly TakeoverPart[] = []): TakeoverReading {
  const say = (ready: TakeoverReading['ready'], ...reasons: TakeoverReason[]): TakeoverReading =>
    ({ machineId: peer.machineId, name: peer.nickname?.trim() || 'another computer', ready, reasons });
  if (peer.online !== true) return say('no', 'offline');
  const raw = peer.seamlessnessFlags?.takeover as Partial<TakeoverAdvert> | null | undefined;
  const lacks = partsOf(raw?.lacks);
  const unsure = partsOf(raw?.unsure);
  if (!raw || typeof raw.mayLead !== 'boolean' || !lacks || !unsure) return say('unknown', 'no-report');
  const age = nowMs - Date.parse(peer.seamlessnessFlagsReceivedAt ?? '');
  if (!(age <= TAKEOVER_REPORT_MAX_AGE_MS)) return say('unknown', 'old-report');
  if (!raw.mayLead) {
    const reading = say('no', 'may-not-lead');
    if (raw.leadRestriction === 'polling-default' || raw.leadRestriction === 'explicit-role') {
      reading.leadRestriction = raw.leadRestriction;
    }
    return reading;
  }
  const real = lacks.filter((p) => !(p === 'owner' && selfLacks.includes('owner')));
  if (real.length) return say('no', ...real);
  return unsure.length ? say('unknown', ...unsure) : say('yes');
}
