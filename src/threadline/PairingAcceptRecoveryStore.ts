import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import type { DeferredPairingAccept } from './pairingHandshake.js';

/** Holds only the signed acceptance, never the invite text, secret, or MAC key. */
export class PairingAcceptRecoveryStore {
  private readonly file: string;

  constructor(stateDir: string) {
    this.file = path.join(stateDir, 'threadline', 'deferred-pairing-accepts.json');
  }

  pending(): DeferredPairingAccept[] {
    let source: string;
    try {
      source = fs.readFileSync(this.file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    const records = JSON.parse(source);
    if (!Array.isArray(records) || records.some(record =>
      !record || !/^[a-f0-9]{32}$/.test(record.iid) || !/^[a-f0-9]{32}$/.test(record.inviterFp) ||
      !/^[a-f0-9]{64}$/.test(record.peerKey) || typeof record.peerName !== 'string' ||
      typeof record.exp !== 'string' || !record.body || record.body.iid !== record.iid
    )) throw new Error('Deferred pairing acceptance store is invalid');
    return records;
  }

  save(record: DeferredPairingAccept): void {
    const records = this.pending().filter(row => Date.parse(row.exp) > Date.now());
    if (records.some(row => row.iid === record.iid)) throw new Error('This invite already has a saved acceptance');
    this.write([...records, record]);
  }

  clear(iid: string): void {
    const records = this.pending();
    const remaining = records.filter(row => row.iid !== iid);
    if (remaining.length !== records.length) this.write(remaining);
  }

  private write(records: DeferredPairingAccept[]): void {
    SafeFsExecutor.atomicWriteFileSync(this.file, JSON.stringify(records), {
      mode: 0o600,
      operation: 'PairingAcceptRecoveryStore:write',
    });
  }
}
