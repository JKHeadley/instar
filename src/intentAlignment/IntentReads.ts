/**
 * The server-side reads of the standing review (docs/specs/user-intent-alignment.md §6 "Reads").
 *
 * The server performs every read; the judges have no tools. Movement reads (pull request, commit, card and
 * commitment state) can never make a request done. Outcome reads: a published release containing the change, the
 * effective switch on every machine, the installed app build on the requester's devices, a delivery record in the
 * request's own conversation, and the surfaces on the code-owned allowlist of read-only routes below. Any other
 * surface is `unknown`. Every read returns `measured: false` rather than guessing when its source can't answer.
 */
import { changesWhatPeopleSee } from '../core/LiveTestGate.js';
import crypto from 'node:crypto';
import type { ReadResult } from './IntentJudges.js';

const listAt = (v: unknown, key: string): unknown[] | null => {
  const x = v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : null;
  return Array.isArray(x) ? x : null;
};

/**
 * The code-owned allowlist of read-only surfaces a request may name (§6), each with its output audience and the one
 * list that holds its entries. A page carries other lists too (its sources, its notes), and those are not entries.
 */
export const SURFACE_ALLOWLIST = [
  { id: 'needs', path: '/needs', headers: { 'X-Instar-Needs-Contract': 'in-place-v1' } as Record<string, string>, audience: 'owner' as const, label: 'the Needs-you list', entries: (b: unknown) => listAt(b, 'items') },
  { id: 'work-projects', path: '/work/projects', headers: {} as Record<string, string>, audience: 'owner' as const, label: 'the projects list', entries: (b: unknown) => listAt(b, 'projects') },
  { id: 'work-board', path: '/work-board', headers: {} as Record<string, string>, audience: 'owner' as const, label: 'the Work Board', entries: (b: unknown) => {
    const lanes = listAt(b, 'lanes')?.map((lane) => listAt(lane, 'cards'));
    return lanes?.every((cards) => cards !== null) ? lanes.flat() : null;
  } },
] as const;
export type SurfaceId = typeof SURFACE_ALLOWLIST[number]['id'];
export const SURFACE_IDS: ReadonlySet<string> = new Set(SURFACE_ALLOWLIST.map((s) => s.id));

export interface ReadSeams {
  /** GET one of this server's own routes with the agent's bearer (read-only). */
  getLocal: (pathAndQuery: string, headers?: Record<string, string>) => Promise<{ status: number; body: unknown }>;
  /** `gh api` style JSON GET against GitHub (absent: no GitHub runtime, reads are unmeasured). */
  gh?: (args: string[]) => Promise<unknown>;
  /** The published npm version, bypassing caches (absent: unmeasured). */
  latestRelease?: () => Promise<string | null>;
  repo: string;
  /** The requester's active devices and their installed build. */
  devicesOf: (personKey: string) => Array<{ deviceId: string; appBuild: string | null }>;
  /** Documents whose primary conversation is this one, created since a time. */
  documentsIn: (conversationKey: string, sinceIso: string) => Array<{ id: string; title: string; createdAt: string }>;
  /** The title of one of this agent's documents, wherever it is filed; null when there is none. */
  documentTitle: (id: string) => string | null;
  /** The text of the file of checked proofs; null when there is none or it can't be read. */
  checkedProofs?: () => string | null;
  /** The text of the file of holders; null when there is none or it can't be read. */
  holders?: () => string | null;
  /** Is a session of this name running on this machine? (absent: none is) */
  sessionRuns?: (name: string) => boolean;
  /** The time zone a holder's day is meant in (absent: UTC). */
  timeZone?: () => string;
}

/** A session that has a request, with the day it answers for (docs/specs/user-intent-alignment.md §8, "Held"). */
export interface Holder {
  request: string;
  session: string;
  day: string;
  /** When this was written down (UTC): a later word of the person ends it. */
  at: string;
  /** The project of a request that has none yet. */
  project?: string;
}

/** One request whose parts somebody opened the proofs of (docs/specs/user-intent-alignment.eli16.md, "Closed by an opened proof"). */
export interface CheckedRequest {
  request: string;
  /** `replaced`: a later message of the person took its place. `moment-passed`: the thing itself can no longer be done or used. Neither is finished. */
  verdict: 'finished' | 'lasting-rule' | 'replaced' | 'moment-passed';
  reader: string;
  /** Who did the work: never the reader. */
  worker: string;
  day: string;
  /** For `replaced` one row: the number of that message. For `moment-passed` one row: `why`, and when somebody looked. */
  rows: Array<{ finished: boolean; proof: string; at: string; why?: string }>;
}
/** A pull request given as a proof (`#1234`, or `owner/name#1234` from a link), or null when the proof is something else. */
const pullRequestOf = (proof: string): string | null => { const m = /^(?:https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/|#)(\d+)(?:[/?#].*)?$/.exec(proof); return m ? `${m[1] ?? ''}#${m[2]}` : null; };
/** The number of a message, with its conversation or alone. */
const MESSAGE = /^(?:([a-z]+:-?\d+)\/)?(\d{1,20})$/;
/** Something a reader can open again: a link, a pull request (#1234) or the number of a message. */
const OPENS = /^(?:https:\/\/\S+|#\d{2,7}|(?:[a-z]+:-?\d+\/)?\d{1,20})$/;

const sha = (v: unknown): string => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

export interface PrState { number: number; state: 'open' | 'merged' | 'closed' | 'unknown'; mergeSha: string | null; title: string }

export class IntentReads {
  private releaseCache: { at: number; v: string | null } | null = null;
  private guardsCache: { at: number; body: unknown } | null = null;
  /** A pull request or a release could not be read since the pass set this to false. */
  releasesUnread = false;
  private readonly seenCache = new Map<string, boolean>();
  private readonly fileCache = new Map<string, { raw: string; v: Map<string, unknown> | null }>();
  constructor(private readonly s: ReadSeams, private readonly now: () => number = Date.now) {}

  /** The checked requests by id. Null when the file is missing, broken or says `"on": false`: then nothing is closed by it and nothing it closed is reopened. */
  checked(): Map<string, CheckedRequest> | null { return this.entriesOf<CheckedRequest>('checked', this.s.checkedProofs?.() ?? null); }

  /** The entries of a file that sessions write, by request id; null when it is missing, broken or says `"on": false`. */
  private entriesOf<T extends { request: string }>(name: string, raw: string | null): Map<string, T> | null {
    if (raw === null) return null;
    if (this.fileCache.get(name)?.raw !== raw) {
      let v: Map<string, T> | null = null;
      try {
        const file = JSON.parse(raw) as { on?: unknown; requests?: unknown };
        if (file.on !== false && Array.isArray(file.requests)) v = new Map(file.requests.filter((r): r is T => typeof r?.request === 'string').map((r) => [r.request, r]));
      } catch { v = null; /* @silent-fallback-ok — a broken file changes nothing: it closes, reopens and holds no request */ }
      this.fileCache.set(name, { raw, v });
    }
    return this.fileCache.get(name)!.v as Map<string, T> | null;
  }

  /**
   * Who has this request, by the file of holders. An entry counts through its day, while its session runs, and until the
   * person writes about the request again. Otherwise it says nothing, and the request is judged as if it were not there.
   */
  holder(ids: string[], lastSourceAt: string): Holder | null {
    const all = this.entriesOf<Holder>('holders', this.s.holders?.() ?? null);
    const entries = ids.map((id) => all?.get(id)).filter((e): e is Holder => !!e);
    if (!entries.length) return null;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: this.s.timeZone?.() ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(this.now());
    const utc = (at: unknown): number => (typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(at) ? Date.parse(at) : NaN);
    const counts = (e: Holder): boolean => typeof e.session === 'string' && !!this.s.sessionRuns?.(e.session)
      && typeof e.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.day) && !Number.isNaN(Date.parse(e.day)) && e.day >= today
      && utc(e.at) >= Date.parse(lastSourceAt) && utc(e.at) <= this.now();
    return entries.find(counts) ?? null;
  }

  /**
   * The checked result for one request, if it holds. A merged request has several ids, and each needs its own entry:
   * nobody opened a proof for the part that came in later. An entry is read by somebody else than who did the work; for
   * `finished` every part is finished, with a proof that opens and is newer than `lastSaidAt` and not from the future.
   * `laterWord` gives the time of a message this person really wrote, null for any other number.
   */
  checkedResult(ids: string[], lastSaidAt: string, laterWord: (nativeId: string, conversationKey: string | null) => string | null = () => null): { verdict: CheckedRequest['verdict']; words: string; proofs: string; pullRequests: string[] } | null {
    const all = this.checked();
    const entries = ids.map((id) => all?.get(id));
    const name = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
    const rowsOf = (c: CheckedRequest) => (Array.isArray(c.rows) ? c.rows : []);
    const newEnough = (at: string) => Date.parse(at) > Date.parse(lastSaidAt) && Date.parse(at) <= this.now();
    const one = (c: CheckedRequest) => (rowsOf(c).length === 1 ? rowsOf(c)[0] : null);
    // The message that took its place may be the last word about it, never an older one.
    const replaced = (c: CheckedRequest) => { const m = MESSAGE.exec(name(one(c)?.proof)); const at = m && laterWord(m[2], m[1] ?? null); return !!at && Date.parse(at) >= Date.parse(lastSaidAt); };
    const passed = (c: CheckedRequest) => { const r = one(c); return !!r && name(r.why).length >= 10 && newEnough(r.at); };
    const holds = (c: CheckedRequest | undefined): c is CheckedRequest => !!c && !!name(c.reader) && !!name(c.worker) && !!name(c.day) && name(c.reader).toLowerCase() !== name(c.worker).toLowerCase()
      && (c.verdict === 'lasting-rule' || (c.verdict === 'replaced' && replaced(c)) || (c.verdict === 'moment-passed' && passed(c)) || (c.verdict === 'finished' && rowsOf(c).length > 0 && rowsOf(c).every((r) => r?.finished === true && OPENS.test(name(r.proof)) && newEnough(r.at))));
    if (!entries.every(holds) || new Set(entries.map((c) => c.verdict)).size !== 1) return null;
    const words = [...new Set(entries.map((c) => `checked by ${name(c.reader)} on ${name(c.day)}`))].join(' and ');
    const verdict = entries[0].verdict;
    const shown = [...new Set(entries.flatMap((c) => rowsOf(c).map((r) => name(r[verdict === 'moment-passed' ? 'why' : 'proof']))))];
    // Only something finished has to be used first: a request that was replaced or whose moment has passed claims no result.
    return { verdict, words, proofs: shown.join(', '), pullRequests: verdict === 'finished' ? shown.map(pullRequestOf).filter((n): n is string => n !== null) : [] };
  }

  /** False when this server has no way to read pull requests or releases at all. */
  get canReadReleases(): boolean { return !!this.s.gh && !!this.s.latestRelease; }

  /**
   * Which of these pull requests changed something people see or use. For those "it landed" is no proof that it works:
   * somebody has to use it and name the page or the message (docs/STANDARDS-REGISTRY.md, "Live-User-Channel Proof
   * Before Done"). One in another repository, such as the apps, always counts.
   * Null when GitHub gives no full answer; an installation without GitHub decides as if nothing were visible.
   */
  async seenByPeople(pullRequests: string[]): Promise<string[] | null> {
    const out: string[] = [];
    if (!this.s.gh) return out;
    for (const pr of new Set(pullRequests)) {
      const [repo, n] = pr.split('#');
      if (repo && repo !== this.s.repo) { out.push(pr); continue; }
      let seen = this.seenCache.get(n);
      if (seen === undefined) {
        try {
          const pages = await this.s.gh(['api', '--paginate', '--slurp', `repos/${this.s.repo}/pulls/${n}/files?per_page=100`]) as Array<Array<{ filename: string }>>;
          seen = changesWhatPeopleSee(pages.flat().map((f) => f.filename));
        } catch { return null; /* @silent-fallback-ok — an unread change closes nothing; the caller keeps what was settled */ }
        this.seenCache.set(n, seen);
      }
      if (seen) out.push(`#${n}`);
    }
    return out;
  }

  /** Movement: one batched GitHub query for every PR the pass needs (paged by 50). */
  async prStates(numbers: number[]): Promise<Map<number, PrState>> {
    const out = new Map<number, PrState>();
    const uniq = [...new Set(numbers)].filter((n) => Number.isSafeInteger(n) && n > 0);
    if (!this.s.gh || !uniq.length) { for (const n of uniq) out.set(n, { number: n, state: 'unknown', mergeSha: null, title: '' }); return out; }
    const [owner, name] = this.s.repo.split('/');
    for (let i = 0; i < uniq.length; i += 50) {
      const page = uniq.slice(i, i + 50);
      const q = `query { repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${page.map((n) => `p${n}: pullRequest(number: ${n}) { number state title mergeCommit { oid } }`).join(' ')} } }`;
      try {
        const res = await this.s.gh(['api', 'graphql', '-f', `query=${q}`]) as { data?: { repository?: Record<string, { number: number; state: string; title: string; mergeCommit?: { oid: string } | null } | null> } };
        const repo = res?.data?.repository;
        if (!repo) throw new Error('no answer');
        for (const n of page) {
          const pr = repo[`p${n}`];
          out.set(n, pr ? { number: n, state: pr.state === 'MERGED' ? 'merged' : pr.state === 'OPEN' ? 'open' : pr.state === 'CLOSED' ? 'closed' : 'unknown', mergeSha: pr.mergeCommit?.oid ?? null, title: String(pr.title ?? '').slice(0, 200) } : { number: n, state: 'unknown', mergeSha: null, title: '' });
        }
      } catch { this.releasesUnread = true; for (const n of page) out.set(n, { number: n, state: 'unknown', mergeSha: null, title: '' }); /* @silent-fallback-ok — an unreachable GitHub is an unmeasured read, never a state */ }
    }
    return out;
  }

  /** Outcome: is the merge commit inside the latest published release? */
  async released(pr: PrState): Promise<ReadResult> {
    const readId = `release-pr${pr.number}`;
    if (pr.state !== 'merged' || !pr.mergeSha) return { readId, kind: 'outcome', measured: false, summary: `PR ${pr.number} is not merged, so no release can contain it` };
    let version: string | null = null;
    try {
      if (!this.releaseCache || this.now() - this.releaseCache.at > 10 * 60_000) this.releaseCache = { at: this.now(), v: this.s.latestRelease ? await this.s.latestRelease() : null };
      version = this.releaseCache.v;
    } catch { version = null; /* @silent-fallback-ok — registry unreachable: unmeasured */ }
    if (!version || !this.s.gh) { this.releasesUnread = true; return { readId, kind: 'outcome', measured: false, summary: `could not read the published release for PR ${pr.number}` }; }
    try {
      const cmp = await this.s.gh(['api', `repos/${this.s.repo}/compare/${pr.mergeSha}...v${version}`]) as { status?: string };
      // An error answer ("Not Found") is no comparison, so it never says that the change is missing.
      if (!['ahead', 'identical', 'behind', 'diverged'].includes(cmp?.status ?? '')) throw new Error('no comparison');
      const inside = cmp.status === 'ahead' || cmp.status === 'identical';
      return { readId, kind: 'outcome', measured: true, summary: inside ? `PR ${pr.number} is in published release ${version}: ${pr.title}` : `PR ${pr.number} is merged but NOT in published release ${version}`, detail: `in=${inside}` }; // without the version: the next release alone is no news about this change
    } catch { this.releasesUnread = true; return { readId, kind: 'outcome', measured: false, summary: `could not compare PR ${pr.number} with release ${version}` }; }
  }

  /** Outcome: the effective state of named switches on every machine (`GET /guards?scope=pool`). */
  async switches(keys: string[]): Promise<ReadResult[]> {
    if (!keys.length) return [];
    try {
      if (!this.guardsCache || this.now() - this.guardsCache.at > 5 * 60_000) this.guardsCache = { at: this.now(), body: (await this.s.getLocal('/guards?scope=pool')).body };
    } catch { this.guardsCache = null; }
    const body = this.guardsCache?.body as { guards?: Array<{ key: string; effective: string }>; pool?: { machines?: Array<{ machineId: string; nickname?: string; guards?: Array<{ key: string; effective: string }> }>; failed?: Array<{ machineId: string }> } } | undefined;
    return keys.map((key) => {
      const readId = `switch-${key.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 80)}`;
      if (!body) return { readId, kind: 'outcome' as const, measured: false, summary: `could not read switch ${key}` };
      const machines = body.pool?.machines?.length ? body.pool.machines : [{ machineId: 'this machine', guards: body.guards }];
      const per = machines.map((m) => ({ m: m.nickname ?? m.machineId, e: m.guards?.find((g) => g.key === key)?.effective ?? null }));
      const silent = (body.pool?.failed?.length ?? 0) > 0;
      if (per.some((p) => p.e === null) || silent) return { readId, kind: 'outcome' as const, measured: false, summary: `switch ${key} is unlisted on a machine or a machine did not answer` };
      const allOn = per.every((p) => String(p.e).startsWith('on'));
      return { readId, kind: 'outcome' as const, measured: true, summary: `switch ${key}: ${per.map((p) => `${p.m}=${p.e}`).join(', ')}`, detail: `allOn=${allOn}` };
    });
  }

  /** Outcome: the installed app build on each of the requester's active devices. App release tags do not record changes yet, so this is unmeasured. */
  installedBuilds(personKey: string): ReadResult {
    const devs = this.s.devicesOf(personKey);
    const summary = devs.length ? `installed app builds: ${devs.map((d) => d.appBuild ?? 'unknown').join(', ')}; whether a build contains the change is unmeasurable until app releases are tagged` : 'no active app device for this person';
    return { readId: 'app-build', kind: 'outcome', measured: false, summary };
  }

  /**
   * Outcome: documents in the request's own conversation since it was made, filed there or linked in a reply there.
   * A link may belong to other work, so it is shown to the judge but never keeps a request from stalling.
   */
  deliveries(conversationKey: string, sinceIso: string, linked: string[]): ReadResult {
    let docs: Array<{ id: string; title: string; createdAt: string }> = [];
    try { docs = this.s.documentsIn(conversationKey, sinceIso); } catch { return { readId: 'delivery', kind: 'outcome', measured: false, summary: 'could not read documents in this conversation' }; }
    const named = (titles: string[]) => titles.map((t) => `"${t.slice(0, 80)}"`).join(', ');
    const elsewhere = linked.filter((id) => !docs.some((d) => d.id === id)).map((id) => this.s.documentTitle(id)).filter((t): t is string => t !== null);
    const said = (n: number) => [
      ...(docs.length ? [`documents delivered here since the request: ${named(docs.slice(0, 5).map((d) => d.title))}`] : []),
      ...(elsewhere.length ? [`linked in a reply here since the request, may belong to other work: ${named(elsewhere.slice(0, n))}`] : []),
    ].join('; ');
    return {
      readId: 'delivery', kind: 'outcome', measured: true, outcomeKey: `count=${docs.length}`,
      summary: said(5) || 'no document delivered in this conversation since the request',
      detail: elsewhere.length ? `count=${docs.length}; ${said(20)}` : `count=${docs.length}`,
    };
  }

  /** Outcome: one allowlisted surface. Returns the read plus a hash of its deciding fields (minus ages). */
  async surface(id: SurfaceId): Promise<{ read: ReadResult; hash: string | null; items: Array<{ id: string; title: string }>; complete: boolean }> {
    const s = SURFACE_ALLOWLIST.find((x) => x.id === id)!;
    const readId = `surface-${id}`;
    try {
      const r = await this.s.getLocal(s.path, s.headers);
      if (r.status !== 200) return { read: { readId, kind: 'outcome', measured: false, summary: `${s.label} answered ${r.status}` }, hash: null, items: [], complete: false };
      const entries = s.entries(r.body);
      if (!entries) return { read: { readId, kind: 'outcome', measured: false, summary: `${s.label} came without its list` }, hash: null, items: [], complete: false };
      const items = entries.map((e) => {
        const o = (e ?? {}) as { id?: unknown; key?: unknown; title?: unknown };
        return { id: String(o.id ?? o.key ?? ''), title: String(o.title ?? 'untitled').slice(0, 200) };
      });
      // Needs-you says that it is cut in `truncated`, the board in its lanes: `more` waiting cards, or a `total` of done ones.
      const lanes = (listAt(r.body, 'lanes') ?? []) as Array<{ cards: unknown[]; more?: number; total?: number }>;
      const partOnly = (r.body as { truncated?: unknown }).truncated === true || lanes.some((l) => (l.more ?? 0) > 0);
      // Done cards left out are older ones. They make the count a minimum, but they are no reason to keep a request open.
      const atLeast = partOnly || lanes.some((l) => (l.total ?? 0) > l.cards.length);
      const could = (r.body as { couldNotCheck?: unknown[] })?.couldNotCheck;
      const complete = !partOnly && (!Array.isArray(could) || could.length === 0);
      const hash = sha(items.map((i) => [i.id, i.title]).sort());
      return { read: { readId, kind: 'outcome', measured: true, summary: `${s.label} shows ${atLeast ? 'at least ' : ''}${items.length} item(s)${could?.length ? '; some of its sources could not be checked' : ''}`, detail: items.slice(0, 15).map((i) => `- ${i.title}`).join('\n') }, hash, items, complete };
    } catch { return { read: { readId, kind: 'outcome', measured: false, summary: `could not read ${s.label}` }, hash: null, items: [], complete: false }; }
  }
}

/** PR numbers from texts: `#1234` next to "PR"/"pull", or a github.com/<repo>/pull/N link. */
export function prNumbersIn(text: string, repo: string): number[] {
  const out = new Set<number>();
  const esc = repo.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  for (const m of text.matchAll(new RegExp(`github\\.com/${esc}/pull/(\\d{1,7})`, 'g'))) out.add(Number(m[1]));
  for (const m of text.matchAll(/\b(?:PR|pull request|pull)\s*#?(\d{2,7})\b/gi)) out.add(Number(m[1]));
  return [...out];
}
