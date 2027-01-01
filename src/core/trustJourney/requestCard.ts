/**
 * What a person reads on an approval card, for every kind of request, from one place.
 *
 * One sentence says who would like to do what, to what, and for how long; the agent's own reason stands under it; two
 * buttons answer it. A new kind only adds its words to `cardWords`: the buttons, the place and what the card becomes
 * after the answer are the same for all. A kind without words does not compile, and
 * tests/unit/trust-request-card.test.ts renders every kind.
 *
 * Everything that names something comes from the recorded call, never from the agent's description of it, except the
 * reason, which is quoted as the agent's own words.
 */
import { INSTAR_GITHUB_REPOSITORY, onlyTakesAccessAway, pairedThreadlineApprovalScope, POOLED_THREADLINE_SEND_SERVICE, standingGrantRepositories } from '../../data/effect-kinds.js';
import { BASELINE_REPLACES_NOTICE } from './prDescriptionDiff.js';
import { scrubForStore } from '../durableSecretScrub.js';
import { parseTaskStep, TASK_STEP_TOOL } from './taskStep.js';
import type { TrustChange } from './TrustJourneyStore.js';

/** What the words may look up to name a target. A label only: it never changes what is approved. */
export interface SummaryLookups {
  /** A Threadline peer's display name and fingerprint, by the name or fingerprint the call names. */
  peerProfile?: (agentNameOrFingerprint: string) => { displayName?: string | null; fingerprint?: string | null } | null;
  /** Resolves threadline_ack ackRefs through the server-owned paired-ack ledger. */
  ackPeerProfile?: (input: Record<string, unknown>) => { displayName?: string | null; fingerprint?: string | null } | null;
  /** The conversation a thread id stands for: with whom, since when and about what; null when this computer has none. */
  thread?: (threadId: string) => { agent: string; since?: string | null; subject?: string | null } | null;
  /** What an incident took away, for the card that gives it back. */
  incident?: (incidentId: string) => { service: string; operation: string; previousLevel: string } | null;
  /** The owner's time zone, for days and hours; absent means this computer's. */
  timeZone?: string;
}

export interface CardWords {
  /** Completes both "Juno would like to …" and "Juno may now …": no full stop, no "I". */
  act: string;
  /** Further acts of the same request, each in the form of `act`. */
  also?: string[];
  /** Further lines, each a whole sentence. */
  more?: string[];
  /** A button that opens exactly the thing the sentence is about. */
  link?: { text: string; url: string };
  /**
   * What happens, or to what, is not known, so no request is opened, whatever the reason says. `ask` tells the agent
   * what it can still say; without it nothing it says can help, and `why` tells what stands in the way.
   */
  unclear?: { ask?: string; why: string; /** The whole answer to the agent, where "make a clearer call" would be the wrong advice. */ answer?: string };
}

/** What the agent says a tool does that has no words here, and which field of the call names the thing it is done to. */
export interface StatedAction { act: string; target: string }

/** A word from outside on a card: no control or reordering characters, bounded. */
export const plainWord = (v: string, max = 80): string => v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** The same in quotation marks, so it can never read as the card's own words. */
const q = (v: string, max = 120): string => `"${plainWord(v, max + 1).length > max ? `${plainWord(v, max - 1)}…` : plainWord(v, max)}"`;
const looksLikeFingerprint = (v: string): boolean => /^[0-9a-f]{16,}$/i.test(v);
const text = (v: unknown): v is string => typeof v === 'string' && plainWord(v).length > 0;
const repositoryOf = (v: unknown): string | null => (typeof v === 'string' && v === v.trim() && /^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(v) && !v.endsWith('/.') && !v.endsWith('/..') ? v : null);
const projectName = (repo: string): string => (repo.toLowerCase() === INSTAR_GITHUB_REPOSITORY ? 'Instar' : repo);
/** A day, or a day and hour, as the owner reads it on their own clock; null for anything that is no time. */
export function when(iso: unknown, timeZone: string | undefined, withHour = false): string | null {
  const t = typeof iso === 'string' ? new Date(iso) : null;
  if (!t || !Number.isFinite(t.getTime())) return null;
  const say = (zone: string | undefined): string => {
    const date = t.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(withHour ? {} : { year: 'numeric' as const }), timeZone: zone });
    return withHour ? `${date}, ${t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone }).replace(':00', '').replace(/\u202f/g, ' ')}` : date;
  };
  try { return say(timeZone); } catch { return say(undefined); } // @silent-fallback-ok: an unknown zone name in the settings shows this computer's time
}
/** An address or name that decides who gets something: whole and unchanged, or not at all. */
const whole = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 && plainWord(v, 255) === v.trim() && v.trim().length <= 254 ? v.trim() : null);
const sentence = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}${/[.?!]$/.test(s) ? '' : '.'}`;

const NOT_READABLE = { why: 'what it would change cannot be read from the request' };
/** Settings the owner can turn back in the app or by asking. */
const TAKE_BACK = 'You can take this back at any time.';

/** One person, group, domain or everybody, as a Drive call names them. */
function sharedWith(r: Record<string, unknown>): string | null {
  const type = r.share_type ?? 'user';
  if (type === 'anyone') return 'anyone who has the link';
  const who = type === 'domain' ? r.share_with ?? r.domain : r.share_with ?? r.email;
  const name = whole(who);
  if (!name) return null;
  return type === 'domain' ? `everyone at ${name}` : type === 'group' ? `the group ${name}` : type === 'user' ? name : null;
}
const DRIVE_ROLE: Record<string, string> = { reader: 'see', commenter: 'see and comment on', writer: 'edit' };

/** Google Drive: who gets which access to which file. The call carries only the file's number, so the button opens it. */
function driveWords(action: string, input: Record<string, unknown>, timeZone?: string): CardWords | null {
  const day = (iso: unknown): string | null => when(iso, timeZone);
  const id = typeof input.file_id === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(input.file_id) ? input.file_id : null;
  if (!id) return null;
  const link = { text: 'Look at the file', url: `https://drive.google.com/open?id=${id}` };
  const file = 'a file in your Google Drive';
  if (action === 'set_drive_file_permissions') {
    const role = DRIVE_ROLE[String(input.link_sharing)];
    const more = [
      ...(typeof input.writers_can_share === 'boolean' ? [input.writers_can_share ? 'People who can edit it could also share it with others.' : 'Only you could still share it with others.'] : []),
      ...(typeof input.copy_requires_writer_permission === 'boolean' ? [input.copy_requires_writer_permission ? 'People who can only see it could no longer copy or download it.' : 'People who can only see it could also copy and download it.'] : []),
    ];
    if (role) return { act: `let anyone who has the link ${role} ${file}, until you take it back`, more, link };
    if (input.link_sharing === 'off') return { act: `stop the link to ${file} from working for people you have not named`, more, link };
    return input.link_sharing === undefined && more.length ? { act: `change who can share or copy ${file}`, more, link } : null;
  }
  const until = input.expiration_time === undefined ? 'until you take it back' : day(input.expiration_time) ? `until ${day(input.expiration_time)}` : null;
  const mail = input.send_notification === false ? [] : [`Google tells them by email${text(input.email_message) ? `, with the words ${q(input.email_message)}` : ''}.`];
  if (action !== 'manage_drive_access' || !until) return null;
  switch (input.action) {
    case 'grant': {
      const who = sharedWith(input), role = DRIVE_ROLE[String(input.role ?? 'reader')];
      return who && role ? { act: `let ${who} ${role} ${file}, ${until}`, more: input.share_type === 'anyone' || input.share_type === 'domain' ? [] : mail, link } : null;
    }
    case 'grant_batch': {
      const list = Array.isArray(input.recipients) ? input.recipients : [];
      const lines = list.map((r) => {
        const x = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
        const who = sharedWith(x), role = DRIVE_ROLE[String(x.role ?? 'reader')];
        const end = x.expiration_time === undefined ? '' : day(x.expiration_time) ? ` until ${day(x.expiration_time)}` : null;
        return who && role && end !== null ? `${sentence(who).slice(0, -1)} could ${role} it${end}.` : null;
      });
      return lines.length && lines.every((l): l is string => l !== null)
        ? { act: `share ${file} with ${lines.length === 1 ? 'one more' : `${lines.length} more`}, until you take it back`, more: [...lines, ...mail], link } : null;
    }
    case 'transfer_owner': return whole(input.new_owner_email)
      ? { act: `make ${whole(input.new_owner_email)} the owner of ${file}`, more: ['Only the new owner could give it back to you.'], link } : null;
    // These two name the person only by a number, so nobody could see whose access it is.
    case 'update': return { act: `change somebody's access to ${file}`, unclear: { why: 'it names the person only by a number. The call "grant" with the address of the person shows who gets which access' } };
    case 'revoke': return onlyTakesAccessAway(`mcp__google-workspace__${action}`, input) ? { act: `take away one person's access to ${file}`, link } : { act: `take away somebody's access to ${file}`, unclear: { why: 'it holds more than the file and the access to end. With only "file_id" and "permission_id" it needs no approval' } };
    default: return null;
  }
}

/** What another agent may do at each trust level (AgentTrustManager's table), in words. */
const PEER_LEVEL: Record<string, (me: string) => string> = {
  untrusted: (me) => `only see whether ${me} is there`,
  verified: (me) => `write to ${me} and ask it things`,
  trusted: (me) => `write to ${me}, give it tasks and share files with it`,
  autonomous: (me) => `write to ${me}, give it tasks, share files with it and start work of its own there`,
};

function threadlineWords(me: string, action: string, input: Record<string, unknown>, lookups: SummaryLookups): CardWords | null {
  // For a fingerprint only the profile that carries it counts, never an entry that merely has it as its name.
  const nameOf = (ref: unknown): string | null => {
    if (!text(ref)) return null;
    let p: { displayName?: string | null; fingerprint?: string | null } | null = null;
    try { p = lookups.peerProfile?.(ref.trim()) ?? null; } catch { p = null; } // @silent-fallback-ok: a failed lookup names the agent by what the call gave
    if (p && looksLikeFingerprint(ref.trim()) && p.fingerprint !== ref.trim()) p = null;
    const name = p?.displayName ? plainWord(p.displayName) : '';
    if (name && !looksLikeFingerprint(name)) return name;
    return looksLikeFingerprint(ref.trim()) ? `the agent with the number ${ref.trim().slice(0, 8).toLowerCase()}` : `the agent ${q(ref)}`;
  };
  switch (action) {
    case 'threadline_send': {
      const who = nameOf(input.agentId);
      return who ? { act: `send ${who} a message`, ...(text(input.message) ? { more: [`It begins: ${q(input.message, 200)}`] } : {}) } : null;
    }
    case 'threadline_ack': {
      let peer: { displayName?: string | null; fingerprint?: string | null } | null = null;
      try { peer = lookups.ackPeerProfile?.(input) ?? null; } catch { peer = null; } // @silent-fallback-ok: a failed lookup leaves the sentence without a name
      const name = peer?.displayName ? plainWord(peer.displayName) : '';
      return { act: `tell ${name && !looksLikeFingerprint(name) ? name : 'another agent'} that its message has arrived` };
    }
    case 'threadline_delete': {
      // The call carries only the number of the conversation, so whose it is comes from the record it would delete.
      let t: ReturnType<NonNullable<SummaryLookups['thread']>> = null;
      try { t = text(input.threadId) ? lookups.thread?.(input.threadId) ?? null : null; } catch { t = null; } // @silent-fallback-ok: unread counts as not found, and the call goes back
      const who = nameOf(t?.agent), since = when(t?.since, lookups.timeZone);
      if (!t || !who) return { act: 'delete a conversation with another agent', unclear: { why: 'the conversation it names is not found here, so nobody could see which one would be gone' } };
      return { act: `delete the conversation with ${who}${since ? ` that began on ${since}` : ''}`,
        more: [...(text(t.subject) && !holdsSecret(t.subject) ? [`It is about ${q(t.subject)}.`] : []), "This can't be undone."] };
    }
    case 'threadline_trust': {
      const who = nameOf(input.fingerprint ?? input.agent), may = PEER_LEVEL[String(input.level)];
      if (input.action === 'grant' && who && may) return { act: `let ${who} ${may(me)}, from now on without asking you`, more: [TAKE_BACK] };
      return input.action === 'revoke' && who ? { act: `take back the trust given to ${who}` } : null;
    }
    case 'threadline_pair': {
      const who = nameOf(input.fingerprint);
      const both = 'so that the two can write to each other';
      if (input.action === 'invite') return { act: `invite ${who ?? 'another agent'} to connect, ${both}` };
      if (input.action === 'start' && who) return { act: `connect with ${who}, another agent, ${both}` };
      return input.action === 'deny' && who ? { act: `look up how to refuse the connection with ${who}` } : null; // the tool only answers with the way; a person refuses
    }
    case 'threadline_request_secret': return text(input.label) ? { act: `make a one-time link where somebody can enter ${q(input.label)} safely` } : null;
    default: return null;
  }
}

function pullRequestWords(action: string, input: Record<string, unknown>, title: string | undefined): CardWords | null {
  const m = /(?:^|_)(create|open|update|edit|merge|close)_(?:pull_request|pr)$/.exec(action);
  const repo = repositoryOf(input.repository_full_name);
  if (!m || !repo) return null;
  const verb = m[1] === 'open' ? 'create' : m[1] === 'edit' ? 'update' : m[1]!;
  const n = [input.pr_number, input.pull_number, input.number].find((x) => typeof x === 'number' && Number.isSafeInteger(x) && x > 0) as number | undefined;
  const where = projectName(repo);
  if (verb === 'create') return text(input.title) ? { act: `put up a change to ${where} for review: ${q(input.title)}` } : null;
  if (n === undefined) return null;
  const what = title ? `: ${q(title)}` : ` (number ${n})`;
  const link = { text: 'Look at the change', url: `https://github.com/${repo}/pull/${n}` };
  if (verb === 'merge') return { act: `add a finished change to ${where}${what}`, link };
  if (verb === 'close') return { act: `close a proposed change to ${where} without using it${what}`, link };
  const parts = [...(text(input.title) ? [`The new title: ${q(input.title)}`] : []), ...(text(input.body) ? [`The new description begins: ${q(input.body, 200)}`] : []),
    ...(input.state === 'closed' ? ['It would be closed without being used.'] : [])];
  return { act: `edit a proposed change to ${where}${what}`, ...(parts.length ? { more: parts } : {}), link };
}

/** A tool this program has its own words for. If they do not fit the call, the call itself is not in order. */
const HAS_WORDS = /^(?:manage_drive_access|set_drive_file_permissions)$|(?:^|_)(?:create|open|update|edit|merge|close)_(?:pull_request|pr)$/;
const SECRET_NAME = /(?:token|secret|password|passwd|pwd|api[_-]?key|credential|cookie|authorization)s?$/i;
const HOLDS_SECRET = 'it passes on something that looks like a password or a key, which never stands on a card';
const MAX_STATED_CHARS = 160;
const holdsSecret = (s: string): boolean => scrubForStore(s).redactions.length > 0;

/** Every value a call passes on, one line each and whole; or why that cannot stand on a card. */
function valuesOf(input: Record<string, unknown>): { lines: string[]; values: Map<string, string[]> } | { why: string } {
  const lines: string[] = [], values = new Map<string, string[]>();
  for (const [key, raw] of Object.entries(input)) {
    if (raw === null || raw === undefined) continue;
    const list = Array.isArray(raw) ? raw : [raw];
    const name = plainWord(key.replace(/[_-]+/g, ' '), 40);
    if (SECRET_NAME.test(key) || holdsSecret(JSON.stringify({ [key]: raw }))) return { why: HOLDS_SECRET };
    if (!list.every((v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) return { why: `"${name}" has several parts, which a card cannot show whole` };
    const shown = list.map((v) => (typeof v === 'boolean' ? (v ? 'yes' : 'no') : plainWord(String(v), 201)));
    if (shown.join(', ').length > 200) return { why: `"${name}" is too long to show whole on a card` };
    lines.push(`${name.charAt(0).toUpperCase()}${name.slice(1)}: ${shown.join(', ')}`);
    const said = list.flatMap((v, i) => (typeof v !== 'boolean' && shown[i] ? [shown[i]!] : []));
    if (said.length) values.set(key, said);
  }
  if (lines.length > 12) return { why: 'it passes on too much to show whole on a card' };
  return values.size ? { lines, values } : { why: 'the call does not name what it is about' };
}

/** The agent's words for an action and what it is done to; null when either is missing or the words do not fit. */
export function statedAction(action: unknown, target: unknown): StatedAction | null {
  const act = cleanAction(action);
  return act && typeof target === 'string' && target.length > 0 && target.length <= 200 ? { act, target } : null;
}
/** The agent's words for an action, completing "Juno would like to …"; null when they say nothing or hold a secret. */
export function cleanAction(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = plainWord(raw, MAX_STATED_CHARS + 1).replace(/["“”]/g, "'").replace(/[.!?\s]+$/, '');
  return s.length >= 8 && s.length <= MAX_STATED_CHARS && !holdsSecret(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : null;
}

const QUANTITY = /(?:^|_)(?:minutes?|mins?|seconds?|secs?|hours?|days?|weeks?|months?|years?|duration|timeout|delay|count|amount|quantity|size|length|limit|max|min|page|offset|depth|price|cost|percent|width|height|version|priority)$/i;
/**
 * Does the sentence name the thing, by the value of the field the agent says names it? Every value of that field has to
 * stand there. A bare number has to follow the name of its field ("bed 3"): "for 10 minutes" says how long, not to what.
 */
function namesTarget(s: string, field: string, values: string[] | undefined): boolean {
  const key = field.replace(/([a-z0-9])([A-Z])/g, '$1_$2');
  if (!values || QUANTITY.test(key)) return false;
  const word = (x: string): string => `(?<![\\p{L}\\p{N}])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`;
  const name = key.replace(/(?:^|_)(?:ids?|numbers?|no|nr)$/i, '').split('_').at(-1)!.replace(/s$/i, '').replace(/[^\p{L}\p{N}]/gu, '') || '(?:id|number)';
  return values.every((v) => (/^\d+$/.test(v) ? new RegExp(`(?<![\\p{L}\\p{N}])${name}(?:s|es)?(?:[\\s,#:&\\d]|and|number)*?${word(v)}`, 'iu').test(s) : new RegExp(word(v), 'iu').test(s)));
}

/** A tool without words here: the agent says what happens and to what, and every value of the call stands below it. */
function statedWords(me: string, service: string, does: string, effectKind: string, input: Record<string, unknown>, stated?: StatedAction): CardWords {
  const tool = service ? `use ${q(service)} for ${q(does)}` : `use ${q(does)}`;
  // A field of a sign-in page can hold a password under any name, so no value of such a call is shown, and the card says so.
  if (effectKind.endsWith('.sign-in')) {
    const site = stated && /^(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})\/?$/i.exec(stated.target)?.[1]?.toLowerCase();
    if (!site || site.length > 100) return { act: 'type into a sign-in page', unclear: { why: 'the card must name the site you sign in at', ask: '"action": "sign in at library.example" and "target": "library.example", each with the address of the real site and nothing that is typed there' } };
    return { act: `sign in at ${site}`, more: [`What ${me} types isn't shown here, because it can be a password. The site's name comes from ${me}. Instar can't check it.`] };
  }
  const v = valuesOf(input);
  if ('why' in v) return { act: tool, unclear: { why: v.why } };
  if (![...v.values.keys()].some((k) => !QUANTITY.test(k))) return { act: tool, unclear: { why: 'the call does not name what it is done to' } };
  // Every number and address it states must stand in the call: "for 20 minutes" is not said about a call with 10.
  const all = [...v.values.values()].flat();
  const numbers = new Set(all.flatMap((x) => (x.match(/\d+/g) ?? []).map(Number)));
  const invents = (s: string): boolean => (s.match(/\d+/g) ?? []).some((n) => !numbers.has(Number(n)))
    || (s.match(/\S*(?:@|:\/\/)\S*/g) ?? []).some((a) => !all.some((x) => x.toLowerCase().includes(a.toLowerCase().replace(/[.,;:!?)]+$/, ''))));
  if (!stated || !namesTarget(stated.act, stated.target, v.values.get(stated.target)) || invents(stated.act)) {
    return { act: tool, unclear: { why: 'the card must say in plain words what happens and to what, with nothing that is not in the call',
      ask: `"action", which completes "… would like to …" in plain words, and "target", the field of the call that names what it is done to (one of: ${[...v.values.keys()].filter((k) => !QUANTITY.test(k)).slice(0, 6).map((k) => plainWord(k, 40)).join(', ')}). The action names that thing as the call does, a number behind its name, like "bed 3" (${v.lines.slice(0, 3).map((l) => l.slice(0, 60)).join('; ')})` } };
  }
  return { act: stated.act, more: [`For this it uses ${q(does)}${service ? ` from ${q(service)}` : ''}, with exactly this:`, ...v.lines,
    ...(effectKind.endsWith('.delete') ? ['This deletes something.'] : [])] };
}

function oneActionWords(me: string, change: Extract<TrustChange, { kind: 'one-action' }>, lookups: SummaryLookups, title?: string, stated?: StatedAction): CardWords {
  let input: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(change.input);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) input = parsed as Record<string, unknown>;
  } catch { /* @silent-fallback-ok: an unreadable input has no exact target, so it gets the words that say so */ }
  if (change.toolName === TASK_STEP_TOOL) {
    const s = parseTaskStep(input);
    if (!s) return { act: 'sign a file', unclear: NOT_READABLE };
    return { act: `release ${plainWord(s.target)} to ${plainWord(s.destination)}, signed in the name of ${plainWord(s.signer)}`,
      more: [...(input.mayHaveRun === true ? ['An earlier attempt may have finished; this replaces it.'] : []), `An approval counts until ${when(s.notAfter, lookups.timeZone, true)}.`] };
  }
  const parts = change.toolName.split('__');
  const mcp = parts.length >= 3 && parts[0] === 'mcp';
  const service = mcp ? parts[1]! : '';
  const action = mcp ? parts.slice(2).join('_') : change.toolName;
  const known = service === 'threadline' ? threadlineWords(me, action, input, lookups)
    : /github/.test(action) || service === 'github' ? pullRequestWords(action, input, title)
    : driveWords(action, input, lookups.timeZone);
  // A password or key in the call would stand on the card, or in the exact request below it on the phone.
  if (known) return holdsSecret(change.input) ? { ...known, more: undefined, unclear: { why: HOLDS_SECRET } } : known;
  const readable = (v: string): string => plainWord(v.replace(/[_-]+/g, ' '), 60);
  const does = readable(service && action.startsWith(`${service}_`) ? action.slice(service.length + 1) : action);
  if (service === 'threadline' || HAS_WORDS.test(action)) return { act: `use ${q(readable(service || action))}${service ? ` for ${q(does)}` : ''}`, unclear: { why: 'the call does not say exactly what it is about, or asks for something this tool does not know' } };
  return statedWords(me, readable(service), does, change.effectKind, input, stated);
}

const OPERATION: Record<string, string> = { read: 'look at things', write: 'add things', modify: 'change things', delete: 'delete things' };

/** One effect of a settings change, from the server's own comparison (TrustRaiseGuard), in the form of `act`. */
export function raiseAct(raise: string): string {
  const say = (re: RegExp, to: (m: RegExpExecArray) => string): string | null => { const m = re.exec(raise); return m ? to(m) : null; };
  const label = (key: string): string => q(key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase());
  const does = (op: string): string => OPERATION[op] ?? `use ${q(op)}`;
  // The named ones first: a general pattern below would also match them.
  return ({
      'risky commands without asking first': 'throw away unsaved work, overwrite saved versions of code and delete data from a database without asking you',
      'approving its own evolution proposals': 'approve its own ideas for changing how it works',
      'implementing evolution proposals on its own': 'carry out its own ideas for changing how it works',
      'turning off the external-operation gate': 'switch off the check before it uses outside services',
      'turning off the emergency-stop sentinel': 'switch off the program that listens for your emergency stop',
      'removing every per-service limit': 'remove all limits you set for single services',
      'turning off the input guard': 'switch off the check for messages that pretend to come from you',
      'turning off the response review': 'switch off the check of its answers before you see them',
      'putting the response review into observe-only': 'let the check of its answers only take notes and stop nothing',
    } as Record<string, string>)[raise]
    ?? say(/^(?:unblocking|allowing) (\w+) on (.+)$/, (m) => `${does(m[1]!)} in ${q(m[2]!)}, which is blocked today`)
    ?? say(/^no longer asking before (\w+) on (.+)$/, (m) => `${does(m[1]!)} in ${q(m[2]!)} without asking you first`)
    ?? say(/^letting (.+) make changes/, (m) => `change things in ${q(m[1]!)}, where it can only look today`)
    ?? say(/^turning off the (.+) guard$/, (m) => `switch off its protection ${label(m[1]!)}`)
    ?? say(/^replacing the settings of the (.+) guard/, (m) => `replace the settings of its protection ${label(m[1]!)}, which may switch it off`)
    ?? say(/^putting the (.+) guard into dry run$/, (m) => `let its protection ${label(m[1]!)} only take notes and stop nothing`)
    ?? `change its settings: ${plainWord(raise, 200)}`;
}

/** The words of one request. `raises` is what it would widen now; `title` is the change's own title, read by the server. */
export function cardWords(me: string, change: TrustChange, raises: string[] = [], lookups: SummaryLookups = {}, title?: string, stated?: StatedAction): CardWords {
  switch (change.kind) {
    case 'one-action': return oneActionWords(me, change, lookups, title, stated);
    case 'trust-grant': {
      const op = OPERATION[change.operation] ?? change.operation;
      const repos = standingGrantRepositories(change.service, change.operation);
      const scope = pairedThreadlineApprovalScope(change.service, change.operation, change.level);
      const pooled = change.service === POOLED_THREADLINE_SEND_SERVICE;
      if (scope) {
        return { act: 'send ordinary messages to agents it is connected with, from now on without asking you', more: [pooled
          ? 'This counts on all of its computers. After you take it back, a computer that has not heard of it yet may still send.'
          : 'This also counts for agents you connect later.', TAKE_BACK] };
      }
      const how: Record<string, string> = { 'approve-always': 'when you say yes, every time', 'approve-first': 'when you say yes first', log: 'from now on without asking you, and keep a list of what it did', autonomous: 'from now on without asking you' };
      const where = repos.length ? `in proposed changes to ${repos.map(projectName).join(' and ')}` : `in ${q(change.service)}`;
      return { act: `${op} ${where} ${how[change.level] ?? `at the level ${q(change.level)}`}`, more: [TAKE_BACK] };
    }
    case 'autonomy-profile': return { act: 'work more freely from now on', more: [
      ...raises.filter((r) => !r.startsWith('agent autonomy ')).map((r) => `It could ${raiseAct(r)}.`),
      ...(raises.some((r) => r.startsWith('agent autonomy ')) ? ['It would start and finish more work without checking with you first.'] : []), TAKE_BACK] };
    case 'config-patch': {
      const [act, ...also] = raises.map(raiseAct);
      return act ? { act, ...(also.length ? { also } : {}), more: [TAKE_BACK] } : { act: 'change its own settings', unclear: NOT_READABLE };
    }
    case 'slack-role': return { act: `give ${plainWord(change.displayName)} ${change.role === 'owner' ? 'owner' : change.role === 'admin' ? 'administrator' : plainWord(change.role, 40)} access to ${me} through Slack`, // the agent's own list, nothing in Slack itself
      ...(change.role === 'owner' || change.role === 'admin' ? { more: [`Then ${me} follows what this person asks there.`] } : {}) };
    case 'board-policy': return change.policy === 'every-agent-card'
      ? { act: 'ask you again about each of its own work cards' }
      : { act: 'start its own work cards from now on without asking you about each one', unclear: { why: 'a yes to this could not be carried out',
        answer: 'Nothing was asked: a yes to this kind of request can no longer be carried out. POST /trust/board-policy-bound builds the request that can. It names each waiting work card, and the owner approves it with Face ID in the app.' } };
    // The server wrote these words with the exact list, and their hash is in the change.
    case 'board-policy-bound': return { act: 'start new work cards of its own from now on without asking you', more: [
      'This counts for cards that stay inside its own projects, like checking, building or repairing something. Cards that would send, pay or publish something outside still wait for your yes.', ...change.cardText.split('\n').filter((l) => l.trim().length > 0)] };
    case 'trust-recovery': {
      const was = lookups.incident?.(change.incidentId) ?? null;
      return was
        ? { act: `${OPERATION[was.operation] ?? was.operation} in ${q(was.service)} again as before its mistake`, more: [`${me} lost this permission after a mistake.`, TAKE_BACK] }
        : { act: 'have back the rights it lost after a mistake', unclear: NOT_READABLE };
    }
    case 'pr-description-diff': {
      // Too long for the card: the page that the server made with every line of it, whose hash is in the change.
      const page = change.fullDiff ? /https?:\/\/\S+$/.exec(change.entries[0] ?? '')?.[0] : undefined;
      return {
        act: `change the text of a proposed change to ${projectName(change.repository)}: "${change.title}"`,
        more: [...(change.split ? [`This is part ${change.split.part + 1} of ${change.split.of}.`] : []),
          ...(page ? ['Too much changes to show it here. The button opens all of it.'] : ['This is what changes:', ...change.entries]),
          ...(change.replaces?.length ? [BASELINE_REPLACES_NOTICE] : [])],
        link: page ? { text: 'Read what changes', url: page } : { text: 'Look at the change', url: `https://github.com/${change.repository}/pull/${change.prNumber}` } };
    }
  }
}

export const APPROVE_LABEL = 'Approve';
export const NOT_NOW_LABEL = 'Not now';
export const NO_LONGER_NEEDED = 'No longer needed.';
/** Nobody answered: the agent may still need it, so it does not say "no longer needed". */
export const TIME_RAN_OUT = 'Not answered in time. Nothing was approved.';
export const AGAIN_LABEL = 'Ask me again';
export const CANNOT_ASK_AGAIN = 'This can\'t be asked again. Write to me if you still want it.';
export const NOT_APPROVED = 'Not approved. Nothing was changed.';
export const OTHERS_READ_TEXT = 'I need a decision from you.';
export const OTHERS_READ_BUTTON = 'Open it';

export const MAX_REASON_CHARS = 240;
/** The agent's own sentence, cleaned; null when it says nothing or holds a password or key. */
export function cleanReason(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = plainWord(raw, MAX_REASON_CHARS + 1).replace(/["“”]/g, "'");
  return s.length >= 8 && s.length <= MAX_REASON_CHARS && !holdsSecret(s) ? s : null;
}

/** What a call types into a sign-in page, so that no sentence about it repeats it. One or two characters say nothing. */
export function typedValues(change: TrustChange): string[] {
  if (change.kind !== 'one-action' || !change.effectKind.endsWith('.sign-in')) return [];
  const input = JSON.parse(change.input) as { text?: unknown; fields?: unknown };
  const fields = Array.isArray(input.fields) ? input.fields.map((f) => (f as { value?: unknown } | null)?.value) : [];
  return [input.text, ...fields].filter((v): v is string => typeof v === 'string' && v.trim().length > 2).map((v) => v.trim());
}

/** The text above the buttons, line by line: the request, the reason, and what else counts, with an empty line between them. */
export function cardLines(who: string, w: CardWords, reason?: string | null): string[] {
  const more = [...(w.also ?? []).map((a) => `${who} would also like to ${a}.`), ...(w.more ?? [])];
  return [`${who} would like to ${w.act}.`, ...(reason ? ['', `Why: "${reason}"`] : []), ...(more.length ? ['', ...more] : [])];
}

/** What the card becomes after a yes. `done`: the server made the change itself; otherwise the agent may now do it once. */
export function approvedText(who: string, w: CardWords, done: boolean): string {
  return `${done ? 'Done' : 'Approved'}. ${[w.act, ...(w.also ?? [])].map((a, i) => `${who} may ${i ? 'also' : 'now'} ${a.replace(/,? from now on/, '')}.`).join(' ')}`;
}
/** What the card becomes when nothing was granted: its first sentence stays above the result, so it still says what it was about. */
export function settledText(who: string, w: CardWords | null, result: string): string {
  return w && !w.unclear ? `${cardLines(who, w)[0]}\n\n${result}` : result;
}
export const FAILED_TEXT = "Approved, but it did not work. I don't know yet whether anything changed.";
