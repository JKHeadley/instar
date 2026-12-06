/**
 * The per-source key push/fetch verb (docs/specs/user-intent-alignment.md §2 "Words are sealed").
 *
 * The accepting machine pushes each new source key, sealed to every live peer's current machine encryption key
 * (X25519 + HKDF + AES-256-GCM, the same `encryptForSync` primitive secret sync uses), batched per flush. A machine
 * missing a key fetches it from any peer; the peer answers sealed to the asker's own current key, looked up from its
 * identity record, never from the request. A revoked key is never served or accepted. The wire carries only the
 * key's hash id, never the source key itself.
 *
 * Mesh verb `intent-source-key` (registered-peer class, read fence: it moves a sealed key, never authority).
 */
import type crypto from 'node:crypto';
import { encryptForSync, decryptFromSync, type EncryptedSecretPayload } from '../core/SecretStore.js';
import { sourceKeyId, type SourceKeyStore } from './SealedQuotes.js';

export const INTENT_KEY_VERB = 'intent-source-key';
export const MAX_KEYS_PER_PUSH = 200;

export type IntentSourceKeyCommand =
  | { type: 'intent-source-key'; op: 'push'; keys: Array<{ id: string; sealed: EncryptedSecretPayload }> }
  | { type: 'intent-source-key'; op: 'fetch'; id: string };

export interface KeyExchangeSeams {
  keys: SourceKeyStore;
  /** This machine's X25519 encryption private key. */
  ownPrivateKey: () => crypto.KeyObject | null;
  /** A peer machine's current encryption public key (base64), from its identity record. */
  publicKeyOf: (machineId: string) => string | null;
  /** Live peers (not this machine). */
  peers: () => string[];
  /** Send a command to a peer; resolves with its result body or null on failure. */
  send: (machineId: string, cmd: IntentSourceKeyCommand) => Promise<unknown>;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

const validPayload = (p: unknown): p is EncryptedSecretPayload => {
  if (!p || typeof p !== 'object') return false;
  const x = p as Record<string, unknown>;
  return ['ephemeralPublicKey', 'iv', 'ciphertext', 'tag'].every((k) => typeof x[k] === 'string' && (x[k] as string).length > 0 && (x[k] as string).length < 4096);
};

export class SourceKeyExchange {
  private pending = new Set<string>();
  readonly stats = { pushed: 0, received: 0, refused: 0, served: 0, fetched: 0 };
  constructor(private readonly s: KeyExchangeSeams) {}

  /** A key was created here: queue it for the next batched push. */
  queue(sourceKey: string): void { this.pending.add(sourceKeyId(sourceKey)); }

  /** Push every queued key to every live peer, sealed to each peer's current key. */
  async flush(): Promise<void> {
    if (!this.pending.size) return;
    const ids = [...this.pending].slice(0, MAX_KEYS_PER_PUSH);
    for (const id of ids) this.pending.delete(id);
    for (const peer of this.s.peers()) {
      const pub = this.s.publicKeyOf(peer); if (!pub) continue;
      const keys: Array<{ id: string; sealed: EncryptedSecretPayload }> = [];
      for (const id of ids) { const k = this.s.keys.getById(id); if (k) keys.push({ id, sealed: encryptForSync({ k: k.toString('base64') }, pub) }); }
      if (!keys.length) continue;
      try { await this.s.send(peer, { type: INTENT_KEY_VERB, op: 'push', keys }); this.stats.pushed += keys.length; } catch (e) {
        // A peer that missed a push fetches the key from any machine later.
        this.s.log?.('intent-key-push-failed', { peer, error: (e as Error)?.message });
      }
    }
    if (this.pending.size) await this.flush();
  }

  /** Fetch one key from any peer. */
  async fetch(sourceKey: string): Promise<boolean> {
    const id = sourceKeyId(sourceKey);
    if (this.s.keys.isRevokedId(id)) return false;
    const priv = this.s.ownPrivateKey(); if (!priv) return false;
    for (const peer of this.s.peers()) {
      let res: unknown;
      try { res = await this.s.send(peer, { type: INTENT_KEY_VERB, op: 'fetch', id }); } catch { continue; /* @silent-fallback-ok — try the next peer */ }
      const sealed = (res as { sealed?: unknown })?.sealed;
      if (!validPayload(sealed)) continue;
      try {
        const out = decryptFromSync(sealed, priv) as { k?: string };
        const key = typeof out.k === 'string' ? Buffer.from(out.k, 'base64') : null;
        if (key && this.s.keys.putById(id, key)) { this.stats.fetched++; return true; }
      } catch { continue; /* @silent-fallback-ok — undecryptable: not sealed to our current key */ }
    }
    return false;
  }

  /** The mesh handler (registered-peer class): the authenticated sender is the only principal. */
  handle(cmd: unknown, sender: string): unknown {
    const c = cmd as Partial<IntentSourceKeyCommand> & Record<string, unknown>;
    if (!c || c.type !== INTENT_KEY_VERB) return { ok: false, reason: 'bad-command' };
    if (c.op === 'push') {
      const priv = this.s.ownPrivateKey(); if (!priv) return { ok: false, reason: 'no-identity-key' };
      if (!Array.isArray(c.keys) || c.keys.length > MAX_KEYS_PER_PUSH) return { ok: false, reason: 'bad-command' };
      let stored = 0;
      for (const k of c.keys as unknown[]) {
        const x = k as { id?: unknown; sealed?: unknown };
        if (typeof x?.id !== 'string' || !validPayload(x.sealed)) { this.stats.refused++; continue; }
        if (this.s.keys.isRevokedId(x.id)) { this.stats.refused++; continue; } // never accept a revoked key
        try {
          const out = decryptFromSync(x.sealed, priv) as { k?: string };
          const key = typeof out.k === 'string' ? Buffer.from(out.k, 'base64') : null;
          if (key && this.s.keys.putById(x.id, key)) stored++; else this.stats.refused++;
        } catch { this.stats.refused++; /* @silent-fallback-ok — undecryptable entry refused */ }
      }
      this.stats.received += stored;
      return { ok: true, stored };
    }
    if (c.op === 'fetch') {
      if (typeof c.id !== 'string') return { ok: false, reason: 'bad-command' };
      const key = this.s.keys.getById(c.id); // null for a revoked key: never served
      if (!key) return { ok: false, reason: 'not-held' };
      const pub = this.s.publicKeyOf(sender); if (!pub) return { ok: false, reason: 'unknown-peer-key' };
      this.stats.served++;
      return { ok: true, sealed: encryptForSync({ k: key.toString('base64') }, pub) };
    }
    return { ok: false, reason: 'bad-command' };
  }
}
