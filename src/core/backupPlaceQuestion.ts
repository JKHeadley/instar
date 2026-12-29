/**
 * Where nobody can check who reads the address of the agent's copy, its owner decides: one tap on a Work Board card.
 *
 * The card is an ordinary one that the server writes itself. A yes counts only for the exact words the server would
 * write now: this address, this list of contents, this owner. Hold, Reopen, closing or withdrawing takes it back.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { WorkBoardService } from './WorkBoardService.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** 'yes': the owner said so. 'ask': the card decides and holds no yes. 'failed': the card could not be written or read. 'no-board': this agent has no Work Board now. */
export type PlaceAnswer = 'yes' | 'ask' | 'failed' | 'no-board';
/** The owner's answer for an address. `onlyTakenBack`: the server asked for a sign-in, so no card is made; 'ask' then means that the owner took their yes back or closed the card. */
export type OwnerSays = (remote: string, onlyTakenBack: boolean) => PlaceAnswer;

const SERVER = { kind: 'agent', server: true } as const;
const DONE_ITEM = 'place-is-private-';
const CONTENTS = 'its memory, your conversations, chat attachments, settings and identity files';

/** The address without anything that signs in: no user name or password on the web, no password over ssh. Null when it cannot be shown whole, or holds a character that could put other words on the card. */
export function shownAddress(remote: string): string | null {
  const whole = (text: string) => (/^[!-~]{1,200}$/.test(text) ? text : null);
  if (/[?#]/.test(remote)) return null;
  if (/^git@/.test(remote)) return whole(remote);
  try {
    const u = new URL(remote);
    u.password = '';
    if (u.protocol === 'https:') u.username = '';
    return whole(u.href);
  } catch {
    return null; // @silent-fallback-ok: an address that cannot be read cannot be shown, so nobody can say yes to it
  }
}

/**
 * This computer's note. `place`: the address the copy went to last or, once the owner was asked, the one a push named
 * last (hashed). `changes`: how often it changed since the first question. `asked`: the owner has had the question here.
 * `signedIn`: the last clear answer there was a sign-in, and a copy arrived behind it; never kept once the owner was asked.
 * `computer`: the name that stands on the card, so that a new name does not end a yes.
 */
interface Note { place: string; changes: number; asked: boolean; signedIn?: true; computer?: string | null }
const noteFile = (stateDir: string) => path.join(stateDir, 'state', 'machine-local', 'backup-place-question.json');
const sha = (text: string) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
const placeOf = (remote: string) => sha(shownAddress(remote) ?? '');

/** Null when there is no note. Throws when it cannot be read. */
function readNote(stateDir: string): Note | null {
  let text: string;
  try { text = fs.readFileSync(noteFile(stateDir), 'utf-8'); }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null; // @silent-fallback-ok: no note yet
    throw err;
  }
  const v = JSON.parse(text) as Partial<Note>;
  if (typeof v.place !== 'string' || !Number.isInteger(v.changes) || typeof v.asked !== 'boolean') throw new Error('The note about the address of the copy cannot be read.');
  return v as Note;
}

function writeNote(stateDir: string, note: Note): void {
  SafeFsExecutor.atomicWriteFileSync(noteFile(stateDir), JSON.stringify(note), { operation: 'backupPlaceQuestion:note', mode: 0o600 }); /* state-registry: backup-place-question */
}

/** From the first question on, only the owner's yes lets a copy out. A note that cannot be read counts as asked. */
export function placeQuestionApplies(stateDir: string): boolean {
  try { return readNote(stateDir)?.asked === true; } catch { return true; /* @silent-fallback-ok: the strict side */ }
}

/** Before every push and at every new address: once asked, another address ends an earlier yes, whoever can read that one. Before, it ends what a sign-in there had shown. */
export function noteAddress(stateDir: string, remote: string): void {
  let note: Note | null;
  try { note = readNote(stateDir); } catch { return; /* @silent-fallback-ok: a damaged note never leads to an old yes */ }
  if (!note || note.place === placeOf(remote)) return;
  if (note.asked) writeNote(stateDir, { place: placeOf(remote), changes: note.changes + 1, asked: true });
  else if (note.signedIn) writeNote(stateDir, { ...note, signedIn: undefined });
}

/**
 * The address gave another answer than a sign-in. Open to everybody or moved: that a copy went there before counts no
 * longer, and the owner's yes ends where everybody can read. Any other answer ends only what a sign-in had shown.
 */
export function noteNoSignIn(stateDir: string, who: 'anyone' | 'moved' | 'unknown'): void {
  let note: Note | null;
  try { note = readNote(stateDir); } catch { return; /* @silent-fallback-ok: a damaged note holds nothing that counts */ }
  if (note?.asked) { if (who === 'anyone') writeNote(stateDir, { ...note, changes: note.changes + 1 }); }
  else if (who !== 'unknown') writeNote(stateDir, { place: '', changes: 0, asked: false });
  else if (note?.signedIn) writeNote(stateDir, { ...note, signedIn: undefined });
}

/** The copy arrived at this address. `signedIn`: just before, the server asked for a sign-in. */
export function noteSent(stateDir: string, remote: string, signedIn: boolean): void {
  const note = readNote(stateDir);
  if (note?.asked) return;
  const same = note?.place === placeOf(remote);
  if (same && (note.signedIn || !signedIn)) return;
  writeNote(stateDir, { place: placeOf(remote), changes: 0, asked: false, ...(signedIn && shownAddress(remote) && { signedIn }) });
}

/** The last copy went to exactly this address behind a sign-in, nothing else was seen there since, and the owner was never asked. */
export function sentSignedInLast(stateDir: string, remote: string): boolean {
  try {
    const note = readNote(stateDir);
    return !!note?.signedIn && !note.asked && !!shownAddress(remote) && note.place === placeOf(remote);
  } catch {
    return false; // @silent-fallback-ok: the strict side
  }
}

/** A copy that begins now has gone nowhere yet. */
export function noteBeginning(stateDir: string): void {
  if (!fs.existsSync(noteFile(stateDir))) writeNote(stateDir, { place: '', changes: 0, asked: false });
}

/**
 * Did the last copy go to exactly this address? Null for an installation from before the note, until its next copy
 * has arrived: Git keeps no record of where a push went, so nobody can tell.
 */
export function sentHereLast(stateDir: string, remote: string): boolean | null {
  const note = readNote(stateDir);
  return note && !note.asked && note.place === placeOf(remote);
}

export interface PlaceQuestionDeps {
  stateDir: string;
  machineId: string;
  computer: string | null;
  svc: WorkBoardService | null;
  owner: string;
  ensureConversation?: (cardId: string) => void;
}

type Card = NonNullable<ReturnType<WorkBoardService['view']>>['card'];
/** The board counts an approval of the card's present words, and it is this owner's own tap. */
function ownersTap(c: Card, owner: string): boolean {
  const by = c.approvedBy?.by as { kind?: string; personKey?: string } | undefined;
  return c.approvalValid && c.approvedBy?.source === 'tap' && by?.kind === 'person' && by.personKey === owner;
}

/**
 * Did the owner take their yes for this address back, or close the card? 'yes' when nothing speaks against a copy: there is
 * no card, or it only waits. A reopened card waits too, so the owner's taps decide, not the status: a Reopen or a withdrawal
 * holds until the board counts an approval that came after it. A reopened card gets its words anew, because until then the
 * board counts the old approval and takes no other one.
 */
export function ownerTookPlaceBack(remote: string, d: PlaceQuestionDeps): PlaceAnswer {
  const shown = shownAddress(remote);
  if (!d.svc) return 'failed';
  if (!shown) return 'yes'; // never on a card
  try {
    const c = d.svc.view(cardIdOf(sha(d.machineId), shown))?.card;
    if (!c) return 'yes';
    const stop = c.taps.map((t) => t.action === 'reopen' || t.action === 'withdraw-approval').lastIndexOf(true);
    const stopped = stop >= 0 && !(ownersTap(c, d.owner) && c.taps.findIndex((t) => t.id === c.approvedBy?.id) > stop);
    if (stopped && c.approvalValid && askOwnerAboutPlace(remote, d) === 'failed') return 'failed';
    return stopped || c.holds.length || c.redacted || c.unknown.length || c.archives.some((id) => id !== c.agentWithdrawal?.id) ? 'ask' : 'yes';
  } catch {
    return 'failed'; // @silent-fallback-ok: the caller sends nothing then
  }
}

/** Reads the owner's answer for this address, and writes the question where it does not stand yet. */
export function askOwnerAboutPlace(remote: string, d: PlaceQuestionDeps): PlaceAnswer {
  const shown = shownAddress(remote);
  if (!d.svc || !shown) return 'failed';
  try {
    const place = placeOf(remote);
    const cardId = cardIdOf(sha(d.machineId), shown);
    const before = d.svc.view(cardId)?.card;
    let note: Note | null = null;
    let lost = false;
    try { note = readNote(d.stateDir); } catch { lost = true; /* @silent-fallback-ok: a damaged note leads to a new question, never to an old yes */ }
    if (lost || (before?.created && !note?.asked)) note = { place: '', changes: crypto.randomInt(1000, 9999), asked: true };
    // Another address in between ends an earlier yes, also when the first one comes back.
    const changes = note?.asked ? note.changes + (note.place === place ? 0 : 1) : 0;
    // The note stands before the card does: nobody ever answers a question that this computer could forget.
    const computer = note?.asked && note.place === place && note.computer !== undefined ? note.computer : d.computer;
    if (!note?.asked || note.place !== place || note.computer === undefined) writeNote(d.stateDir, { place, changes, asked: true, computer });
    const words = questionWords(shown, { ...d, computer }, changes + (before?.reopens.length ?? 0));
    if (!before?.created) {
      if (!d.svc.createCard(SERVER, words, { cardId }).ok) return 'failed';
      d.ensureConversation?.(cardId);
      return 'ask';
    }
    const c = before;
    const same = c.title === words.title && c.need === words.need && c.outward && (c.carrier as { personKey?: string }).personKey === d.owner;
    if (!same) {
      d.svc.edit(SERVER, cardId, words, { serverOwnedRewrite: true });
      return 'ask';
    }
    const yes = ownersTap(c, d.owner) && !c.holds.length && !c.archives.length && !c.redacted && !c.unknown.length;
    return yes ? 'yes' : 'ask';
  } catch {
    return 'failed'; // @silent-fallback-ok: the caller sends nothing then
  }
}

const cardIdOf = (machine: string, shown: string) => `wc_${sha(`backup-place\n${machine}\n${shown}`)}`;
const TITLE = "Is this place for your agent's copy private? ";
const standing = (shown: string) => [
  `Your agent wants to keep a copy at ${shown}. The copy holds ${CONTENTS}.`,
  'We could not check who can read this address. Approve only if you know that nobody else can.',
  'Your approval counts from the moment you press it. You can take it back at any time: press Reopen or Put on hold on this card, and no further copy is sent. What was sent before stays there.',
].join('\n\n');

function questionWords(shown: string, d: PlaceQuestionDeps, round: number): { title: string; need: string; doneWhen: unknown[]; carrier: { personKey: string }; outward: true; links: [] } {
  return {
    title: TITLE + shown,
    need: [standing(shown), ...(d.computer ? [`Computer: ${d.computer}.`] : []), ...(round ? [`Asked again (${round}).`] : [])].join('\n\n'),
    // The owner carries it, so a yes starts no session; `outward` makes it need this tap under every board setting.
    doneWhen: [{ id: DONE_ITEM + sha(d.machineId), text: 'You said that this place is private', certify: 'agent-may-certify' }],
    carrier: { personKey: d.owner }, outward: true, links: [],
  };
}

/**
 * After the owner's tap: a yes finishes the card, so it does not stay on their list. Only the server's own card: its id is
 * the hash of the computer and the address it names (no caller can choose a card's id), and it still says the server's words.
 */
export function finishPlaceQuestion(svc: WorkBoardService, cardId: string): void {
  const c = svc.view(cardId)?.card;
  if (!c || c.done || !c.approvalValid || c.doneWhen.length !== 1 || !c.doneWhen[0].id.startsWith(DONE_ITEM) || !c.title.startsWith(TITLE)) return;
  const itemId = c.doneWhen[0].id;
  const shown = c.title.slice(TITLE.length);
  if (cardId !== cardIdOf(itemId.slice(DONE_ITEM.length), shown) || !c.need.startsWith(standing(shown))) return;
  if (svc.addEvidence(SERVER, cardId, { itemId, text: 'You said that this place is private. Press Reopen to take it back.' }).ok) svc.claimDone(SERVER, cardId);
}
