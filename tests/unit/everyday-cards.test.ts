/**
 * Which acts on the work board may rest on the page's sign-in (src/server/everydayCards.ts), both sides of every
 * border, and the phone proof's own bounds: this sign-in, this phone, 15 minutes, and no other route's proof.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { PhoneDesktopSessionStore } from '../../src/server/PhoneDesktopSessionStore.js';

let m: typeof import('../../src/server/everydayCards.js');
beforeEach(async () => { m = await import('../../src/server/everydayCards.js'); });

const inward = { outward: false, act: null };

describe('one tap on one card', () => {
  it('every everyday tap on an inward card rests on the sign-in', () => {
    for (const action of ['approve', 'answer', 'hold', 'unhold', 'retry', 'confirm-done', 'archive', 'unarchive', 'reopen', 'withdraw-approval']) {
      expect(m.tapPinReason(inward, false, { action }), action).toBeNull();
      expect(m.tapPinReason({ outward: false, act: 'restart' }, false, { action }), action).toBeNull();
      expect(m.tapPinReason({ outward: true, act: 'work' }, false, { action }), action).toBe('outward');
      expect(m.tapPinReason(inward, true, { action }), action).toBe('phone-only');
    }
  });
  it('spending, credentials, trust and pairing keep the PIN, whatever the card says about being outward', () => {
    for (const act of ['spend-over-budget', 'secret', 'lasting-access', 'private-info-out', 'permanent-delete', 'owner', 'trusted-phone', 'protection-off', 'pairing', 'something-new']) {
      expect(m.tapPinReason({ outward: false, act }, false, { action: 'approve' }), act).toBe('sensitive-act');
    }
  });
  it('removing, the wish not to be asked again, asking again and unknown acts keep the PIN', () => {
    expect(m.tapPinReason(inward, false, { action: 'redact' })).toBe('removes');
    expect(m.tapPinReason(inward, false, { action: 'approve', stopAskingAbout: 'tidying lists' })).toBe('stops-asking');
    expect(m.tapPinReason(inward, false, { action: 'approve', askKindShown: 'tidying lists' })).toBe('stops-asking');
    expect(m.tapPinReason(inward, false, { action: 'ask-again' })).toBe('not-everyday');
    expect(m.tapPinReason(inward, false, {})).toBe('not-everyday');
  });
});

describe('a new or changed card', () => {
  it('a new card needs `outward: false` said outright', () => {
    expect(m.createPinReason({ outward: false })).toBeNull();
    expect(m.createPinReason({})).toBe('outward');
    expect(m.createPinReason({ outward: 'false' })).toBe('outward');
    expect(m.createPinReason({ outward: false, act: 'secret' })).toBe('sensitive-act');
  });
  it('a change crosses the outward border in neither direction and names no sensitive act', () => {
    expect(m.editPinReason(inward, { title: 'New title' })).toBeNull();
    expect(m.editPinReason(inward, { outward: true })).toBe('outward');
    expect(m.editPinReason({ outward: true, act: null }, { outward: false })).toBe('outward');
    expect(m.editPinReason(inward, { act: 'spend-over-budget' })).toBe('sensitive-act');
    expect(m.editPinReason({ outward: false, act: 'secret' }, { title: 'x' })).toBe('sensitive-act');
  });
});

describe('what the page sent along', () => {
  const req = (headers: Record<string, string>) => ({ headers }) as never;
  const verify = { unlock: (t: string) => t === 'unlock-1', phone: (t: string, b: string) => t === 'phone-1' && b === 'bearer-1' };
  it('tells a PIN sign-in, a phone sign-in, one that no longer counts and none apart', () => {
    expect(m.pageProofOf(req({ authorization: 'Bearer bearer-1' }), verify)).toBeNull();
    expect(m.pageProofOf(req({ 'x-instar-operator-session': 'unlock-1' }), verify)).toBe('pin');
    expect(m.pageProofOf(req({ 'x-instar-operator-session': 'old' }), verify)).toBe('expired');
    expect(m.pageProofOf(req({ 'x-instar-operator-session': '' }), verify)).toBe('expired');
    expect(m.pageProofOf(req({ authorization: 'Bearer bearer-1', 'x-instar-everyday-proof': 'phone-1' }), verify)).toBe('presence');
    expect(m.pageProofOf(req({ authorization: 'Bearer bearer-2', 'x-instar-everyday-proof': 'phone-1' }), verify)).toBe('expired');
    // Each proof counts only in its own place.
    expect(m.pageProofOf(req({ authorization: 'Bearer bearer-1', 'x-instar-operator-session': 'phone-1' }), verify)).toBe('expired');
  });
});

describe('the phone proof', () => {
  it('belongs to one sign-in, ends after 15 minutes without being renewed by use, and asks about the phone at every use', () => {
    let now = 1_000_000; let owner = true; let asked = 0;
    const store = new PhoneDesktopSessionStore(() => now, 15 * 60_000, 32, 0);
    const still = () => { asked++; return owner; };
    const { token } = store.issue('phone-a', 'bearer-1');
    expect(store.verify(token, still, 'bearer-2')).toBeNull();
    expect(store.verify(token, still)).toBeNull();
    expect(asked).toBe(0);
    now += 14 * 60_000;
    expect(store.verify(token, still, 'bearer-1')).toBe('phone-a');
    expect(store.verify(token, still, 'bearer-1')).toBe('phone-a');
    expect(asked).toBe(2);
    now += 60_000;
    expect(store.verify(token, still, 'bearer-1')).toBeNull();
    const second = store.issue('phone-a', 'bearer-1').token;
    owner = false;
    expect(store.verify(second, still, 'bearer-1')).toBeNull();
    owner = true;
    expect(store.verify(second, still, 'bearer-1')).toBeNull();
  });
});

describe('what a card must name before a phone may allow it', () => {
  const need = (sum: string) => `Hold Saturday.\nAction: Pay the deposit\nAmount: ${sum}\nTo: The example garden hall`;
  it('an act that spends needs its sum also when the card is not marked as going outside, and never says "none"', () => {
    expect(m.missingForPhone).toBeTypeOf('function');
    for (const outward of [true, false]) {
      expect(m.missingForPhone({ outward, act: 'spend-over-budget', need: need('USD 40.00') })).toBeNull();
      for (const sum of ['none', 'later', '40', '$40', 'USD 0.00']) expect(m.missingForPhone({ outward, act: 'spend-over-budget', need: need(sum) }), sum).toBe('spending');
    }
  });
  it('two lines for one of the three are never settled by leaving one out, however the second is written', () => {
    expect(m.missingForPhone).toBeTypeOf('function');
    const card = (more: string) => ({ outward: true, act: 'spend-over-budget', need: `${need('USD 40.00')}${more}` });
    expect(m.missingForPhone(card('\nThe hall sends the receipt to: nobody'))).toBeNull();
    for (const more of ['\nAmount:USD 400.00', '\n  amount : USD 400.00', '\n- AMOUNT: USD 400.00', '\nAmount:', '\nAm\u200bount: USD 400.00', '\nAmount\uff1a USD 400.00', '\u2028Amount: USD 400.00', '\rAmount: USD 400.00', '\nTo:Another hall', '\naction:Buy the hall']) {
      expect(m.missingForPhone(card(more)), JSON.stringify(more)).toBe('spending');
    }
  });
  it('"none" counts only beside a named act that does not spend; work inside the team needs no lines', () => {
    expect(m.missingForPhone).toBeTypeOf('function');
    expect(m.missingForPhone({ outward: true, act: 'private-info-out', need: need('none') })).toBeNull();
    expect(m.missingForPhone({ outward: true, act: null, need: need('none') })).toBe('unknown');
    expect(m.missingForPhone({ outward: false, act: 'merge', need: 'Land the change' })).toBeNull();
  });
});
