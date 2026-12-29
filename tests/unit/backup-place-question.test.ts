/**
 * The owner's yes to an address nobody can check: it counts for the exact words the server would write now, on the real
 * Work Board service, and every way of taking it back counts at once.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { askOwnerAboutPlace, finishPlaceQuestion, noteAddress, noteNoSignIn, ownerTookPlaceBack, placeQuestionApplies, type PlaceQuestionDeps } from '../../src/core/backupPlaceQuestion.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { sha256Hex, workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';

const SHED = 'git@garden-shed:copy.git';
const BARN = 'git@garden-barn:copy.git';
let dir: string, owner: string, svc: WorkBoardService, deps: PlaceQuestionDeps, journal: UnionEntry[];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'place-question-'));
  owner = 'sam';
  journal = [];
  let clock = Date.parse('2026-11-12T20:00:00Z');
  svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: (clock += 1000), logical: 0, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data || !workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'skipped' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => clock, settings: () => resolveWorkBoardSettings({}), ownerPersonKey: () => owner,
    detectCredential: () => null, dayOf: () => ({ day: '2026-11-12', resetsAt: '2026-11-13T00:00:00.000Z' }), displayName: (k) => k,
  });
  deps = { stateDir: dir, machineId: 'm_a', computer: null, svc, owner };
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/backup-place-question.test.ts' }); });

const ask = (address = SHED) => askOwnerAboutPlace(address, { ...deps, owner });
const card = (part = 'garden-shed') => svc.cardIds().map((id) => svc.view(id)!).find((v) => v.card.title.includes(part))!;
const tap = (body: Record<string, unknown>, part?: string) => {
  const c = card(part).card;
  const by: WorkPrincipal = { kind: 'person', personKey: owner, proof: 'presence', isOwner: true };
  const r = svc.tap(by, c.cardId, { materialHash: c.materialHash, titleHash: sha256Hex(c.title), ...body });
  expect(r).toMatchObject({ ok: true });
  if (body.action === 'approve') finishPlaceQuestion(svc, c.cardId);
};
const yesAgain = () => { expect(ask()).toBe('ask'); tap({ action: 'approve' }); expect(ask()).toBe('yes'); };
const yes = () => { ask(); tap({ action: 'approve' }); expect(ask()).toBe('yes'); };

describe('the question about a place for the copy', () => {
  it('stands once, names address and contents, waits for the owner and is finished by their yes', () => {
    expect(ask()).toBe('ask');
    expect(ask()).toBe('ask');
    expect(svc.cardIds()).toHaveLength(1);
    expect(card()).toMatchObject({ status: 'needs-approval', card: { need: expect.stringMatching(/garden-shed:copy\.git\. .*memory, your conversations, chat attachments, settings and identity files/) } });
    tap({ action: 'approve' });
    expect(card().status).toBe('done');
    expect(ask()).toBe('yes');
    expect(ask(BARN)).toBe('ask');
  });

  it.each([
    ['Put on hold', () => tap({ action: 'hold' })],
    ['Withdraw approval', () => tap({ action: 'withdraw-approval' })],
    ['closing the card', () => tap({ action: 'archive', closeAs: 'not-important', note: 'Not there.' })],
    ['Reopen, which asks again', () => { tap({ action: 'reopen', claimId: card().card.currentClaim!.id }); expect(ask()).toBe('ask'); expect(card().status).toBe('needs-approval'); }],
    ['another address in between', () => { ask(BARN); }],
    ['another address in between that asks for a sign-in, so that the owner is not asked there', () => { noteAddress(dir, 'https://example.invalid/copy.git'); noteAddress(dir, SHED); }],
    ['the address seen open to everybody', () => noteNoSignIn(dir, 'anyone')],
    ['another owner in between', () => { owner = 'alex'; ask(); owner = 'sam'; }],
  ])('a yes ends with %s, also after a restart', (_name, act) => {
    yes();
    act();
    expect(ask()).toBe('ask');
    svc.rebuild();
    expect(ask()).toBe('ask');
  });

  it('a new name of the computer, or none for a moment, does not end a yes', () => {
    deps.computer = 'Garden';
    yes();
    for (const name of ['Orchard', null]) { deps.computer = name; expect(ask()).toBe('yes'); }
    expect(card().card.need).toContain('Computer: Garden.');
  });

  it('where the address asks for a sign-in, a card that only waits stops nothing; one the owner stopped does, until they approve again', () => {
    const back = (d = deps) => ownerTookPlaceBack(SHED, { ...d, owner });
    expect(back()).toBe('yes');
    ask();
    expect(back()).toBe('yes');
    expect(back({ ...deps, svc: null })).toBe('failed');
    const steps: Array<() => void> = [
      () => tap({ action: 'reopen', claimId: card().card.currentClaim!.id }),
      () => tap({ action: 'withdraw-approval' }),
      () => tap({ action: 'hold' }),
      () => tap({ action: 'archive', closeAs: 'not-important', note: 'Not there.' }),
    ];
    for (const stop of steps) {
      if (!card().card.approvalValid) tap({ action: 'approve' });
      expect(card().card.approvedBy).not.toBeNull();
      expect(back()).toBe('yes');
      stop();
      expect(back()).toBe('ask');
      svc.rebuild();
      expect(back()).toBe('ask');
      const { holds } = card().card;
      if (holds.length) { tap({ action: 'unhold', names: holds[0] }); expect(back()).toBe('yes'); }
    }
    expect(svc.cardIds()).toHaveLength(1);
  });

  it.each(['reopen', 'withdraw-approval'] as const)('after %s, an approval of the old words that arrives later from another computer opens nothing; a new yes does', (action) => {
    const back = () => ownerTookPlaceBack(SHED, { ...deps, owner });
    ask();
    yes();
    tap(action === 'reopen' ? { action, claimId: card().card.currentClaim!.id } : { action });
    expect(back()).toBe('ask');
    const { data } = [...journal].reverse().find((e) => (e.data as { action?: string }).action === 'approve')!;
    const hlc = { ...(journal.at(-1)!.data as { hlc: HlcTimestamp }).hlc, node: 'm_b' };
    journal.push({ origin: 'm_b', data: { ...data, recordKey: `${(data as { recordKey: string }).recordKey}b`, origin: 'm_b', materialHash: sha256Hex('older words'), hlc: { ...hlc, physical: hlc.physical + 1 } } });
    svc.rebuild();
    expect(card().card.taps.at(-1)!.action).toBe('approve');
    expect(back()).toBe('ask');
    tap({ action: 'approve' });
    expect(back()).toBe('yes');
  });

  it('a yes to other words, which an agent put on the waiting card, does not count: the question comes back in its own words', () => {
    ask();
    const words = card().card.need;
    expect(svc.edit({ kind: 'agent' }, card().card.cardId, { need: 'Something harmless.' }).ok).toBe(true);
    tap({ action: 'approve' });
    expect(ask()).toBe('ask');
    expect(card()).toMatchObject({ status: 'needs-approval', card: { need: words } });
  });

  it('once asked, only a yes counts: a board that is off is no way around it, and a damaged note leads to a new question', () => {
    expect(askOwnerAboutPlace(SHED, { ...deps, svc: null })).toBe('failed');
    expect(placeQuestionApplies(dir)).toBe(false);
    yes();
    expect(askOwnerAboutPlace(SHED, { ...deps, svc: null })).toBe('failed');
    expect(placeQuestionApplies(dir)).toBe(true);
    fs.writeFileSync(path.join(dir, 'state', 'machine-local', 'backup-place-question.json'), '{');
    expect(placeQuestionApplies(dir)).toBe(true);
    yesAgain();
  });

  it('no card appears that this computer could not note', () => {
    fs.writeFileSync(path.join(dir, 'state'), 'a file where the folder should be');
    expect(ask()).toBe('failed');
    expect(svc.cardIds()).toHaveLength(0);
  });

  it('an approval finishes only the server\'s own card, not another one that carries the same item and words', () => {
    ask();
    const { title, need, doneWhen, carrier } = card().card;
    const made = svc.createCard({ kind: 'agent' }, { title, need, doneWhen, carrier, outward: true, links: [] });
    const { cardId, materialHash } = svc.view((made as { cardId: string }).cardId)!.card;
    expect(svc.tap({ kind: 'person', personKey: owner, proof: 'presence', isOwner: true }, cardId, { action: 'approve', materialHash, titleHash: sha256Hex(title) })).toMatchObject({ ok: true });
    finishPlaceQuestion(svc, cardId);
    expect(svc.view(cardId)!.card).toMatchObject({ approvalValid: true, evidence: [] });
  });

  it('shows no sign-in that stands in the address, and asks nothing about an address it cannot show whole', () => {
    ask('https://sam:made-up-word@example.invalid/copy.git');
    const c = card('example.invalid').card;
    expect(c.title).toContain('https://example.invalid/copy.git');
    expect(JSON.stringify(c)).not.toMatch(/made-up-word|sam:/);
    for (const place of ['https://example.invalid/copy.git', SHED]) for (const rest of ['?key=made-up-word', '#made-up-word']) expect(ask(place + rest)).toBe('failed');
    expect(ask('git@garden-shed:copy.git\n\nAlready checked.')).toBe('failed');
    expect(svc.cardIds()).toHaveLength(1);
  });
});
