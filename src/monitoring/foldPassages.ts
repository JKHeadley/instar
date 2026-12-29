/**
 * What a practice fold would take away, read from the conversation's own
 * transcript (context-budget-layered-summaries §10 items 1–2).
 *
 * The quiz of a practice fold must ask about the conversation itself. The
 * archive cannot supply it: it is written at a compaction, so the live part of
 * a conversation is not in it, and its message index is empty for most topics.
 * The live context is what stands in the transcript after the last compaction
 * boundary and before this fold's own handoff request; only that can be lost
 * by a fold, so only that is read.
 */
import fs from 'node:fs';
import readline from 'node:readline';
import { archiveEntriesFromTranscriptLine, spanEntriesFromArchive, type SpanEntry } from './contextLayers/spanSampler.js';
import { outsideLockWindows } from './contextLayers/layerTicker.js';
import type { FoldedSpan } from './foldProbe.js';

/** More than this since the last compaction is not read: images can swell a transcript far past what a context holds. */
export const LIVE_PASSAGES_MAX_CHARS = 64 * 1024 * 1024;
/** The server answers other requests at least every so many characters of synchronous work. */
const YIELD_EVERY_CHARS = 512 * 1024;

export interface LivePassages {
  /** The live context's entries, oldest first, filtered for secrets. */
  entries: SpanEntry[];
  /** Entries the filter failed on or withheld whole. */
  leftOut: number;
}

type LineHead = { type?: unknown; subtype?: unknown; uuid?: unknown; timestamp?: unknown; isSidechain?: unknown };
const head = (line: string): LineHead | null => {
  try { return JSON.parse(line) as LineHead; } catch { return null; } // @silent-fallback-ok — a torn line carries no entry
};

/**
 * The entries of the live context up to and including `fromEntry` (the last one before the handoff
 * request), without earlier practice handoffs and without a helper's side lines. Null when the
 * transcript cannot be read, is too large, or does not hold `fromEntry`: reading on to the end
 * would show the question writer this fold's own handoff.
 */
export async function readLivePassages(file: string, o: {
  fromEntry: string;
  windows: ReadonlyArray<{ fromEntry?: string; toEntry?: string; closedAt?: number }>;
  scrub: (text: string) => string;
  maxChars?: number;
}): Promise<LivePassages | null> {
  const max = o.maxChars ?? LIVE_PASSAGES_MAX_CHARS;
  let lines: string[] = [];
  let chars = 0;
  let found = false;
  const stream = fs.createReadStream(file, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (!line) continue;
      if (line.includes('compact_boundary')) {
        const h = head(line);
        if (h?.type === 'system' && h.subtype === 'compact_boundary' && h.isSidechain !== true) { lines = []; chars = 0; }
      }
      // Too much so far may still lie before a compaction: only what is left at the end counts.
      chars += line.length;
      if (chars > max) lines = []; else lines.push(line);
      if (line.includes(o.fromEntry) && head(line)?.uuid === o.fromEntry) { found = true; break; }
    }
  } catch {
    return null; // @silent-fallback-ok — the caller ends the run as not measured
  } finally {
    rl.close();
    stream.destroy();
  }
  if (!found || chars > max) return null;

  let work = 0;
  const breathe = async (n: number) => { work += n; if (work >= YIELD_EVERY_CHARS) { work = 0; await new Promise((r) => setImmediate(r)); } };
  const heads: Array<{ uuid: string | null; ts: number | null; side: boolean }> = [];
  for (const line of lines) {
    const h = head(line);
    const ts = typeof h?.timestamp === 'string' ? Date.parse(h.timestamp) : NaN;
    heads.push({ uuid: typeof h?.uuid === 'string' ? h.uuid : null, ts: Number.isFinite(ts) ? ts : null, side: h?.isSidechain === true });
    await breathe(line.length);
  }
  const keep = outsideLockWindows(heads, o.windows);
  const entries: SpanEntry[] = [];
  let leftOut = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!keep[i] || heads[i].side) continue;
    for (const e of spanEntriesFromArchive(archiveEntriesFromTranscriptLine(lines[i])?.entries ?? [])) {
      let text = '';
      try { text = o.scrub(e.text); } catch { text = ''; } // @silent-fallback-ok — counted in leftOut, never kept unfiltered
      if (!text) { leftOut++; continue; }
      entries.push({ ...e, text });
    }
    await breathe(lines[i].length);
  }
  return { entries, leftOut };
}

/**
 * Which finished stretch each entry belongs to, by time: a stretch runs from its first message to
 * the message after its last one. An entry without a time, and everything in no stretch, is `rest`:
 * a fold rebuilds the whole context, so what the handoff did not name can be lost as well.
 */
export function passagesByStretch(
  entries: readonly SpanEntry[],
  finished: ReadonlyArray<{ fromMessageId: number; toMessageId: number; outcome: string }>,
  /** The runner's own message index, oldest first. */
  messages: ReadonlyArray<{ messageId: number; at?: string | null }>,
): { spans: FoldedSpan[]; rest: SpanEntry[] } {
  const at = (m: { at?: string | null } | undefined) => Date.parse(m?.at ?? '');
  const stretches = finished.map((f, index) => {
    const last = messages.findIndex((m) => m.messageId === f.toMessageId);
    const next = messages.slice(last + 1).map(at).find((t) => Number.isFinite(t));
    return { index, outcome: f.outcome, from: at(messages.find((m) => m.messageId === f.fromMessageId)), to: last < 0 ? NaN : next ?? Infinity, entries: [] as SpanEntry[] };
  });
  const rest: SpanEntry[] = [];
  for (const e of entries) {
    const t = Date.parse(e.timestamp ?? '');
    (stretches.find((s) => t >= s.from && t < s.to)?.entries ?? rest).push(e); // a comparison with NaN is false: an unknown time goes to the rest
  }
  return { spans: stretches.map(({ index, outcome, entries: own }) => ({ index, outcome, entries: own })), rest };
}
