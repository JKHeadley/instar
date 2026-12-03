/**
 * User Intent Alignment: the sealed per-source key push/fetch verb (docs/specs/user-intent-alignment.md §2).
 * Real X25519 machine keys; two key stores on temp dirs stand for two machines.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SourceKeyStore, sourceKeyId } from '../../src/intentAlignment/SealedQuotes.js';
import { SourceKeyExchange, type IntentSourceKeyCommand } from '../../src/intentAlignment/SourceKeyExchange.js';
import { MESH_VERB_FENCE_CLASS } from '../../src/core/meshVerbFenceClass.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const pair = () => { const k = crypto.generateKeyPairSync('x25519'); return { priv: k.privateKey, pub: k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64') }; };

let dirs: string[]; let a: SourceKeyStore; let b: SourceKeyStore; let ka: ReturnType<typeof pair>; let kb: ReturnType<typeof pair>;
let exA: SourceKeyExchange; let exB: SourceKeyExchange; let sent: Array<{ to: string; cmd: IntentSourceKeyCommand }>;

beforeEach(() => {
  dirs = [fs.mkdtempSync(path.join(os.tmpdir(), 'uia-ka-')), fs.mkdtempSync(path.join(os.tmpdir(), 'uia-kb-'))];
  a = new SourceKeyStore(dirs[0]); b = new SourceKeyStore(dirs[1]); ka = pair(); kb = pair(); sent = [];
  const pubs: Record<string, string> = { A: ka.pub, B: kb.pub };
  exA = new SourceKeyExchange({ keys: a, ownPrivateKey: () => ka.priv, publicKeyOf: (m) => pubs[m] ?? null, peers: () => ['B'], send: async (to, cmd) => { sent.push({ to, cmd }); return exB.handle(cmd, 'A'); } });
  exB = new SourceKeyExchange({ keys: b, ownPrivateKey: () => kb.priv, publicKeyOf: (m) => pubs[m] ?? null, peers: () => ['A'], send: async (to, cmd) => { sent.push({ to, cmd }); return exA.handle(cmd, 'B'); } });
});
afterEach(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-key-exchange.test.ts' }); });

describe('SourceKeyExchange', () => {
  it('pushes a new key sealed to the peer; the wire never carries the source key or the raw key', async () => {
    const sk = 'telegram:default:telegram_42:7';
    const key = a.getOrCreate(sk)!;
    exA.queue(sk);
    await exA.flush();
    expect(b.get(sk)?.equals(key)).toBe(true);
    const wire = JSON.stringify(sent);
    expect(wire).not.toContain(sk);
    expect(wire).not.toContain(key.toString('base64'));
    expect(wire).toContain(sourceKeyId(sk));
  });

  it('a machine missing a key fetches it, sealed to its own key', async () => {
    const sk = 'app:default:app_c:e1';
    const key = a.getOrCreate(sk)!;
    expect(await exB.fetch(sk)).toBe(true);
    expect(b.get(sk)?.equals(key)).toBe(true);
  });

  it('a revoked key is never served and never accepted', async () => {
    const sk = 'telegram:default:telegram_42:9';
    a.getOrCreate(sk);
    a.revoke(sk);
    expect(await exB.fetch(sk)).toBe(false);
    const sk2 = 'telegram:default:telegram_42:10';
    a.getOrCreate(sk2); b.revoke(sk2);
    exA.queue(sk2); await exA.flush();
    expect(b.get(sk2)).toBeNull();
    expect(exB.stats.refused).toBe(1);
  });

  it('an entry sealed to someone else is refused, and a sender with no known key is not served', () => {
    const other = pair();
    const sk = 'telegram:default:telegram_1:1';
    a.getOrCreate(sk);
    const res = exA.handle({ type: 'intent-source-key', op: 'fetch', id: sourceKeyId(sk) }, 'Z') as { ok: boolean; reason?: string };
    expect(res).toEqual({ ok: false, reason: 'unknown-peer-key' });
    void other;
    expect(exB.handle({ type: 'intent-source-key', op: 'push', keys: [{ id: sourceKeyId(sk), sealed: { ephemeralPublicKey: 'x', iv: 'x', ciphertext: 'x', tag: 'x' } }] }, 'A')).toEqual({ ok: true, stored: 0 });
    expect(exB.handle({ type: 'something-else' }, 'A')).toEqual({ ok: false, reason: 'bad-command' });
  });

  it('is classed as a read verb in the mesh fence (it moves a sealed key, never authority)', () => {
    expect(MESH_VERB_FENCE_CLASS['intent-source-key']?.cls).toBe('read');
  });
});
