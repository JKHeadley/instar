/**
 * Older wishes, judged once (docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.md §3.5a).
 *
 * A new wish is asked at its first mention whether it is meant to last. Notes made before that existed were never
 * asked. This asks them the same two questions, against the original message, a few at a time. Which message a note
 * comes from stands in a file on this machine that holds ids only; without the file nothing happens. A note whose
 * original cannot be shown is left as it is. A judged note keeps its result, so a restart goes on where it stopped.
 */
import fs from 'node:fs';
import readline from 'node:readline';
import { isOwnersOwnWords, type MaybeOwnerWords } from '../core/ownerWords.js';
import { buildDistillPrompt, parseDistillEnvelope, type DistillFn } from './CorrectionCaptureLoop.js';
import { judgeFirstMention, textDigest, type FirstMention, type FirstMentionJudge, type ServedModel } from './correctionFirstMention.js';
import type { CorrectionLedger, CorrectionRecord } from './CorrectionLedger.js';

/** At most this many notes in one run; the gate stores at most five wishes in one of its runs. */
export const OLDER_WISHES_PER_RUN = 5;
/** A note is made within seconds of its message, or later the same day when no model was free. */
const MAX_NOTE_DELAY_MS = 24 * 3_600_000;
/** After this many tries without an answer a note waits for the next start of the server. */
const MAX_TRIES = 3;
/** The second question got no usable answer from the measured model. For a new wish that is a "no"; an older one is asked again instead. */
const NO_ANSWER = new Set(['no-second-answer', 'second-answer-unreadable', 'second-model-not-measured']);

export interface OlderWishDeps {
  /** [{ "id": note, "topicId": n, "messageId": n }], ids only. */
  file: string;
  messageLog: string;
  ledger: CorrectionLedger;
  owner: () => number | undefined;
  distill: DistillFn;
  judge: FirstMentionJudge;
  /** The switch for wishes at first mention is on, and a model is free for background work. */
  available: () => boolean;
  /** Asks the gate for first mentions, after a run that found at least one lasting wish. */
  askGate: () => Promise<void>;
  /** Never gets any text of a note or a message. */
  audit: (event: { decision: string; topicId: number | null; detail?: string }) => void;
}

interface Ref { topicId: number; messageId: number }
interface Logged extends MaybeOwnerWords { topicId?: number; channelId?: number; messageId?: number; text?: string; timestamp?: string }
type Original = Ref & { text: string; at: number };

/** The way from a note to its message. A note named twice with different messages is not used. */
function readRefs(file: string): Map<string, Ref | null> {
  const refs = new Map<string, Ref | null>();
  const rows: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('not a list');
  for (const row of rows as Array<Partial<Ref> & { id?: unknown } | null>) {
    if (typeof row?.id !== 'string') continue;
    const ref = Number.isSafeInteger(row.topicId) && Number.isSafeInteger(row.messageId) ? { topicId: row.topicId!, messageId: row.messageId! } : null;
    const known = refs.get(row.id);
    refs.set(row.id, known === undefined || (known && ref && known.topicId === ref.topicId && known.messageId === ref.messageId) ? ref : null);
  }
  return refs;
}

/** The owner's own messages among the wanted ones. Two different messages under one number count as none. */
export async function readOriginals(log: string, wanted: Ref[], owner: number | undefined): Promise<Map<string, Original>> {
  const keys = new Set(wanted.map((r) => `${r.topicId}:${r.messageId}`));
  const found = new Map<string, Original | null>();
  if (keys.size === 0) return new Map();
  for await (const line of readline.createInterface({ input: fs.createReadStream(log, 'utf8'), crlfDelay: Infinity })) {
    const id = /"messageId":(\d+)/.exec(line)?.[1];
    if (!id) continue;
    let row: Logged;
    try { row = JSON.parse(line) as Logged; } catch { continue; } // @silent-fallback-ok — a broken line is no original
    const topicId = row.topicId ?? row.channelId;
    const key = `${topicId}:${row.messageId}`;
    if (!keys.has(key)) continue;
    const at = Date.parse(row.timestamp ?? '');
    const mine = isOwnersOwnWords(row, owner) && typeof row.text === 'string' && Number.isFinite(at)
      ? { topicId: topicId!, messageId: row.messageId!, text: row.text, at } : null;
    const before = found.get(key);
    found.set(key, before === undefined ? mine : before && mine && before.text === mine.text && before.at === mine.at ? before : null);
  }
  return new Map([...found].filter((e): e is [string, Original] => e[1] !== null));
}

export class OlderWishes {
  private running = false;
  /** Every note has its result or its tries: no more work until the next start. */
  private finished = false;
  private saidMissing = false;
  /** Read once for each version of the file and each owner. */
  private known: { version: string; originals: Map<string, Original> } | null = null;
  private readonly tries = new Map<string, number>();

  constructor(private readonly deps: OlderWishDeps) {}

  /** One small run. Never throws. */
  async run(): Promise<void> {
    if (this.finished || this.running || !this.deps.available()) return;
    if (!fs.existsSync(this.deps.file)) {
      if (!this.saidMissing) this.deps.audit({ decision: 'older-wishes-none', topicId: null, detail: 'no file' });
      this.saidMissing = true;
      return;
    }
    this.running = true;
    try {
      const owner = this.deps.owner();
      const originals = await this.originals(owner);
      const open = [...originals.keys()]
        .filter((id) => (this.tries.get(id) ?? 0) < MAX_TRIES && waiting(this.deps.ledger.get(id)))
        .sort((a, b) => (this.tries.get(a) ?? 0) - (this.tries.get(b) ?? 0));
      if (open.length === 0) { this.finished = true; return; }
      const lasting: string[] = [];
      for (const id of open.slice(0, OLDER_WISHES_PER_RUN)) {
        if (!this.deps.available()) break;
        this.tries.set(id, (this.tries.get(id) ?? 0) + 1);
        const kept = await this.judgeOne(id, originals.get(id)!, owner);
        if (kept?.firstMention?.qualifies) lasting.push(id);
      }
      if (lasting.length === 0) return;
      // Judged is not stored yet: the gate decides, and what it did is read back. What it left open waits for its weekly run.
      await this.deps.askGate();
      for (const id of lasting) {
        const note = this.deps.ledger.get(id);
        const stored = note?.status === 'acted-on' && note.routedVia === 'recordPreference';
        this.deps.audit({ decision: stored ? 'older-wish-stored' : 'older-wish-waits', topicId: note?.topicId ?? null, detail: id });
      }
    } catch (err) {
      this.deps.audit({ decision: 'older-wish-error', topicId: null, detail: err instanceof Error ? err.name : 'error' });
    } finally {
      this.running = false;
    }
  }

  private async originals(owner: number | undefined): Promise<Map<string, Original>> {
    const st = fs.statSync(this.deps.file);
    const version = `${owner}:${st.mtimeMs}:${st.size}`;
    if (this.known?.version === version) return this.known.originals;
    let refs: Map<string, Ref | null>;
    try { refs = readRefs(this.deps.file); } catch {
      // A damaged file is said once and leaves nothing to do.
      this.deps.audit({ decision: 'older-wishes-none', topicId: null, detail: 'file unreadable' });
      return new Map();
    }
    const messages = await readOriginals(this.deps.messageLog, [...refs.values()].filter((r): r is Ref => r !== null), owner);
    const originals = new Map<string, Original>();
    let left = 0;
    for (const [id, ref] of refs) {
      const note = this.deps.ledger.get(id);
      if (!waiting(note)) continue;
      const message = ref ? messages.get(`${ref.topicId}:${ref.messageId}`) : undefined;
      if (message && belongsTo(message, note)) originals.set(id, message);
      else left++;
    }
    this.known = { version, originals };
    this.deps.audit({ decision: 'older-wishes-read', topicId: null, detail: `${originals.size} with their original, ${left} left as they are` });
    return originals;
  }

  private async judgeOne(id: string, original: Original, owner: number | undefined): Promise<CorrectionRecord | null> {
    const note = this.deps.ledger.get(id);
    // Whose words count may change at any time; the next run then reads the messages again for the new owner.
    if (!waiting(note) || !belongsTo(original, note) || this.deps.owner() !== owner) return null;
    const done = (decision: string, detail: string) => this.deps.audit({ decision, topicId: note.topicId, detail: `${id} ${detail}` });
    let firstServed: ServedModel | undefined;
    let answer: string;
    try {
      answer = await this.deps.distill(buildDistillPrompt([{ fromUser: true, text: original.text, at: original.at }], true), (served) => { firstServed = served; });
    } catch {
      // @silent-fallback-ok — no answer stores nothing; the note is asked again.
      done('older-wish-later', 'no-first-answer');
      return null;
    }
    const first = parseDistillEnvelope(answer);
    if (!first || (first.kind === 'user-preference' && !first.duration)) { done('older-wish-later', 'first-answer-unreadable'); return null; }
    // The stored sentence is judged as it stands. A message that holds no preference is finished with its answer.
    const result: FirstMention = await judgeFirstMention(this.deps.judge, {
      original: original.text, stored: note.learning, duration: first.kind === 'user-preference' ? first.duration! : 'once',
      end: first.end, firstServed, topicId: original.topicId, messageId: original.messageId, now: Date.now(),
    });
    if (NO_ANSWER.has(result.why)) { done('older-wish-later', result.why); return null; }
    if (this.deps.owner() !== owner) { done('older-wish-later', 'owner-changed'); return null; }
    const kept = this.deps.ledger.keepFirstMention(id, {
      ...result, verified: { stored: textDigest(note.learning), original: textDigest(original.text) },
    }, note.version);
    done(!kept ? 'older-wish-later' : result.qualifies ? 'older-wish-lasting' : 'older-wish-no', kept ? result.why : 'note-changed');
    return kept;
  }
}

/** The note was made in the conversation of this message, within a day after it. */
function belongsTo(message: Original, note: CorrectionRecord): boolean {
  const delay = Date.parse(note.createdAt) - message.at;
  return message.topicId === note.topicId && delay >= 0 && delay <= MAX_NOTE_DELAY_MS;
}

/** A preference that is still open and was never asked. */
function waiting(note: CorrectionRecord | null): note is CorrectionRecord {
  return note?.kind === 'user-preference' && note.status === 'open' && !note.firstMention;
}
