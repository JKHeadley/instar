/**
 * Instar Documents — rows of a machine identity that is on no list any more (instar-document-viewer §5.1).
 *
 * A computer that gave up its identity and took a new one leaves finished rows behind. Machines that took them in at
 * the time keep them; one that joins later has no key to check them with. So two listed machines each vouch, from what
 * they took in themselves, for the same finished range: its key, how many rows, and the hash of the last one. One
 * statement alone, two of the same machine or two that differ count for nothing, and an agreed range never grows. Its
 * rows are taken in one by one, each only while two listed machines still vouch and only as it was checked.
 *
 * For document rows only: it gives no key for a sign-in, a new row or a phone, and lists no machine.
 */
import { canonicalJson } from './chain.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import fs from 'node:fs';
import { verifyMachineSignature, type MachineKeyLookup, type MachineSignature, type MachineSigner } from '../core/machineSignatureVerify.js';

export interface FormerRange { agent: string; origin: string; incarnation: string; publicKey: string; lastSeq: number; lastHash: string }
export interface FormerStatement extends FormerRange { witness: MachineSignature }
/** `active`: a listed machine. `missing`: on no list and never revoked. Everything else, also a list that cannot be read, is `other`. */
export type MachineStanding = (machineId: string) => 'active' | 'missing' | 'other';

const MAX_WITNESSES = 8;
/** More than any real installation has; a longer list is refused whole, or a contradiction at its end would go unheard. */
const MAX_STATEMENTS = 5_000;
const rangeOf = ({ agent, origin, incarnation, publicKey, lastSeq, lastHash }: FormerRange): FormerRange => ({ agent, origin, incarnation, publicKey, lastSeq, lastHash });
const payloadOf = (r: FormerRange): string => `instar-doc-former-origin-v1\n${canonicalJson(rangeOf(r))}`;
const streamOfRange = (r: FormerRange): string => `${r.origin}/${r.incarnation}`;
/** One statement per machine, all about the range of the first. */
const voices = (all: FormerStatement[]): FormerStatement[] => [...new Map(all.filter((s) => payloadOf(s) === payloadOf(all[0])).map((s) => [s.witness.machineId, s])).values()];
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

function wellFormed(input: unknown): input is FormerStatement {
  const s = input as Partial<FormerStatement> | null;
  return !!s && typeof s === 'object' && text(s.agent, 200) && text(s.origin, 100) && text(s.incarnation, 100) && text(s.publicKey, 1000)
    && Number.isSafeInteger(s.lastSeq) && s.lastSeq! >= 1 && text(s.lastHash, 64) && /^[0-9a-f]{64}$/.test(s.lastHash)
    && !!s.witness && text(s.witness.machineId, 100) && text(s.witness.signerKeyHash, 100) && text(s.witness.sig, 200);
}

interface Agreed { statements: FormerStatement[]; /** The hash of every row, 1 to the last, once all were here and matched. */ rows: string[] | null }

/** What machines say about former identities, in `former-origins.json`: agreed ranges, and statements that do not agree yet. */
export class FormerOrigins {
  /** Agreed on by two machines: the range stands still from then on. */
  private agreed = new Map<string, Agreed>();
  /** The last statement of each machine about a range that is not agreed on. Kept over a restart, or a known contradiction would be forgotten. */
  private open = new Map<string, Map<string, FormerStatement>>();
  /** The file is there and cannot be read: nothing is agreed on anew, or a range could grow. */
  private broken = false;

  constructor(private readonly file: string, private readonly opts: { agent: string; standing: MachineStanding; keyLookup: MachineKeyLookup }) {
    if (!fs.existsSync(file)) return;
    try {
      const { agreed, open } = JSON.parse(fs.readFileSync(file, 'utf8')) as { agreed: Agreed[]; open: FormerStatement[] };
      if (![...agreed.flatMap((a) => a.statements), ...open].every(wellFormed)) throw new Error('unknown form');
      for (const a of agreed) this.agreed.set(streamOfRange(a.statements[0]), { statements: voices(a.statements), rows: a.rows?.length === a.statements[0].lastSeq ? a.rows : null });
      for (const s of open) this.say(s);
    } catch { this.broken = true; this.agreed.clear(); this.open.clear(); } // @silent-fallback-ok — the rows go on waiting, and GET /docs/health counts them
  }

  /** A statement that counts today: both machines stand where they have to, and the signature is right. */
  private counts(s: FormerStatement): boolean {
    return s.agent === this.opts.agent && s.witness.machineId !== s.origin
      && this.opts.standing(s.origin) === 'missing' && this.opts.standing(s.witness.machineId) === 'active'
      && verifyMachineSignature(this.opts.keyLookup, s.witness, payloadOf(s), Date.now()) === 'ok';
  }

  /** Notes one machine's word on a range that is not agreed on. An older page never takes a machine back behind what it said. */
  private say(s: FormerStatement): boolean {
    const stream = streamOfRange(s);
    const all = this.open.get(stream) ?? new Map<string, FormerStatement>();
    const before = all.get(s.witness.machineId);
    if (before && (before.lastSeq > s.lastSeq || payloadOf(before) === payloadOf(s))) return false;
    all.set(s.witness.machineId, s);
    this.open.set(stream, all);
    return true;
  }

  /** Statements from a peer or of this machine itself. All of them are heard before anything is agreed on. */
  take(input: unknown): void {
    if (this.broken || !Array.isArray(input) || input.length > MAX_STATEMENTS) return;
    let changed = false;
    for (const s of input) {
      if (!wellFormed(s) || !this.counts(s)) continue;
      const known = this.agreed.get(streamOfRange(s));
      if (!known) { changed = this.say(s) || changed; continue; }
      if (payloadOf(known.statements[0]) !== payloadOf(s) || known.statements.length >= MAX_WITNESSES || known.statements.some((w) => w.witness.machineId === s.witness.machineId)) continue;
      known.statements.push(s);
      changed = true;
    }
    for (const [stream, all] of this.open) {
      const standing = [...all.values()].filter((w) => this.counts(w));
      if (standing.length < 2 || new Set(standing.map(payloadOf)).size !== 1) continue;
      this.agreed.set(stream, { statements: standing, rows: null });
      this.open.delete(stream);
      changed = true;
    }
    if (changed) this.save();
  }

  /** The agreed range of a stream whose origin is still on no list, and the hashes of its rows once they were checked. */
  range(stream: string): (FormerRange & { rows: string[] | null }) | null {
    const a = this.agreed.get(stream);
    return a && this.opts.standing(a.statements[0].origin) === 'missing' ? { ...rangeOf(a.statements[0]), rows: a.rows } : null;
  }

  /** Two listed machines still vouch at this moment. Asked for each row that is taken in. */
  vouched(stream: string): boolean {
    return voices(this.agreed.get(stream)?.statements ?? []).filter((s) => this.counts(s)).length >= 2;
  }

  /** Agreed ranges whose rows are not checked yet. */
  unchecked(): FormerRange[] {
    return [...this.agreed].filter(([stream, a]) => !a.rows && this.vouched(stream)).map(([, a]) => rangeOf(a.statements[0]));
  }

  markChecked(stream: string, rows: string[]): void {
    const a = this.agreed.get(stream);
    if (!a) return;
    a.rows = rows;
    this.save();
  }

  /** What this machine tells its peers: its own word on what it took in itself, and what others said about agreed ranges. */
  statements(own: Array<Omit<FormerRange, 'agent'>>, signer: MachineSigner | null): FormerStatement[] {
    if (signer) this.take(own.map((r) => { const range = { ...r, agent: this.opts.agent }; return { ...range, witness: signer.sign(payloadOf(range)) }; }));
    const self = signer?.machineId();
    const mine = [...this.open.values()].flatMap((m) => [...m.values()].filter((s) => s.witness.machineId === self));
    return [...[...this.agreed.values()].flatMap((a) => a.statements), ...mine];
  }

  private save(): void {
    const open = [...this.open.values()].flatMap((m) => [...m.values()]);
    SafeFsExecutor.atomicWriteJsonSync(this.file, { agreed: [...this.agreed.values()], open }, { operation: 'documents.former-origins', mode: 0o600 });
  }
}
