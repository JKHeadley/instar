/**
 * Everything the owner wrote from a moment on, in every conversation, on every machine. For a
 * standing yes that must stop counting when he later says so somewhere else
 * (docs/specs/machine-self-maintenance.md, Part C). Read only; nothing is stored here.
 *
 * Only rows proven to be the owner's own get in: his Telegram id, his Slack id, or the owner's
 * signed app message. The agent's last line before each is added, because "no, leave it" means
 * nothing without the question. A row of his without a usable time is kept with an empty time,
 * so the caller can refuse instead of never learning of it.
 */
import fs from 'node:fs';
import type { AppConversationStore } from '../AppConversationStore.js';
import { channelLogPath } from './channelReaders.js';
import { scanJsonlLog } from './SourceResolver.js';

export interface OwnerWordRow { id: string; at: string; conversation: string; before: string | null; text: string }
export interface OwnerWordsPage { words: OwnerWordRow[]; /** Where this machine's Telegram log begins; null without one. */ from: string | null; more: boolean; /** Which machine led when, as this one saw it. */ lead?: unknown }

const BEFORE_CHARS = 300;
/** Below the limit of one answer between machines, with room for letters that take several bytes. */
const PAGE_BYTES = 350 * 1024;
const NOT_REAL = new Set(['agent-verified', 'agent-outbound', 'rejected']);

export interface OwnerWordsDeps {
  stateDir: string;
  telegramOwner: () => string | null;
  slackOwner: () => string | null;
  appStore?: () => AppConversationStore | null | undefined;
  /** The proven writer of a Telegram row: an agent's own row can carry `fromUser` too. */
  authorshipOf: (row: Record<string, unknown>) => string | undefined;
}

const clip = (t: string): string => (t.length > BEFORE_CHARS ? `…${t.slice(-BEFORE_CHARS)}` : t);

export async function ownerWordsHere(deps: OwnerWordsDeps, since: string): Promise<{ words: OwnerWordRow[]; from: string | null } | null> {
  const start = Date.parse(since);
  if (!Number.isFinite(start)) return null;
  const words: OwnerWordRow[] = [];
  let from: string | null = null;
  const log = async (channel: 'telegram' | 'slack', owner: string, chatField: string, idOf: (row: Record<string, unknown>) => unknown): Promise<void> => {
    const file = channelLogPath(deps.stateDir, channel);
    if (!file) return;
    const agentSaid = new Map<string, string>();
    let last = NaN;
    await scanJsonlLog(file, (row) => {
      const at = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
      if (Number.isFinite(at)) { if (channel === 'telegram') from ??= new Date(at).toISOString(); last = at; }
      const chat = String(row[chatField]);
      if (typeof row.text !== 'string' || !row.text.trim()) return false;
      if (row.fromUser !== true) { agentSaid.set(chat, row.text); return false; }
      // Without a time of its own a row belongs to the time around it.
      const when = Number.isFinite(at) ? at : last;
      if (when < start || String(idOf(row) ?? '') !== owner) return false;
      if (channel === 'telegram' && NOT_REAL.has(deps.authorshipOf(row) ?? '')) return false;
      words.push({ id: `${channel}:${chat}/${String(row.messageId)}`, at: Number.isFinite(at) ? new Date(at).toISOString() : '', conversation: `${channel} ${chat}`, before: agentSaid.has(chat) ? clip(agentSaid.get(chat)!) : null, text: row.text });
      return false;
    });
  };
  const telegramOwner = deps.telegramOwner();
  if (!telegramOwner) return null;
  await log('telegram', telegramOwner, 'topicId', (r) => r.telegramUserId);
  const slackOwner = deps.slackOwner();
  if (slackOwner) await log('slack', slackOwner, 'channelId', (r) => r.platformUserId ?? r.slackUserId);
  const store = deps.appStore?.();
  if (store) appWords(store, start, words);
  words.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
  return { words, from };
}

function appWords(store: AppConversationStore, start: number, words: OwnerWordRow[]): void {
  for (let cursor: string | null = null; ;) {
    // The inventory, not the owner's list: a hidden conversation can hold a word of his too.
    const page = store.creationInventoryPage({ limit: 200, cursor });
    for (const c of page.conversations) {
      const activity = Date.parse(c.lastActivity ?? c.createdAt ?? '');
      if (activity < start) return; // newest activity first
      for (let before: string | null = null; ;) {
        const got = store.browseMessages(c.canonicalKey, before, 100);
        let agentSaid: string | null = null;
        for (const m of got.messages) {
          if (m.role === 'agent') { if (m.text) agentSaid = m.text; continue; }
          // Older rows carry no role: then the conversation has only the owner's phones in it.
          if ((m.senderRole && m.senderRole !== 'owner') || !m.text?.trim() || Date.parse(m.at) < start) continue;
          words.push({ id: `app:${c.canonicalKey}/${m.messageId}`, at: Number.isFinite(Date.parse(m.at)) ? new Date(m.at).toISOString() : '', conversation: c.canonicalKey, before: agentSaid ? clip(agentSaid) : null, text: m.text });
        }
        const oldest = got.messages[0]?.at;
        if (!got.nextBefore || (oldest && Date.parse(oldest) < start)) break;
        before = got.nextBefore;
      }
    }
    if (!page.nextCursor) return;
    cursor = page.nextCursor;
  }
}

/** One answer between machines, cut at a size the other side accepts. */
export function ownerWordsPage(all: { words: OwnerWordRow[]; from: string | null }, skip: number): OwnerWordsPage {
  const words: OwnerWordRow[] = [];
  let bytes = 0;
  for (const w of all.words.slice(skip)) {
    bytes += Buffer.byteLength(JSON.stringify(w)) + 1;
    if (words.length && bytes > PAGE_BYTES) return { words, from: all.from, more: true };
    words.push(w);
  }
  return { words, from: all.from, more: false };
}

/** Another machine's answer is data: only the expected shape gets through; anything else is no answer. */
export function parseOwnerWordsPage(json: unknown): OwnerWordsPage | null {
  const v = json as Partial<OwnerWordsPage> | null;
  if (!v || typeof v !== 'object' || !Array.isArray(v.words) || typeof v.more !== 'boolean' || (v.from !== null && typeof v.from !== 'string')) return null;
  const ok = v.words.every((w) => w && typeof w.id === 'string' && typeof w.at === 'string' && typeof w.conversation === 'string' && typeof w.text === 'string' && (w.before === null || typeof w.before === 'string'));
  return ok ? v as OwnerWordsPage : null;
}

/** Whether the owner wrote anything here since a moment, read without waiting: for a check that may not wait. */
export class OwnerWordMark {
  private appWords = 0;
  constructor(private readonly stateDir: string, appStore: () => AppConversationStore | null | undefined) {
    appStore()?.addAppendListener((e) => { if ((e as { role?: unknown }).role === 'operator') this.appWords += 1; });
  }

  private logs(): Array<{ file: string; size: number }> | null {
    const out: Array<{ file: string; size: number }> = [];
    for (const channel of ['telegram', 'slack'] as const) {
      const file = channelLogPath(this.stateDir, channel);
      if (!file) continue;
      try { out.push({ file, size: fs.statSync(file).size }); } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') return null;
        out.push({ file, size: 0 });
      }
    }
    return out;
  }

  /** Null: unreadable. */
  take(): string | null { const logs = this.logs(); return logs && JSON.stringify({ logs, app: this.appWords }); }

  /** True when a person wrote something since, or when that cannot be told. */
  movedSince(mark: string): boolean {
    const logs = this.logs();
    const old = JSON.parse(mark) as { logs: Array<{ file: string; size: number }>; app: number };
    if (!logs || old.app !== this.appWords) return true;
    return logs.some((l, i) => {
      const from = old.logs[i]?.size ?? 0;
      if (l.size === from) return false;
      if (l.size < from || l.size - from > 4 * 1024 * 1024) return true;
      const buf = Buffer.alloc(l.size - from);
      let fd: number | undefined;
      try {
        fd = fs.openSync(l.file, 'r');
        fs.readSync(fd, buf, 0, buf.length, from);
        // A line cut in half, or one that is not JSON, counts as a word of a person.
        return buf.toString('utf8').split('\n').filter(Boolean).some((line) => { try { return (JSON.parse(line) as { fromUser?: unknown }).fromUser === true; } catch { return true; } }); // @silent-fallback-ok — unreadable counts as "somebody wrote"
      } catch { return true; } finally { if (fd !== undefined) fs.closeSync(fd); } // @silent-fallback-ok — unreadable counts as "somebody wrote"
    });
  }
}
