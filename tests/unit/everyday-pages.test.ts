/**
 * Which acts on the dashboard's other pages may rest on the sign-in the page already holds (src/server/everydayPages.ts,
 * docs/specs/mobile-console-device-signin.md §3.3b). One table: every act with the facts that make it everyday, and every
 * border at which it keeps the PIN. Each everyday act is tried with a sign-in, without one and with one that ran out.
 */
import { describe, it, expect, beforeEach } from 'vitest';

let m: typeof import('../../src/server/everydayPages.js');
beforeEach(async () => { m = await import('../../src/server/everydayPages.js'); });

const EVERYDAY: Array<[string, Record<string, unknown>]> = [
  ['skill.verdict', {}], ['correction.words', {}], ['skill.pending', { harm: false }], ['skill.unlock', {}], ['skill.restore', { harm: false }],
  ['idea.plan', { action: 'decline' }], ['idea.plan', { action: 'later' }], ['idea.plan', { action: 'start-spec' }], ['idea.plan', { action: 'split' }], ['idea.plan', { action: 'watchlist-add' }],
  ['triage.plan', { action: 'ignore-live', enabled: false }], ['model.authority', { action: 'revoke' }],
  ['verify.peer-counts-again', {}], ['verify.out-of-line-seen', {}],
  ['conversations.look', {}], ['messages.log', {}], ['messages.footer', {}], ['usage.look', {}], ['notifications.choose', {}],
  ['chief.still-here', {}], ['project.app', { answer: 'detach' }], ['project.app', { answer: 'decline' }], ['machine.care', {}],
  ['request.decline', {}], ['slip.end', { destroys: false }], ['guard.risk-ended', {}], ['pairing.not-them', {}],
  ['sign-in-repair', { mode: 'approval' }], ['sign-in-repair', { action: 'configure', mode: 'approval' }],
];
const PIN_ACTS: Array<[string, Record<string, unknown>, string]> = [
  ['skill.pending', { harm: true }, 'harmed'], ['skill.pending', {}, 'harmed'], ['skill.restore', { harm: true }, 'harmed'], ['skill.restore', {}, 'harmed'],
  ['skill.lifecycle', {}, 'not-everyday'],
  ['idea.plan', { action: 'lower-class' }, 'gives-more'], ['idea.plan', { action: 'exception' }, 'gives-more'], ['idea.plan', {}, 'gives-more'],
  ['triage.plan', { action: 'ignore-live', enabled: true }, 'gives-more'], ['triage.plan', { action: 'ignore-live' }, 'gives-more'], ['triage.plan', { action: 'accept-approver-dependence' }, 'gives-more'], ['triage.plan', { action: 'publish-secret-shape', enabled: false }, 'gives-more'],
  ['model.authority', { action: 'create' }, 'gives-more'], ['model.authority', { action: 'replace' }, 'gives-more'], ['model.authority', {}, 'gives-more'],
  ['project.app', { answer: 'attach' }, 'gives-more'], ['project.app', {}, 'gives-more'],
  ['slip.end', { destroys: true }, 'removes'], ['slip.end', {}, 'removes'],
  ['sign-in-repair', { mode: 'unattended' }, 'gives-more'], ['sign-in-repair', { action: 'finish-restart' }, 'gives-more'], ['sign-in-repair', { action: 'finish-restart', mode: 'approval' }, 'gives-more'], ['sign-in-repair', {}, 'gives-more'],
  ['something-new', {}, 'not-everyday'], ['toString', {}, 'not-everyday'],
];

const req = (headers: Record<string, string>, body: Record<string, unknown> = {}) => ({ headers, body }) as never;
const PHONE = { authorization: 'Bearer b1', 'x-instar-everyday-proof': 'phone-1' };
const PAGE = { authorization: 'Bearer b1', 'x-instar-operator-session': 'unlock-1' };
const OLD = { authorization: 'Bearer b1', 'x-instar-operator-session': 'gone' };
function rig() {
  const gate = m.createPageGate({ verifyDashboardOperatorSession: (t) => t === 'unlock-1', verifyEverydayCardProof: (t, b) => t === 'phone-1' && b === 'b1' });
  const answers: Array<{ status: number; body: Record<string, unknown> }> = []; const asked: unknown[] = [];
  const res = { status: (status: number) => ({ json: (body: Record<string, unknown>) => { answers.push({ status, body }); } }) } as never;
  /** The PIN check as the routes hand it in: with no PIN in the request it writes the refusal itself. */
  const run = (act: string, facts: Record<string, unknown>, headers: Record<string, string>, body: Record<string, unknown> = {}) =>
    gate.allowed(req(headers, body), res, act as never, facts, (o) => { asked.push(o.missing ?? null); return body.pin === '482913'; });
  return { gate, answers, asked, run };
}

describe('the one list', () => {
  it('names every everyday act, and nothing else is everyday', () => {
    for (const [act, facts] of EVERYDAY) expect(m.pagePinReason(act as never, facts), `${act} ${JSON.stringify(facts)}`).toBeNull();
    for (const [act, facts, why] of PIN_ACTS) expect(m.pagePinReason(act as never, facts), `${act} ${JSON.stringify(facts)}`).toBe(why);
  });

  it('an everyday act goes through on either sign-in, asks for one without it, and says so when it ran out', () => {
    for (const [act, facts] of EVERYDAY) {
      const r = rig(); const name = `${act} ${JSON.stringify(facts)}`;
      expect(r.run(act, facts, PHONE), name).toBe('phone');
      expect(r.run(act, facts, PAGE), name).toBe('page');
      expect(r.asked, name).toEqual([]);
      expect(r.run(act, facts, { authorization: 'Bearer b1' }), name).toBe(false);
      expect(r.asked, name).toEqual([{ proof: 'sign-in' }]);
      expect(r.run(act, facts, OLD), name).toBe(false);
      expect(r.answers.map((a) => [a.status, a.body.error]), name).toEqual([[401, 'operator-session-expired']]);
      expect(r.gate.signedIn(req(PHONE), act as never, facts), name).toBe(true);
      expect(r.gate.signedIn(req(OLD), act as never, facts), name).toBe(false);
      expect(r.gate.signedIn(req({}), act as never, facts), name).toBe(false);
    }
  });

  it('any other act is told that it needs the PIN itself, on every kind of sign-in', () => {
    for (const [act, facts, why] of PIN_ACTS) {
      const r = rig(); const name = `${act} ${JSON.stringify(facts)}`;
      for (const headers of [PHONE, PAGE, OLD, {}]) expect(r.run(act, facts, headers), name).toBe(false);
      expect(r.asked, name).toEqual(Array(4).fill({ proof: 'pin', why }));
      expect(r.gate.signedIn(req(PHONE), act as never, facts), name).toBe(false);
    }
  });

  it('a PIN that is sent is checked as before, also beside a sign-in', () => {
    const r = rig();
    expect(r.run('skill.verdict', {}, PHONE, { pin: '000000' })).toBe(false);
    expect(r.run('model.authority', { action: 'create' }, {}, { pin: '482913' })).toBe('pin');
    expect(r.asked).toEqual([null, null]);
  });

  it('the phone proof belongs to one sign-in, and a server without either check opens nothing', () => {
    const r = rig();
    expect(r.run('skill.verdict', {}, { ...PHONE, authorization: 'Bearer b2' })).toBe(false);
    const bare = m.createPageGate({});
    expect(bare.signedIn(req(PHONE), 'usage.look')).toBe(false);
    expect(bare.signedIn(req(PAGE), 'usage.look')).toBe(false);
  });

  it('Conversations: the sign-in from the phone looks and changes nothing; it stops counting when it runs out', async () => {
    const { createConversationGraphViewerResolver } = await import('../../src/server/conversationGraphViewer.js');
    let current = true;
    const resolve = createConversationGraphViewerResolver({ agentId: 'demo', pairing: null, verifyDashboardOwner: (t) => t === 'unlock-1', dashboardLook: () => (current ? { token: 'phone-1', isCurrent: () => current } : null) });
    const asked = (method: string, headers: Record<string, string> = {}) => resolve({ method, get: (n: string) => headers[n.toLowerCase()] } as never, 'dashboard');
    const look = asked('GET')!; const ref = { kind: 'effort' as const, id: '00000000-0000-4000-8000-000000000001' };
    expect(look.principalKey).toBe('owner:demo');
    expect(look.hasFullCorrectionScope()).toBe(false);
    for (const method of ['POST', 'PUT', 'DELETE']) expect(asked(method), method).toBeNull();
    expect(asked('POST', { 'x-instar-operator-session': 'unlock-1' })?.hasFullCorrectionScope()).toBe(true);
    expect(look.mayView(ref)).toBe(true);
    current = false;
    expect(look.mayView(ref)).toBe(false);
    expect(asked('GET')).toBeNull();
  });
});
