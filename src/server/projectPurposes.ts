import fs from 'node:fs/promises';
import path from 'node:path';
import { isOwnersOwnWords } from '../core/ownerWords.js';
import type { TopicMemory } from '../memory/TopicMemory.js';
import { scrubSecrets } from '../monitoring/scrubSecrets.js';

export interface ProjectPurpose { words?: string; date?: string; serves?: string; goal?: string; goalYours?: string }
type Ref = { topicId: number; messageId: number };
type Entry = Record<string, unknown>;
const record = (x: unknown): x is Entry => !!x && typeof x === 'object' && !Array.isArray(x);
function source(row: unknown, key: string): Ref | null {
  if (!record(row)) return null;
  const conversation = row.conversation === undefined ? key : row.conversation;
  if (typeof conversation !== 'string' || !/^telegram:[1-9]\d*$/.test(conversation)) return null;
  const topicId = Number(conversation.slice(9));
  if (typeof row.message !== 'string' && typeof row.message !== 'number') return null;
  const messageId = Number(row.message);
  return Number.isSafeInteger(topicId) && Number.isSafeInteger(messageId) && messageId > 0 && String(messageId) === String(row.message)
    ? { topicId, messageId } : null;
}

export type PurposeStore = Pick<TopicMemory, 'isReady' | 'getMessageByNumber'>;

const short = (x: unknown, limit: number): x is string =>
  typeof x === 'string' && !!x.trim() && x.length <= limit && scrubSecrets(x) === x;

// Attribution for display only. Imported history can identify a speaker but never grants approval.
function original(store: PurposeStore | undefined, owner: number | undefined, ref: Ref | null) {
  if (!ref || !store || owner === undefined || !Number.isSafeInteger(owner) || owner <= 0) return;
  const m = store.getMessageByNumber(ref.topicId, ref.messageId);
  if (!m || m.telegramUserId !== owner || m.topicId !== ref.topicId || m.messageId !== ref.messageId || (m.origin != null && m.origin !== 'imported') ||
      !isOwnersOwnWords(m, owner) || !Number.isFinite(Date.parse(m.timestamp))) return;
  // A pasted block cannot supply words, even if the person introduced it in their own words.
  const own = m.text.split(/^\s*[-—]{2,}\s*$|^\s*>|\x60{3}|\[Pasted|<pasted|^\s*\[?sent by\b/im, 1)[0].trim();
  if (own && own.length <= 4000) return { own, timestamp: m.timestamp };
}

export class ProjectPurposes {
  private cache?: { version: string; values: Map<string, ProjectPurpose> };
  invalidate(): void { this.cache = undefined; }

  async get(stateDir: string, key: string, owner: number | undefined, store?: PurposeStore): Promise<ProjectPurpose | undefined> {
    const file = path.join(stateDir, 'project-metrics', 'purposes.json');
    try {
      const st = await fs.stat(file);
      if (!st.isFile() || st.size > 256 * 1024) { this.invalidate(); return; }
      const ready = store?.isReady() === true;
      const version = [owner, ready, st.ino, st.ctimeMs, st.size].join(':');
      if (this.cache?.version === version) return this.cache.values.get(key);
      const data: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!record(data)) { this.invalidate(); return; }
      const values = new Map<string, ProjectPurpose>();
      let retry = false;
      for (const [project, row] of Object.entries(data)) {
        if (!record(row)) continue;
        const p: ProjectPurpose = {};
        if (short(row.goal, 600)) p.goal = row.goal;
        if (short(row.serves, 200)) p.serves = row.serves;
        try {
          if (ready && short(row.words, 300)) {
            const m = original(store, owner, source(row, project));
            if (m?.own.includes(row.words)) { p.words = row.words; p.date = m.timestamp; }
          }
          const refs = row.goalYoursMessages;
          if (ready && short(row.goalYours, 600) && Array.isArray(refs) && refs.length &&
              refs.every((r) => original(store, owner, source(r, project)))) p.goalYours = row.goalYours;
        } catch {
          // @silent-fallback-ok — keep the description and proposed goal. Retry a transient store failure next time.
          retry = true;
        }
        if (Object.keys(p).length) values.set(project, p);
      }
      this.cache = retry ? undefined : { version, values };
      return values.get(key);
    } catch {
      // @silent-fallback-ok — an absent or unreadable description never hides the measurements
      this.invalidate();
      return undefined;
    }
  }
}
