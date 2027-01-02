/**
 * Two machines, the real signed and encrypted wire between them: the leader fetches a person's message, sends its
 * copy, and is shut down before (or after) it answers. The other one leads: it gives the message in once (or never).
 */
import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { createMachineRoutes } from '../../src/server/machineRoutes.js';
import { NonceStore } from '../../src/core/NonceStore.js';
import { encryptForSync, decryptFromSync } from '../../src/core/SecretStore.js';
import { HttpLiveTailTransport } from '../../src/core/HttpLiveTailTransport.js';
import { LiveTailSource } from '../../src/core/LiveTailSource.js';
import { LiveTailBuffer } from '../../src/core/LiveTailBuffer.js';
import { peopleFirst, RECENT_PERSON_MS } from '../../src/core/StaleOwnerReleaseEngine.js';
import { formatTailRow, readTailRows, takeOverUnanswered, tailAsHistory, personMessageInTail, MAX_TAIL_AGE_MS, type TailEntry } from '../../src/core/leaderTail.js';
import { crossMachineReplyEvidence, ownerChangedSince } from '../../src/core/ForwardedTopicContext.js';
import { MessageProcessingLedger } from '../../src/messaging/MessageProcessingLedger.js';
import { recoverStuckMessages } from '../../src/messaging/stuckMessageRecovery.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OLD = 'm_old_leader', NEW = 'm_new_leader', TOPIC = '4242';
const pem = () => {
  const k = crypto.generateKeyPairSync('ed25519');
  return { pub: k.publicKey.export({ type: 'spki', format: 'pem' }).toString(), priv: k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
};
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

describe('the leader goes away between a message and its answer', () => {
  const cleanup: Array<() => void> = [];
  afterEach(() => { for (const f of cleanup.splice(0).reverse()) f(); });

  /** The surviving machine: the real route on a real port, wired as in server.ts. */
  async function pair() {
    const keys: Record<string, ReturnType<typeof pem>> = { [OLD]: pem(), [NEW]: pem() };
    const box = crypto.generateKeyPairSync('x25519');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-leader-'));
    const nonceStore = new NonceStore(path.join(dir, 'nonces'));
    const securityLog = { append() {} } as never;
    const identityManager = {
      isMachineActive: () => true, baseDir: dir, getMachineUrl: () => null,
      loadRegistry: () => ({ machines: { [OLD]: { status: 'active' }, [NEW]: { status: 'active' } } }),
      getSigningPublicKeyPem: (id: string) => keys[id]?.pub ?? null,
    } as never;
    const buffer = new LiveTailBuffer({ outOfOrderTimeoutMs: 60_000, maxBytesPerTopic: 256 * 1024 });
    const app = express();
    app.use(express.json());
    app.use(createMachineRoutes({
      identityManager, heartbeatManager: {} as never, securityLog,
      authDeps: { identityManager, nonceStore, securityLog, localMachineId: NEW },
      stateDir: dir, localMachineId: NEW, localSigningKeyPem: keys[NEW]!.priv,
      onLiveTailReceived: (flush: { topic: string; seq: number; enc: unknown }, from: string) => {
        const { content } = decryptFromSync(flush.enc as never, box.privateKey) as { content: string };
        return buffer.applyFlush({ topic: flush.topic, seq: flush.seq, content, from });
      },
    } as never));
    const server = await new Promise<Server>(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
    cleanup.push(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'new-leader-unanswered-message:cleanup' }); }, () => { nonceStore.destroy?.(); }, () => { server.close(); });

    /** The old leader's sending side; a second call is the same machine after a restart. */
    const leader = (log: TailEntry[]) => new LiveTailSource({
      getTopicContent: () => log.map(formatTailRow).join(''), activeTopics: () => [TOPIC],
      transport: new HttpLiveTailTransport({
        selfMachineId: OLD, signingKeyPem: keys[OLD]!.priv,
        peers: () => [{ machineId: NEW, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, encryptionPublicKey: box.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), publicKeyPem: keys[NEW]!.pub }],
        encryptFor: (content, key) => encryptForSync({ content }, key),
      }),
    });

    const ledger = MessageProcessingLedger.openMemory();
    cleanup.push(() => ledger.close());
    const given: string[] = [];
    const placed = [{ ts: at(600), data: { owner: OLD } }];
    /** A recovery pass of the new leader, in the order of server.ts. */
    const pass = () => {
      const rowsOf = (topic: string) => readTailRows(buffer.getTail(topic).content);
      takeOverUnanswered({ log: () => {}, ledger, rowsOf, topics: buffer.topicsChangedWithin(MAX_TAIL_AGE_MS), placements: () => ({ entries: placed }) });
      return recoverStuckMessages({
        ledger, holdsLease: () => true, epoch: 2, maxProcessingMs: 5 * 60_000, ownerElsewhereReachable: () => false,
        ownerChangedSince: e => ownerChangedSince(placed, e.processingStartedAt!),
        remoteReplyEvidence: e => crossMachineReplyEvidence(tailAsHistory(rowsOf(TOPIC)), e.receivedAt, [OLD], [], [OLD], true, ownerChangedSince(placed, e.processingStartedAt!)),
        reinject: (_topic, _key, text) => { given.push(text); },
      });
    };
    /** The order in which the conversations of the old leader move. */
    const first = (...keys: string[]) => peopleFirst(keys, k => k,
      () => buffer.topicsChangedWithin(RECENT_PERSON_MS).flatMap(t => personMessageInTail(t, readTailRows(buffer.getTail(t).content), Date.now())), Date.now());
    return { leader, given, pass, first, moves: () => { placed.push({ ts: at(1), data: { owner: NEW } }); } };
  }
  const earlier: TailEntry = { messageId: 1, text: 'before', fromUser: false, timestamp: at(60) };
  const question: TailEntry = { messageId: 2, text: 'please\ndo it', fromUser: true, timestamp: at(8), senderName: 'Ann', telegramUserId: 5 };
  const answer: TailEntry = { messageId: 3, text: 'done', fromUser: false, timestamp: at(7) };

  it('shut down before the answer: the message is given in once, after its conversation moved', async () => {
    const { leader, given, pass, moves } = await pair();
    expect(await leader([earlier]).pushTick()).toBe(1);
    expect(await leader([earlier, question]).pushTick()).toBe(1); // the leader was restarted in between and counts from 1 again
    pass();
    expect(given).toEqual([]); // still the old one's conversation: it may come back and answer
    moves();
    pass(); pass();
    expect(given).toEqual(['please\ndo it']);
  });

  it('and its conversation moves before the others', async () => {
    const { leader, first } = await pair();
    expect(first('11', '12', TOPIC)).toEqual(['11', '12', TOPIC]);
    await leader([earlier, question]).pushTick();
    expect(first('11', '12', TOPIC)).toEqual([TOPIC, '11', '12']);
  });

  it('two messages in a row before the end: one delivery with both, oldest first', async () => {
    const { leader, given, pass, moves } = await pair();
    await leader([earlier, question, { ...question, messageId: 4, text: 'and that too', timestamp: at(7) }]).pushTick();
    moves();
    pass(); pass();
    expect(given).toHaveLength(1);
    expect(given[0]).toMatch(/^\[.+\] please\ndo it\n\[.+\] and that too$/);
  });

  it('shut down after the answer: nothing is given in', async () => {
    const { leader, given, pass, moves } = await pair();
    const log = [earlier, question], source = leader(log);
    await source.pushTick();
    log.push(answer);
    expect(await source.pushTick()).toBe(1);
    moves();
    pass(); pass();
    expect(given).toEqual([]);
  });
});
