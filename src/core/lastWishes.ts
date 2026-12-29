/**
 * The wishes a session was given last, kept for the moment the server is too slow.
 *
 * The start and the compaction script ask the server for the operator's wishes and give up after a few seconds. On a
 * full machine a session then went on without them. So the server keeps its last answer for each conversation, for the
 * operator's own sessions only, and the scripts read it when no answer comes (`learnedPreferencesFetch`).
 *
 * A wish that was taken back must not return. The answer is kept together with the state of every file it was made
 * from; the scripts use it only while each of those files is still the same, and for at most a day.
 *
 * A script cannot prove whose session it runs in. What is kept therefore holds the reworded wishes only, never the
 * owner's exact words; `reworded` says so. The scripts do not use a copy without it, and it is removed here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { mayShowOwnSentences } from './ownSentences.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

const DAY_SECONDS = 24 * 60 * 60;
/** Everything the answer is made from, below the state folder. The folder changes with each file renamed into it. */
const SOURCES = ['preferences.json', 'state/own-sentences.json', 'state/own-sentences-proven.json', 'state/preference-replicas'];

type Privacy = { enabled: boolean; multiPerson: boolean } | undefined;
interface Kept { at: number; owner: number; sources: Record<string, string | null>; block: string; reworded: true }

const folder = (stateDir: string) => path.join(stateDir, 'state', 'last-wishes');

/** The state of the sources now. Read it BEFORE the answer is made, and hand it to `keepWishes`. */
export function wishSources(stateDir: string): Record<string, string | null> {
  return Object.fromEntries(SOURCES.map((name) => {
    const s = fs.statSync(path.join(stateDir, name), { bigint: true, throwIfNoEntry: false });
    return [name, s ? `${s.mtimeNs}:${s.size}` : null];
  }));
}

/** Removes what belongs to another owner, is older than a day, or was kept for sessions that no longer say whose they are. */
export function dropForeignWishes(stateDir: string, owner: number | undefined, privacy: Privacy): void {
  const dir = folder(stateDir);
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    let kept: Partial<Kept> = {};
    try {
      kept = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) as Partial<Kept>;
    } catch {
      // @silent-fallback-ok — an unreadable copy is of no use: it is removed below.
    }
    const fresh = typeof kept.at === 'number' && Date.now() / 1000 - kept.at < DAY_SECONDS;
    if (owner !== undefined && kept.owner === owner && fresh && kept.reworded === true && mayShowOwnSentences(name.split('-')[0], privacy)) continue;
    SafeFsExecutor.safeUnlinkSync(path.join(dir, name), { operation: 'lastWishes:drop' });
  }
}

/** Keeps the answer for the operator's own session in this conversation. An answer for anybody else is never kept. */
export function keepWishes(stateDir: string, answer: { scope: string; topic: number; owner: number | undefined; privacy: Privacy; sources: Record<string, string | null>; block: string }): void {
  const { scope, topic, owner, privacy, sources, block } = answer;
  dropForeignWishes(stateDir, owner, privacy);
  if (owner === undefined || scope === 'system' || !mayShowOwnSentences(scope, privacy) || !Number.isSafeInteger(topic) || topic <= 0) return;
  // Changed while the answer was made: it may hold what was just taken back.
  if (JSON.stringify(sources) !== JSON.stringify(wishSources(stateDir))) return;
  const kept: Kept = { at: Math.floor(Date.now() / 1000), owner, sources, block, reworded: true };
  fs.mkdirSync(folder(stateDir), { recursive: true, mode: 0o700 });
  SafeFsExecutor.atomicWriteFileSync(path.join(folder(stateDir), `${scope || 'open'}-${topic}.json`), JSON.stringify(kept), { operation: 'lastWishes:keep', mode: 0o600 });
}
