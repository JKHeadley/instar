/**
 * Disk Steward routes (spec docs/specs/disk-steward.md §3.8). Bearer-authenticated
 * like every route (the router's auth middleware runs first).
 *
 *   GET  /disk-steward[?scope=pool]   this machine (and, pooled, each peer live)
 *   POST /disk-steward/posted         the holder's acknowledgement of a due post
 *   POST /disk-steward/prune          a local cleanup or a signed cache cleanup or preview on a peer
 *   GET  /disk-steward/prune/:runId   a run's record
 */
import type { Router } from 'express';
import type { DiskSteward, SendOutcome } from '../monitoring/DiskSteward.js';
import type { MeshCommand } from '../core/MeshRpc.js';
import type { MeshRpcClientResult } from '../core/MeshRpcClient.js';
import { poolRouteGoesSigned, type RopeResultRecorder } from './poolPeerFetch.js';
import { readPeerDiskStatus, type DiskStewardPeer } from '../monitoring/diskSteward/peerRead.js';
import type { PruneRunner } from '../monitoring/diskSteward/pruneRunner.js';

type RemotePrune = Extract<MeshCommand, { type: 'disk-steward-prune' }>;

export interface DiskStewardRouteDeps {
  steward: DiskSteward;
  runner: PruneRunner;
  machineId: string;
  /** Active peers with a URL the credential guard admits (allowed false ⇒ url-rejected). */
  peers: () => DiskStewardPeer[];
  recordRopeResult?: RopeResultRecorder | null;
  authToken: string | undefined;
  signedPrune?: (cmd: RemotePrune) => Promise<MeshRpcClientResult> | null;
}

const FORWARD_HEADER = 'x-disk-steward-forwarded';

function readAck(raw: unknown): { postId: string; outcome: SendOutcome } | null {
  const { postId, outcome } = (raw ?? {}) as { postId?: unknown; outcome?: unknown };
  if (typeof postId !== 'string' || !postId) return null;
  return outcome === 'posted' || outcome === 'failed' || outcome === 'not-delivered' ? { postId, outcome } : null;
}

/** The signed `disk-steward-ack`: true only when it names this machine's own current notice. */
export function applyDiskStewardAck(steward: Pick<DiskSteward, 'applyAck'> | undefined, raw: unknown): boolean {
  const ack = readAck(raw);
  return !!steward && !!ack && steward.applyAck(ack.postId, ack.outcome);
}

// The HTTP lookup and a signed cleanup share the receiving steward's bounded run history.
const runsBySteward = new WeakMap<DiskSteward, Map<string, { startedAt: number; done: boolean; result?: unknown }>>();

function validAttribution(value: unknown): value is RemotePrune['requestedBy'] {
  if (value === null) return true;
  if (typeof value !== 'object' || Array.isArray(value)) return false;
  const { sessionId, topicId } = value as Record<string, unknown>;
  return Object.keys(value).every(k => k === 'sessionId' || k === 'topicId')
    && (sessionId === undefined || (typeof sessionId === 'string' && sessionId.length <= 120))
    && (topicId === undefined || Number.isSafeInteger(topicId));
}

function startPrune(d: DiskStewardRouteDeps, { dryRun, post, requestedBy, cachesOnly }: Parameters<DiskSteward['manualPrune']>[0]) {
  let runs = runsBySteward.get(d.steward);
  if (!runs) { runs = new Map(); runsBySteward.set(d.steward, runs); }
  const started = d.steward.manualPrune({ dryRun, post, requestedBy, cachesOnly });
  if (!started.started) return { status: 409, body: { error: 'A cleanup is already running on this machine', runId: started.running?.runId ?? null } };
  const key = `pending-${Date.now().toString(36)}`;
  runs.set(key, { startedAt: Date.now(), done: false });
  // The run id is assigned once the child starts; report it as soon as it exists.
  const runIdP = started.promise!.then((r) => { const rec = runs.get(key)!; rec.done = true; rec.result = r; if (r.runId) runs.set(r.runId, rec); return r.runId; });
  const early = d.runner.running();
  if (early) runs.set(early.runId, runs.get(key)!);
  while (runs.size > 50) runs.delete(runs.keys().next().value!);
  void runIdP.catch(() => undefined);
  return { status: 202, body: { runId: early?.runId ?? null, pending: early ? undefined : key, dryRun } };
}

export function applyDiskStewardPrune(d: DiskStewardRouteDeps | null | undefined, cmd: MeshCommand) {
  if (!d) return { status: 503, body: { error: 'The disk watcher is off on that machine.' } };
  if (cmd.type !== 'disk-steward-prune' || cmd.machineId !== d.machineId || typeof cmd.dryRun !== 'boolean'
    || typeof cmd.post !== 'boolean' || (!cmd.dryRun && !cmd.post) || !validAttribution(cmd.requestedBy)) {
    return { status: 400, body: { error: 'Expected a cache request for this machine.' } };
  }
  return startPrune(d, { dryRun: cmd.dryRun, post: cmd.post, requestedBy: cmd.requestedBy, cachesOnly: true });
}

const uncertain = 'I could not confirm whether the disk request started. Check on that machine before trying again.';

export function mountDiskStewardRoutes(router: Router, get: () => DiskStewardRouteDeps | null): void {


  router.get('/disk-steward', async (req, res) => {
    const d = get();
    if (!d) { res.status(503).json({ error: 'The disk watcher is turned off on this machine' }); return; }
    const body: Record<string, unknown> = { ...d.steward.status() };
    if (req.query.scope === 'pool') {
      const peers = await Promise.all(d.peers().map(async (p) => {
        if (!p.url) return { machineId: p.machineId, error: 'no-known-url' };
        if (!p.allowed && !poolRouteGoesSigned('/disk-steward')) return { machineId: p.machineId, error: 'url-rejected', refusals: p.refusals ?? [] };
        try {
          const { response: r } = await readPeerDiskStatus(d.recordRopeResult ?? undefined, { ...p, url: p.url }, d.authToken);
          if (!r.ok) return { machineId: p.machineId, error: `HTTP ${r.status}` };
          return { machineId: p.machineId, status: await r.json() };
        } catch (e) {
          return { machineId: p.machineId, error: e instanceof Error ? e.message : String(e) };
        }
      }));
      body.peers = peers;
    }
    res.json(body);
  });

  router.post('/disk-steward/posted', (req, res) => {
    const d = get();
    if (!d) { res.status(503).json({ error: 'The disk watcher is turned off on this machine' }); return; }
    const ack = readAck(req.body);
    if (!ack) { res.status(400).json({ error: 'postId and outcome (posted, failed or not-delivered) are required' }); return; }
    if (!d.steward.applyAck(ack.postId, ack.outcome)) { res.status(409).json({ error: 'That is not this machine\'s current due post' }); return; }
    res.json({ ok: true });
  });

  router.post('/disk-steward/prune', async (req, res) => {
    const d = get();
    if (!d) { res.status(503).json({ error: 'The disk watcher is turned off on this machine' }); return; }
    const { machineId = d.machineId, dryRun: dry, post: announce } = req.body ?? {};
    if (typeof machineId !== 'string' || !machineId || machineId.trim() !== machineId ||
        (dry !== undefined && typeof dry !== 'boolean') || (announce !== undefined && typeof announce !== 'boolean')) {
      res.status(400).json({ error: 'Provide an exact machine id and boolean cleanup options.' }); return;
    }
    const dryRun = req.body?.dryRun === true;
    const post = req.body?.post === true || !dryRun;
    const forwarded = req.headers[FORWARD_HEADER] === '1';
    if (machineId !== d.machineId) {
      // A forwarded request runs only on the machine it names, and is never forwarded again.
      if (forwarded) { res.status(409).json({ error: 'This request was meant for another machine', machineId: d.machineId }); return; }
      const peer = d.peers().find((p) => p.machineId === machineId);
      if (!peer) { res.status(404).json({ error: 'Unknown machine', known: [d.machineId, ...d.peers().map((p) => p.machineId)] }); return; }
      if (!peer.url || !peer.allowed) { res.status(502).json({ error: 'That machine has no approved address. Ask on that machine.', machineId }); return; }
      const requestedBy = req.body.requestedBy === undefined ? null : req.body.requestedBy;
      if (!validAttribution(requestedBy)) { res.status(400).json({ error: 'Invalid request attribution.' }); return; }
      try {
        const reply = await d.signedPrune?.({ type: 'disk-steward-prune', machineId, dryRun, post, requestedBy });
        if (!reply) { res.status(503).json({ error: 'Signed disk requests are unavailable. Ask on that machine.' }); return; }
        if (!reply.ok) {
          const unsupported = reply.status === 501 || reply.reason === 'claim-unauthorized';
          if (!unsupported && (!reply.status || reply.status >= 500)) { res.status(502).json({ error: uncertain }); return; }
          res.status(unsupported ? 501 : 403).json({ error: unsupported
            ? 'That machine may need a newer version for remote disk requests. Ask on that machine.'
            : 'The signed disk request was refused. Ask on that machine.' });
          return;
        }
        const result = reply.result as ReturnType<typeof applyDiskStewardPrune> | undefined;
        if (!result?.body || ![202, 400, 409, 503].includes(result.status)) { res.status(502).json({ error: uncertain }); return; }
        if (result.status === 202 && (typeof result.body !== 'object' || !('dryRun' in result.body) || result.body.dryRun !== dryRun ||
            !(result.body.runId || result.body.pending))) { res.status(502).json({ error: uncertain }); return; }
        res.status(result.status).json(result.body);
      } catch {
        console.warn('[disk-steward] Could not confirm the signed disk request. No retry was attempted.');
        res.status(502).json({ error: uncertain });
      }
      return;
    }
    if (forwarded && !req.body?.machineId) { res.status(400).json({ error: 'A forwarded request must name this machine.' }); return; }
    const requestedBy = req.body?.requestedBy && typeof req.body.requestedBy === 'object'
      ? { sessionId: typeof req.body.requestedBy.sessionId === 'string' ? req.body.requestedBy.sessionId.slice(0, 120) : undefined,
          topicId: Number.isSafeInteger(req.body.requestedBy.topicId) ? req.body.requestedBy.topicId : undefined }
      : null;
    const result = startPrune(d, { dryRun, post, requestedBy, cachesOnly: forwarded });
    res.status(result.status).json(result.body);
  });

  router.get('/disk-steward/prune/:runId', (req, res) => {
    const d = get();
    if (!d) { res.status(503).json({ error: 'The disk watcher is turned off on this machine' }); return; }
    const running = d.runner.running();
    const rec = runsBySteward.get(d.steward)?.get(req.params.runId);
    const last = d.steward.status().prune.lastRun;
    if (running && running.runId === req.params.runId) { res.json({ runId: running.runId, state: 'running', deadline: running.deadline }); return; }
    if (last && last.runId === req.params.runId) { res.json({ runId: last.runId, state: 'done', record: last }); return; }
    if (rec) { res.json({ runId: req.params.runId, state: rec.done ? 'done' : 'starting', result: rec.result ?? null }); return; }
    res.status(404).json({ error: 'No such run on this machine' });
  });
}
