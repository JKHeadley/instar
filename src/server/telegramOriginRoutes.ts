import { storageErrorResponse } from '../core/storageMachineName.js';
import { QuietRecordedError } from '../messaging/NotificationSelectivityGate.js';
import type { Router, Request, Response } from 'express';
import type { TelegramOriginRuntime } from '../messaging/telegram-origin/TelegramOriginRuntime.js';
import { TelegramOriginHoldError } from '../messaging/telegram-origin/types.js';
import { renderOriginSetupGreeting } from '../messaging/telegram-origin/OriginSetupGreeting.js';
import { OriginSendPolicyRefusal } from '../messaging/telegram-origin/OriginSendPolicy.js';
import { originToolGuardDigest } from '../messaging/telegram-origin/OriginToolGuard.js';
import { classifyOperationOutcome, isReplyDeliveryId, replyOutcome, type ReplyMessageOutcome } from '../messaging/telegram-origin/OriginOperationOutcome.js';
import { readOperationOutcome } from '../messaging/telegram-origin/OriginOwnerRead.js';
import { devicePersonOf, principalOf } from './mobilePairingRoutes.js';

/** held-and-startup-parked-send-release §5 — the operation ids the per-operation routes accept: an
 * ordinary id, a derived successor id (`~`), or an imported startup-queue id (`legacy:<delivery id>`). */
export function isOperationIdParam(value: unknown): value is string {
  return typeof value === 'string' && /^(legacy:)?[A-Za-z0-9~-]{8,96}$/.test(value);
}

export function sendOriginHoldResponse(res: Response, error: TelegramOriginHoldError): void {
  if (error instanceof OriginSendPolicyRefusal) {
    res.status(error.decision.status).json({ ...error.decision.body, operationId: error.operationId, retryable: false });
    return;
  }
  // A generic 5xx would ask existing callers to submit a new logical operation,
  // including after an uncertain external acceptance. Only the outbox may retry.
  const delivered = error.outcome === 'accepted-unrecorded';
  res.status(409).json({ error: 'telegram-origin-held', reason: error.reason,
    outcome: error.outcome, operationId: error.operationId, retryable: false,
    // Telegram accepted it: the caller must not resend (held-reply outcome lookup).
    ...(delivered ? { delivered: true, messageId: error.delivered?.messageId ?? null, fallbackRecorded: error.delivered?.fallbackRecorded ?? false } : {}),
    ...(error.operationId ? { checkOutcome: `/telegram/origins/operations/${error.operationId}/outcome` } : {}),
    // S2251 — it rests and goes out by itself: no failure, nothing to resend.
    ...(error.goesOutAt ? { goesOutAt: new Date(error.goesOutAt).toISOString() } : {}),
    ...(error.custody ? { custody: error.custody } : {}) });
}
export function mountTelegramOriginRoutes(router: Router, deps: {
  runtime: () => TelegramOriginRuntime | null | undefined;
  verifyOperator: (proof: string | undefined, req: Request) => boolean;
  setupGreeting?: () => { send: (text: string) => Promise<{ messageId: number }> } | null;
  /** native-conversation-base §3a item 6 — the conversation's own read check (`deviceMayUse`, `read`). */
  mayReadConversation?: (req: Request, ref: string) => boolean;
}): void {
  const operator = (req: Request, res: Response): boolean => {
    if (deps.verifyOperator(req.get('X-Instar-Operator-Session'), req)) return true;
    res.status(403).json({ error: 'operator-audit-scope-required' }); return false;
  };
  router.post('/telegram/origins/native-hook/challenge', (req, res) => {
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) { res.sendStatus(403); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.sendStatus(503); return; }
    const body = req.body ?? {}, token = req.get('X-Instar-Origin-Session') ?? '';
    if (Object.keys(body).some(key => !['nativeSessionId', 'guardDigest'].includes(key)) ||
      typeof body.nativeSessionId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(body.nativeSessionId) ||
      body.guardDigest !== originToolGuardDigest()) { res.sendStatus(400); return; }
    const verified = runtime.sessions.verify(token);
    if (!verified.ok || !['claude-code', 'codex-cli'].includes(verified.binding.harnessId)) { res.sendStatus(403); return; }
    const observed = runtime.observer.get(verified.binding.sessionId);
    if (!observed || observed.nativeSessionId !== body.nativeSessionId || observed.sessionIncarnation !== verified.binding.sessionIncarnation) {
      res.status(409).json({ error: 'native-session-binding-unavailable' }); return;
    }
    const proof = runtime.observer.getNativeHookProof(verified.binding.sessionId);
    if (proof && runtime.sessions.verifyNativeHookProof(verified.binding.sessionId, proof, body.guardDigest)) {
      // Avoid injecting the same internal marker into every tool turn. A stale
      // observer, replaced incarnation, expired challenge or changed digest
      // requests a fresh native observation again.
      res.sendStatus(204); return;
    }
    const challenge = runtime.sessions.challengeNativeHook(token, body.nativeSessionId, body.guardDigest);
    if (!challenge) { res.sendStatus(403); return; }
    if (!runtime.sessions.claimNativeHookHandout(verified.binding.sessionId)) { res.sendStatus(204); return; }
    res.json(challenge);
  });
  router.post('/telegram/setup/greeting', async (req, res) => {
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) { res.sendStatus(403); return; }
    const runtime = deps.runtime(), sender = deps.setupGreeting?.();
    if (!runtime || !sender) { res.status(503).json({ error: 'setup-origin-not-ready' }); return; }
    let text: string;
    try { text = renderOriginSetupGreeting(req.body); }
    catch { res.status(400).json({ error: 'invalid-setup-greeting' }); return; }
    try {
      runtime.service.registerAutomationProducer('setup-wizard');
      const receipt = await runtime.service.runAsAutomation('setup-wizard', () => sender.send(text));
      res.json(receipt);
    } catch (error) {
      if (error instanceof TelegramOriginHoldError) sendOriginHoldResponse(res, error);
      else res.status(409).json({ error: 'setup-greeting-held', retryable: false });
    }
  });
  router.post('/telegram/browser/:profileId/send', async (req, res) => {
    const runtime = deps.runtime(), browser = runtime?.browsers.get(req.params.profileId);
    if (!runtime || !browser) { res.status(503).json({ error: 'telegram-browser-not-enrolled' }); return; }
    const body = req.body ?? {}, destination = body.destination;
    if (Object.keys(body).some(key => !['text', 'destination', 'messageId', 'metadata'].includes(key)) ||
      (body.metadata !== undefined && (!body.metadata || typeof body.metadata !== 'object' || Array.isArray(body.metadata) ||
        Object.keys(body.metadata).some(key => !['toneAdvisoryAck', 'toneAdvisoryAckReason', 'toneAdvisoryDecisionRef', 'toneAdvisoryComplied'].includes(key)))) ||
      typeof body.text !== 'string' || Buffer.byteLength(body.text) > 256 * 1024 || !destination ||
      !['user', 'chat', 'channel'].includes(destination.kind) || typeof destination.id !== 'string' || !/^[1-9][0-9]*$/.test(destination.id) ||
      Object.keys(destination).some(key => !['kind', 'id', 'topicId'].includes(key)) ||
      (destination.topicId !== undefined && (!Number.isSafeInteger(destination.topicId) || destination.topicId <= 0)) ||
      (body.messageId !== undefined && (!Number.isSafeInteger(body.messageId) || body.messageId <= 0))) {
      res.status(400).json({ error: 'invalid-typed-browser-request' }); return;
    }
    try {
      const result = await runtime.service.runWithSessionToken(req.get('X-Instar-Origin-Session') ?? '', () =>
        runtime.service.runWithSendPolicyInput(body.text, body.metadata, async () => {
        const peer = await browser.resolvePeer(destination);
        return browser.executor.send({ text: body.text, destination, peer,
          ...(body.messageId === undefined ? {} : { messageId: body.messageId }) });
      }));
      res.json(result);
    } catch (error) {
      if (error instanceof QuietRecordedError) { res.json({ ok: true, ...error.receipt }); return; }
      if (error instanceof TelegramOriginHoldError) sendOriginHoldResponse(res, error);
      else res.status(409).json({ error: 'telegram-browser-held', reason: 'browser-preparation-or-recording-unavailable', retryable: false });
    }
  });
  router.get('/telegram/browser/:profileId/snapshot', async (req, res) => {
    const runtime = deps.runtime(), browser = runtime?.browsers.get(req.params.profileId);
    if (!runtime || !browser) { res.status(503).json({ error: 'telegram-browser-not-enrolled' }); return; }
    try {
      const result = await runtime.service.runWithSessionToken(req.get('X-Instar-Origin-Session') ?? '', () => browser.executor.broker.readSnapshot());
      res.json(result);
    } catch (error) {
      // Server-side diagnosis only; the response body stays the fixed hold code.
      const name = error instanceof Error ? error.constructor.name : typeof error;
      const message = error instanceof Error ? error.message : String(error);
      // One string: the server's console wrapper prints an object argument as [object Object].
      console.warn(`[telegram-origin] browser snapshot unavailable: profile=${req.params.profileId} class=${name} message=${message.slice(0, 200)}`);
      res.status(409).json({ error: 'telegram-browser-snapshot-unavailable' });
    }
  });
  router.get('/telegram/origins/status', async (req, res) => {
    if (!operator(req, res)) return;
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable' }); return; }
    if (req.query.scope === 'pool') {
      try {
        if (!runtime.poolAudit) throw new Error('origin-pool-unavailable');
        res.json({ metrics: await runtime.poolAudit.metricsForOperator() });
      } catch { res.status(503).json({ error: 'origin-pool-metrics-unavailable', coverage: 'unknown' }); }
      return;
    }
    if (req.query.scope !== undefined && req.query.scope !== 'local') { res.status(400).json({ error: 'invalid-origin-scope' }); return; }
    try {
      // §9 (standby-durable-forward-without-token): other machines' token-less holds past the deadline.
      const { peerHeldDebtSummary } = await import('../messaging/telegram-origin/TokenlessHeldDebt.js');
      res.json({ ...(await runtime.status()), peerHeldDebt: peerHeldDebtSummary(6 * 60 * 60_000) });
    }
    catch { res.status(503).json({ error: 'origin-status-unavailable', coverage: 'unknown' }); }
  });
  router.post('/telegram/origins/diagnose', async (req, res) => {
    // Lifeline handoff, still under the server's ordinary agent authentication.
    // No origin contents or existence result are disclosed through this port.
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) { res.sendStatus(403); return; }
    const { originId, reason } = req.body ?? {};
    if (typeof originId !== 'string' || !/^[a-f0-9-]{36}$/.test(originId) ||
      !['transport-acceptance-unknown', 'response-without-correlated-receipt'].includes(reason)) { res.sendStatus(400); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.sendStatus(503); return; }
    try {
      if (await runtime.store.getOrigin(originId)) runtime.service.requestDiagnosis(originId, reason);
      res.status(202).json({ accepted: true });
    } catch { res.sendStatus(503); }
  });
  router.get('/telegram/origins', async (req, res) => {
    if (!operator(req, res)) return;
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable' }); return; }
    // Pool federation requires its own authorized snapshot; never label a local
    // page as the whole pool or silently ignore an unsupported scope.
    if (req.query.scope !== undefined && req.query.scope !== 'local' && (req.query.scope !== 'pool' || !runtime.poolAudit)) {
      res.status(503).json({ error: 'origin-pool-snapshot-unavailable', coverage: 'incomplete' }); return;
    }
    const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) { res.status(400).json({ error: 'invalid-limit' }); return; }
    if (req.query.cursor !== undefined && typeof req.query.cursor !== 'string') { res.status(400).json({ error: 'invalid-cursor' }); return; }
    const query: import('../messaging/telegram-origin/StoreTypes.js').OriginListQuery = { limit, cursor: req.query.cursor as string | undefined };
    // The pool merges its machines from the oldest on, so newest first is this machine's own list only.
    if (req.query.order !== undefined && (req.query.order !== 'newest' || req.query.scope === 'pool')) { res.status(400).json({ error: 'invalid-order' }); return; }
    if (req.query.order === 'newest') query.order = 'newest';
    for (const key of ['machineId', 'originId', 'transport', 'accountId', 'chatId', 'topicId', 'messageId'] as const) {
      const value = req.query[key];
      if (value === undefined) continue;
      if (typeof value !== 'string' || !value || value.length > 256) { res.status(400).json({ error: `invalid-${key}` }); return; }
      query[key] = value;
    }
    try {
      const page = req.query.scope === 'pool' ? await runtime.poolAudit!.listForOperator(query) : await runtime.store.listOrigins(query);
      res.json({ ...page, records: page.records.map(row => runtime.auditVerification(row)) });
    }
    catch { res.status(503).json({ error: 'origin-audit-unavailable', coverage: 'unknown' }); }
  });
  // "Did my held reply arrive?" by operation id. Ordinary API auth only (a
  // session holds no operator proof); answers delivery state and Telegram
  // message ids, never message content.
  router.get('/telegram/origins/operations/:operationId/outcome', async (req, res) => {
    const operationId = req.params.operationId;
    // `~` admits derived successor ids (`<root>~r<hop>-<plan8>`, standby-durable-forward-without-token §2);
    // `legacy:` admits imported startup-queue ids (held-and-startup-parked-send-release §5).
    if (!isOperationIdParam(operationId)) { res.status(400).json({ error: 'invalid-operation-id' }); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable', operationId, outcome: 'unknown', safeToResend: false }); return; }
    const answer = await operationOutcome(runtime, operationId, req.app.locals.stateDir);
    res.status(answer.status).json(answer.body);
  });
  // The same question by the sender's own delivery number, for a reply whose connection ended before the
  // server could name an operation. Reads only. The number is bound to the session that sent the reply, so
  // the credential of another session finds nothing.
  router.get('/telegram/origins/deliveries/:deliveryId/outcome', async (req, res) => {
    const deliveryId = req.params.deliveryId;
    if (!isReplyDeliveryId(deliveryId)) { res.status(400).json({ error: 'invalid-delivery-id' }); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable', deliveryId, outcome: 'unknown', safeToResend: false }); return; }
    try {
      const answers: ReplyMessageOutcome[] = [];
      let newestAt = 0;
      // A reply's next message is made only after the one before was recorded and refused, so the first missing number is the end.
      for (let nth = 0; ; nth++) {
        const operationId = runtime.service.replyOperationId(req.get('X-Instar-Origin-Session') ?? '', deliveryId, nth);
        const row = await runtime.store.getOperation(operationId);
        if (!row) break;
        newestAt = Math.max(newestAt, row.record.createdAt);
        const answer = await operationOutcome(runtime, operationId, req.app.locals.stateDir);
        answers.push(answer.body as unknown as ReplyMessageOutcome);
      }
      const answer = replyOutcome(answers, newestAt, Date.now());
      res.status(answer.outcome === 'unknown' && !answers.length ? 404 : 200).json({ deliveryId, ...answer });
    } catch (error) {
      if (error instanceof TelegramOriginHoldError) { res.status(403).json({ error: 'origin-session-unverified', reason: error.reason, deliveryId, outcome: 'unknown', safeToResend: false }); return; }
      // @silent-fallback-ok — not silent: answers 503 with outcome unknown and "do not resend"
      res.status(503).json(storageErrorResponse({ error: 'origin-store-unavailable', deliveryId, outcome: 'unknown', safeToResend: false,
        detail: 'The delivery record cannot be read right now. Do not resend; ask again in a minute.' }, req.app.locals.stateDir));
    }
  });
  async function operationOutcome(runtime: TelegramOriginRuntime, operationId: string, stateDir: string): Promise<{ status: number; body: Record<string, unknown> }> {
    let captured: import('../messaging/telegram-origin/OriginUnrecordedReceipts.js').UnrecordedReceiptEntry[] = [];
    try { captured = runtime.unrecordedReceipts?.forOperation(operationId) ?? []; } catch { /* @silent-fallback-ok — the fallback file is unreadable; the store answers alone and the verdict degrades to unknown, never to not-delivered */ }
    // native-conversation-base §3b — answer locally when the local row is enough,
    // otherwise ask the execution owner (and the author) over the signed
    // `receipt` verb, inside one 4 s deadline. Absence is never non-delivery.
    try {
      const answer = await readOperationOutcome({ selfMachineId: runtime.options.identity.originMachineId,
        getOperation: id => runtime.store.getOperation(id),
        unrecorded: id => id === operationId ? captured : runtime.unrecordedReceipts?.forOperation(id) ?? [],
        reader: runtime.ownerReader }, operationId);
      return { status: answer.status, body: answer.body };
    } catch {
      // @silent-fallback-ok — not silent: answers 503 origin-store-unavailable (or delivered from the fallback record)
      const verdict = classifyOperationOutcome(operationId, null, captured);
      if (verdict.outcome === 'delivered') return { status: 200, body: { ...verdict, storeAvailable: false } };
      return { status: 503, body: storageErrorResponse({ error: 'origin-store-unavailable', operationId, outcome: 'unknown', safeToResend: false,
        detail: 'The delivery record cannot be read right now. Do not resend; ask again in a minute.' }, stateDir) };
    }
  }
  // S2251 — the session takes back an update that still rests on THIS machine. Agent API token only.
  // Too late (it is being sent, or was sent) changes nothing and says so.
  router.post('/telegram/origins/operations/:operationId/withdraw', async (req, res) => {
    const operationId = req.params.operationId;
    if (!isOperationIdParam(operationId)) { res.status(400).json({ error: 'invalid-operation-id' }); return; }
    if (principalOf(req).kind !== 'token' || devicePersonOf(req) !== null) { res.status(403).json({ error: 'device-token-refused' }); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable', operationId }); return; }
    try {
      if (await runtime.store.withdrawResting({ operationId })) { res.json({ withdrawn: true, operationId }); return; }
      const audit = await runtime.store.getOperation(operationId);
      if (!audit) { res.status(404).json({ error: 'unknown-operation', operationId, detail: 'This machine holds no such message. A waiting update lives on the machine that wrote it.' }); return; }
      res.status(409).json({ withdrawn: false, operationId, detail: 'It no longer waits, so nothing was changed.', outcome: classifyOperationOutcome(operationId, audit, []) });
    } catch {
      res.status(503).json(storageErrorResponse({ error: 'origin-store-unavailable', operationId }, req.app.locals.stateDir));
    }
  });
  // held-and-startup-parked-send-release §5 — retire ONE held or startup-parked reply on THIS
  // machine by operation id, so it is never sent. Agent API token only (a device token is refused);
  // the agent is the operator's interface. Only ever stops a send; every success writes an audit row.
  router.post('/telegram/origins/operations/:operationId/retire', async (req, res) => {
    const operationId = req.params.operationId;
    if (!isOperationIdParam(operationId)) { res.status(400).json({ error: 'invalid-operation-id' }); return; }
    if (principalOf(req).kind !== 'token' || devicePersonOf(req) !== null) { res.status(403).json({ error: 'device-token-refused' }); return; }
    const body = (req.body ?? {}) as { note?: unknown; supersededBy?: unknown };
    if (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > 500)) { res.status(400).json({ error: 'invalid-note', detail: 'note must be a string of at most 500 characters' }); return; }
    if (body.supersededBy !== undefined && !isOperationIdParam(body.supersededBy)) { res.status(400).json({ error: 'invalid-superseded-by' }); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable', operationId }); return; }
    let actor = 'api-token';
    const token = req.get('X-Instar-Origin-Session');
    if (token) {
      try { const verified = runtime.sessions.verify(token); if (verified.ok) actor = `session:${verified.binding.sessionId}`; }
      catch { /* @silent-fallback-ok — an unverifiable session header is recorded as the plain API token, never as a session */ }
    }
    try {
      const result = await runtime.retireHeld({ operationId, actor, note: typeof body.note === 'string' ? body.note : null,
        supersededBy: typeof body.supersededBy === 'string' ? body.supersededBy : null });
      if (result.retired) {
        const audit = await runtime.store.getOperation(operationId).catch(() => null);
        res.json({ retired: true, operationId, actor, outcome: classifyOperationOutcome(operationId, audit, []) });
        return;
      }
      if (result.refusal === 'unknown-operation') { res.status(404).json({ error: 'unknown-operation', operationId, detail: 'This machine holds no such reply. A held reply lives on the machine that wrote it.' }); return; }
      if (result.refusal === 'recovery-busy') { res.status(503).json({ error: 'recovery-busy', operationId, retryable: true }); return; }
      const detail = result.refusal === 'uncertain' ? 'An earlier attempt may have reached Telegram (or the sending machine may still deliver it); it cannot be retired from here.'
        : result.refusal === 'in-flight' ? 'It may be in the middle of being sent right now; nothing was changed.'
        : result.refusal === 'already-retired' ? 'It was already retired.' : 'It is not a held or startup-parked reply.';
      res.status(409).json({ retired: false, operationId, refusal: result.refusal, detail });
    } catch {
      res.status(503).json(storageErrorResponse({ error: 'origin-store-unavailable', operationId }, req.app.locals.stateDir));
    }
  });
  // native-conversation-base §3a item 6 — the authored text of a reply this machine
  // wrote, for its session after a hand-back. API token only: a device token is
  // refused here whatever the allowlist says, and the caller must pass the same
  // conversation check the topic's history read applies. Any refusal of a known id
  // reads exactly like an unknown one.
  router.get('/telegram/origins/operations/:operationId/text', async (req, res) => {
    const operationId = req.params.operationId;
    // `~` admits derived successor ids, as the outcome route does (fb-b7abf24e-6cb); `legacy:` imported ids.
    if (!isOperationIdParam(operationId)) { res.status(400).json({ error: 'invalid-operation-id' }); return; }
    if (principalOf(req).kind !== 'token' || devicePersonOf(req) !== null) { res.status(403).json({ error: 'device-token-refused' }); return; }
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable', operationId }); return; }
    const unknown = () => res.status(404).json({ error: 'unknown-operation', operationId });
    try {
      const audit = await runtime.store.getOperation(operationId);
      if (!audit) { unknown(); return; }
      const record = JSON.parse(audit.record.envelopeJson) as import('../messaging/telegram-origin/types.js').TelegramOriginRecord;
      const self = runtime.options.identity.originMachineId;
      // held-and-startup-parked-send-release §4 — an imported startup-queue reply attributed to a
      // session, imported by this machine, is its author's text too.
      const authoredHere = record.producerKind === 'session' && record.originMachineId === self
        || record.producerKind === 'imported-legacy' && record.importedByMachineId === self;
      // An imported reply this machine took from its own queue is readable even with no attributed
      // session: the agent needs it to act on the operator's "send it" (§4). Same token-only and
      // conversation-read checks.
      if (!authoredHere || (!record.sessionId && record.producerKind !== 'imported-legacy')) { unknown(); return; }
      const topicId = record.destination.topicId;
      if (topicId === null || (deps.mayReadConversation && !deps.mayReadConversation(req, `telegram:${topicId}`))) { unknown(); return; }
      if (!audit.operation) { res.status(410).json({ error: 'gone', operationId, detail: 'The reply text was removed with the record after its retention window.' }); return; }
      const held = audit.operation.holdDetail?.text;
      if (typeof held === 'string') { res.json({ operationId, source: 'hold-detail', text: held }); return; }
      const child = audit.children[0] ? await runtime.store.getChild(audit.children[0].childId) : null;
      let sealed: unknown = null;
      try { sealed = (JSON.parse(child?.materializations[0]?.requestJson ?? 'null') as { policy?: { text?: unknown } } | null)?.policy?.text; } catch { sealed = null; } // @silent-fallback-ok — not silent: an unreadable sealed body answers 410 gone below
      if (typeof sealed === 'string') { res.json({ operationId, source: 'sealed-policy-input', text: sealed }); return; }
      res.status(410).json({ error: 'gone', operationId, detail: 'The reply text is no longer stored on this machine.' });
    } catch {
      res.status(503).json(storageErrorResponse({ error: 'origin-store-unavailable', operationId }, req.app.locals.stateDir));
    }
  });
  router.get('/telegram/origins/:originId', async (req, res) => {
    if (!operator(req, res)) return;
    const runtime = deps.runtime();
    if (!runtime) { res.status(503).json({ error: 'origin-runtime-unavailable' }); return; }
    try {
      if (req.query.scope === 'pool') {
        if (!runtime.poolAudit) { res.status(503).json({ error: 'origin-pool-snapshot-unavailable', coverage: 'incomplete' }); return; }
        const page = await runtime.poolAudit.listForOperator({ originId: req.params.originId, limit: 1 });
        const record = page.records[0] ? runtime.auditVerification(page.records[0]) : null;
        res.status(record ? 200 : page.coverage === 'complete' ? 404 : 503).json({ record, coverage: page.coverage,
          unavailableShards: page.unavailableShards, conflictingOrigins: page.conflictingOrigins, snapshotAt: page.snapshotAt });
        return;
      }
      if (req.query.scope !== undefined && req.query.scope !== 'local') { res.status(400).json({ error: 'invalid-audit-scope' }); return; }
      const record = await runtime.store.getOrigin(req.params.originId);
      if (!record) { res.status(404).json({ error: 'origin-not-found' }); return; }
      res.json(runtime.auditVerification(record));
    } catch { res.status(503).json({ error: 'origin-audit-unavailable', coverage: 'unknown' }); }
  });
  router.use('/telegram/reply/:topicId', async (req, res, next) => {
    const runtime = deps.runtime();
    if (!runtime || req.method !== 'POST') { next(); return; }
    try {
      const automationToken = req.get('X-Instar-Origin-Automation');
      if (automationToken) {
        if (req.get('X-Instar-Origin-Session')) throw new TelegramOriginHoldError('conflicting-origin-credentials');
        runtime.service.runWithAutomationReply(automationToken, Number(req.params.topicId), req.body, () => {
          if (typeof req.body?.text === 'string') runtime.service.runWithSendPolicyInput(req.body.text, req.body.metadata, next);
          else next();
        });
        return;
      }
      const deliveryId = req.get('X-Instar-DeliveryId');
      await runtime.service.runWithSessionToken(req.get('X-Instar-Origin-Session') ?? '', async () => {
        if (typeof req.body?.text === 'string') runtime.service.runWithSendPolicyInput(req.body.text, req.body.metadata, next);
        else next();
      }, isReplyDeliveryId(deliveryId) ? deliveryId : undefined);
    } catch (error) {
      if (error instanceof TelegramOriginHoldError) sendOriginHoldResponse(res, error);
      else res.status(409).json({ error: 'telegram-origin-held', reason: 'origin-session-unavailable', retryable: false });
    }
  });
  // Typed Telegram test groups (docs/specs/telegram-test-groups.md). Same session
  // credential as send; the TelegramTestGroups instance holds every other gate.
  const testGroupsFor = async (req: Request, res: Response) => {
    const runtime = deps.runtime(), browser = runtime?.browsers.get(String(req.params.profileId));
    if (!runtime || !browser?.testGroups) { res.status(503).json({ error: 'telegram-browser-not-enrolled' }); return null; }
    try {
      const producer = await runtime.service.sessionProducer(req.get('X-Instar-Origin-Session') ?? '');
      return { testGroups: browser.testGroups, producer: { originMachineId: producer.originMachineId, harnessId: producer.harnessId, sessionId: producer.sessionId } };
    } catch (error) {
      // @silent-fallback-ok — not silent: an unverified session is refused with an explicit 409, never served.
      if (error instanceof TelegramOriginHoldError) sendOriginHoldResponse(res, error);
      else res.status(409).json({ error: 'telegram-origin-held', reason: 'session-unverified', retryable: false });
      return null;
    }
  };
  router.get('/telegram/browser/:profileId/test-groups', async (req, res) => {
    const found = await testGroupsFor(req, res); if (!found) return;
    const result = await found.testGroups.list();
    res.status(result.status).json(result.body);
  });
  router.post('/telegram/browser/:profileId/test-groups', async (req, res) => {
    const body = req.body ?? {};
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['title', 'bot'].includes(key))) {
      res.status(400).json({ error: 'invalid-test-group-request' }); return;
    }
    const found = await testGroupsFor(req, res); if (!found) return;
    const result = await found.testGroups.create({ title: body.title, bot: body.bot }, found.producer);
    res.status(result.status).json(result.body);
  });
  router.post('/telegram/browser/:profileId/test-groups/:channelId/delete', async (req, res) => {
    const body = req.body ?? {};
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length) {
      res.status(400).json({ error: 'invalid-test-group-request' }); return;
    }
    const found = await testGroupsFor(req, res); if (!found) return;
    const result = await found.testGroups.delete(String(req.params.channelId), found.producer);
    res.status(result.status).json(result.body);
  });
}
