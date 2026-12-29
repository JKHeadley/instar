/**
 * Disk Steward production wiring (spec docs/specs/disk-steward.md §3).
 * Kept out of server.ts so the composition is testable: the server passes the
 * few live handles it owns (state, telegram, peer resolver, identity) and gets
 * back a started steward plus its runner.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DiskSteward, type DuePost, type PeerHandle, type SendOutcome, type DiskStewardStatus } from '../DiskSteward.js';
import { PruneRunner } from './pruneRunner.js';
import { makeDiskStewardSender, type PosterDeps } from '../DiskStewardPoster.js';
import { DEFAULT_THRESHOLDS, type DiskStewardThresholdConfig } from './levels.js';
import { DegradationReporter } from '../DegradationReporter.js';
import { featureEvidence } from '../FeatureEvidenceLog.js';
import { poolRouteGoesSigned, type RopeResultRecorder } from '../../server/poolPeerFetch.js';
import { readPeerDiskStatus, type DiskStewardPeer } from './peerRead.js';
import { readFreeSpace } from './freeSpace.js';

export const DISK_TOPIC_NAME = 'Disk space (all machines)';
export const DISK_TOPIC_STATE_KEY = 'agent-disk-topic';

export interface DiskStewardConfig {
  enabled?: boolean;
  sampleIntervalMs?: number;
  topicId?: number | null;
  warnPercent?: number; warnMinGiB?: number; escalatePercent?: number; escalateMinGiB?: number; forecastEscalateDays?: number;
  prune?: { enabled?: boolean; dryRun?: boolean; minIntervalMs?: number; npmCacheMaxGiB?: number; xcodeBuildFiles?: boolean; oldTranscripts?: boolean };
}

export interface DiskStewardWiringInput {
  readConfig: () => { diskSteward?: DiskStewardConfig; developmentAgent?: boolean; reaper?: { enabled?: boolean; dryRun?: boolean } };
  stateDir: string;
  agentHome: string;
  agentName: string;
  machineId: string;
  machineName: () => string;
  isHolder: () => boolean;
  /** Other active machines with a credential-admissible URL. */
  peers: () => DiskStewardPeer[];
  recordRopeResult?: RopeResultRecorder | null;
  authToken: string | undefined;
  /** Send `disk-steward-ack` over the signed mesh; null while no mesh is wired (then the bearer route is used). */
  signedAck?: (machineId: string, postId: string, outcome: SendOutcome) => Promise<{ ok: boolean; result?: unknown }> | null;
  /** State get/set for the system-topic key (holder writes it; standbys adopt it). */
  getTopicId: () => number | null;
  setTopicId: (id: number) => void;
  canCreateTopic: () => boolean;
  findTopicIdByName?: (name: string) => number | undefined;
  findOrCreateTopic?: (name: string) => Promise<number>;
  sendToTopic?: (topicId: number, text: string) => Promise<unknown>;
  /** The owner explicitly quieted disk notices in notification selectivity (the post then says so). */
  ownerQuietedDisk?: () => boolean;
  operatorLinkOrigin?: PosterDeps['operatorLinkOrigin'];
}

function num(v: unknown, d: number): number { return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d; }

export function createDiskSteward(input: DiskStewardWiringInput): { steward: DiskSteward; runner: PruneRunner; intervalMs: number } {
  const dsCfg = () => input.readConfig().diskSteward ?? {};
  const stewardDir = path.join(input.stateDir, 'state', 'disk-steward');
  const auditPath = path.join(input.stateDir, '..', 'logs', 'disk-steward.jsonl');
  const audit = (e: Record<string, unknown>) => {
    try { fs.mkdirSync(path.dirname(auditPath), { recursive: true }); fs.appendFileSync(auditPath, JSON.stringify({ at: new Date().toISOString(), machineId: input.machineId, ...e }) + '\n'); }
    catch { /* @silent-fallback-ok — a full disk may refuse the audit line; the steward keeps going */ }
  };
  const mainScript = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'diskStewardMain.js');
  const runner = new PruneRunner({
    stateDir: stewardDir, agent: input.agentName, agentHome: input.agentHome, mainScript, nodePath: process.execPath,
    npmCacheMaxGiB: () => num(dsCfg().prune?.npmCacheMaxGiB, 5), auditPath,
    autoSkip: () => {
      const p = dsCfg().prune;
      return [...(p?.xcodeBuildFiles === true ? [] : ['derived-data' as const]), ...(p?.oldTranscripts === true ? [] : ['context-archive' as const])];
    },
  });

  let topicIdCache: number | null = null;
  const resolveTopicId = async (): Promise<number | null> => {
    const fromCfg = dsCfg().topicId;
    if (typeof fromCfg === 'number' && fromCfg > 0) {
      if (input.canCreateTopic() && input.getTopicId() !== fromCfg) input.setTopicId(fromCfg);
      return fromCfg;
    }
    const recorded = input.getTopicId();
    if (recorded) return recorded;
    if (topicIdCache) return topicIdCache;
    if (!input.canCreateTopic()) return null; // a standby never creates
    const found = input.findTopicIdByName?.(DISK_TOPIC_NAME);
    if (found) { input.setTopicId(found); topicIdCache = found; return found; }
    if (!input.findOrCreateTopic) return null;
    const id = await input.findOrCreateTopic(DISK_TOPIC_NAME);
    input.setTopicId(id);
    topicIdCache = id;
    return id;
  };

  const send: (post: DuePost) => Promise<SendOutcome> = input.sendToTopic
    ? makeDiskStewardSender({ resolveTopicId, sendToTopic: input.sendToTopic, log: audit, ownerQuieted: input.ownerQuietedDisk, operatorLinkOrigin: input.operatorLinkOrigin })
    : async () => 'posted'; // no Telegram: the route and the degradation report are the surfaces (§3.5)

  const headers = (): Record<string, string> => ({ 'Content-Type': 'application/json', ...(input.authToken ? { Authorization: `Bearer ${input.authToken}` } : {}) });
  const peers = async (): Promise<PeerHandle[]> => input.peers().filter((p) => p.url && (p.allowed || poolRouteGoesSigned('/disk-steward'))).map((p) => {
    let ackUrl = p.url!;
    return {
      machineId: p.machineId,
      status: async () => {
        try {
          const { response: res, readUrl } = await readPeerDiskStatus(input.recordRopeResult ?? undefined, { ...p, url: p.url! }, input.authToken);
          if (!res.ok) return { ok: false as const, error: `HTTP ${res.status}` };
          const body = (await res.json()) as DiskStewardStatus;
          ackUrl = readUrl;
          return { ok: true as const, body };
        } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
      },
      ack: async (postId, outcome) => {
        try {
          // Machine tokens are not shared, so a signed mesh carries the acknowledgement, and only it (as the read).
          const signed = input.signedAck?.(p.machineId, postId, outcome);
          if (signed) { const a = await signed; return a.ok && (a.result as { ok?: unknown } | null | undefined)?.ok === true; }
          if (!p.allowed) return false; // this address may not receive the token the unsigned way sends
          const res = await fetch(`${ackUrl.replace(/\/+$/, '')}/disk-steward/posted`, { method: 'POST', redirect: 'manual', headers: headers(), body: JSON.stringify({ postId, outcome }), signal: AbortSignal.timeout(5_000) });
          return res.ok;
        } catch { return false; } // @silent-fallback-ok — the peer keeps its due post and the holder retries next tick
      },
    };
  });

  const steward = new DiskSteward({
    machineId: input.machineId,
    machineName: input.machineName,
    agentHome: input.agentHome,
    stateFile: path.join(stewardDir, `${input.machineId}.json`),
    now: () => Date.now(),
    // macOS counts purgeable space (local Time Machine snapshots, system caches) as free for the
    // levels; plain statfs free space is kept alongside and used whenever that read is unavailable.
    statfs: () => readFreeSpace(input.agentHome),
    isHolder: input.isHolder,
    runner,
    pruneEnabled: () => dsCfg().prune?.enabled === true,
    pruneDryRun: () => dsCfg().prune?.dryRun === true,
    reaperArmed: () => { const r = input.readConfig().reaper; return r ? (r.enabled === true && r.dryRun === false) : null; },
    thresholds: (): DiskStewardThresholdConfig => {
      const c = dsCfg();
      return {
        warnPercent: num(c.warnPercent, DEFAULT_THRESHOLDS.warnPercent), warnMinGiB: num(c.warnMinGiB, DEFAULT_THRESHOLDS.warnMinGiB),
        escalatePercent: num(c.escalatePercent, DEFAULT_THRESHOLDS.escalatePercent), escalateMinGiB: num(c.escalateMinGiB, DEFAULT_THRESHOLDS.escalateMinGiB),
        forecastEscalateDays: num(c.forecastEscalateDays, DEFAULT_THRESHOLDS.forecastEscalateDays),
      };
    },
    pruneMinIntervalMs: () => num(dsCfg().prune?.minIntervalMs, 6 * 3_600_000),
    peers,
    send,
    log: audit,
    degrade: (feature, message) => { try { DegradationReporter.getInstance().report({ feature, primary: 'disk steward', fallback: 'skipped this check', reason: message, impact: message }); } catch { /* @silent-fallback-ok — reporter unavailable early in boot */ } },
    evidence: (kind, reason) => { try { featureEvidence.record('monitoring.diskSteward.prune', { kind, reason }); } catch { /* @silent-fallback-ok — evidence log is best-effort */ } },
  });
  const recovered = runner.recover();
  if (recovered.outcome !== 'none') audit({ event: 'boot-recovery', outcome: recovered.outcome, runId: recovered.record?.runId ?? null });
  if (recovered.outcome === 'collected') steward.adoptRecoveredResult(recovered.result);
  return { steward, runner, intervalMs: num(dsCfg().sampleIntervalMs, 15 * 60_000) };
}

/** Machine name for posts: registry nickname, else identity name, else hostname. */
export function diskStewardMachineName(nickname: string | null | undefined, identityName: string | null | undefined): string {
  return (nickname && nickname.trim()) || (identityName && identityName.trim()) || os.hostname();
}
