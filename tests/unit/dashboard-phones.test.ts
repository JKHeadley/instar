/**
 * The dashboard's Phones card (docs/specs/mobile-native-conversations.md §4.4): a no-Telegram
 * agent's pending phone and its code appear only when the operator-session route answers; a 403
 * asks for the PIN unlock and shows no code; values are rendered as text, never HTML.
 */
import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';
import { mountPhonesPanel, prettyCode, minutesLeft, phonesGlanceSpec } from '../../dashboard/phones.js';
import { validateGlanceSpec } from '../../dashboard/glance.js';

const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

function mount(answers: Record<string, () => Response>) {
  const dom = new JSDOM('<section id="root"></section>');
  const root = dom.window.document.getElementById('root')!;
  const calls: Array<{ url: string; method: string }> = [];
  let unlocked = 0;
  const panel = mountPhonesPanel(root, {
    request: async (url: string, options: { method?: string } = {}) => { calls.push({ url, method: options.method ?? 'GET' }); return (answers[`${options.method ?? 'GET'} ${url}`] ?? (() => json(404, {})))(); },
    unlock: () => { unlocked++; },
    now: () => Date.parse('2026-11-02T10:00:00Z'),
  });
  return { root, panel, calls, unlocked: () => unlocked };
}

describe('Phones card', () => {
  it('formats the code and time left', () => {
    expect(prettyCode('123456')).toBe('123 456');
    expect(minutesLeft('2026-11-02T10:12:00Z', Date.parse('2026-11-02T10:00:00Z'))).toBe('12 min left');
    expect(minutesLeft('2026-11-02T09:00:00Z', Date.parse('2026-11-02T10:00:00Z'))).toBe('expired');
  });

  it('the glance passes the F10 floor in every state and never carries a code', () => {
    for (const st of [{ waiting: 0, paired: 0 }, { waiting: 1, paired: 2 }, { waiting: 3, paired: 1 }, { locked: true, paired: 1 }, {}]) {
      expect(validateGlanceSpec(phonesGlanceSpec(st)).ok).toBe(true);
    }
    expect(phonesGlanceSpec({ waiting: 1, paired: 0 }).headline).toBe('A phone is waiting to pair. Open Waiting to approve or decline.');
  });

  it('without an operator session: asks to unlock and shows no code', async () => {
    const t = mount({
      'GET /mobile/pairing-approvals': () => json(403, { error: 'operator-session-required' }),
      'GET /mobile/devices': () => json(200, { devices: [] }),
    });
    await t.panel.refresh();
    const unlock = [...t.root.querySelectorAll('button')].find((b) => /Unlock/.test(b.textContent ?? ''))!;
    expect(unlock.hidden).toBe(false);
    unlock.click();
    expect(t.unlocked()).toBe(1);
    expect(t.root.querySelector('.phone-code')).toBeNull();
  });

  it('with a session: shows the waiting phone, its key and code as text; decline posts to the route', async () => {
    const t = mount({
      'GET /mobile/pairing-approvals': () => json(200, { approval: 'dashboard', approvals: [{ deviceId: 'dev-1', deviceName: '<img src=x onerror=alert(1)>', label: null, fingerprint: 'AB12-CD34', code: '654321', expiresAt: '2026-11-02T10:10:00Z' }] }),
      'GET /mobile/devices': () => json(200, { devices: [{ id: 'dev-0', deviceName: 'Old phone', status: 'active', approvedAt: '2026-10-01T00:00:00Z' }] }),
      'POST /mobile/pairing-approvals/dev-1/decline': () => json(200, { declined: true }),
    });
    await t.panel.refresh();
    expect(t.root.querySelector('.phone-code')).toBeNull(); // behind the Waiting tile
    (t.root.querySelector('[data-glance-tile="waiting"]') as HTMLButtonElement).click();
    expect(t.root.querySelector('.phone-code')!.textContent).toBe('654 321');
    expect(t.root.textContent).toContain('AB12-CD34');
    expect(t.root.textContent).toContain('10 min left');
    expect(t.root.querySelector('img')).toBeNull(); // the name is text, not markup
    expect(t.root.textContent).not.toContain('Old phone'); // behind the Paired tile
    expect(t.root.querySelector('[data-glance-tile="paired"]')!.textContent).toContain('1');
    const decline = [...t.root.querySelectorAll('button')].find((b) => /decline/.test(b.textContent ?? ''))!;
    decline.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(t.calls.some((c) => c.method === 'POST' && c.url === '/mobile/pairing-approvals/dev-1/decline')).toBe(true);
  });

  it('Approve (mobile-pairing-approve §3.3): posts to the route, shows the key condition, and shows a refusal\'s reason', async () => {
    const row = { deviceId: 'dev-1', deviceName: 'iPhone', fingerprint: 'AB12-CD34', code: 'KITE-4172', expiresAt: '2026-11-02T10:12:00Z', canApprove: true };
    const t = mount({
      'GET /mobile/pairing-approvals': () => json(200, { approval: 'dashboard', approvals: [row] }),
      'GET /mobile/devices': () => json(200, { devices: [] }),
      'POST /mobile/pairing-approvals/dev-1/approve': () => json(409, { error: 'another-phone-waiting', detail: 'Another phone is also waiting to pair, so nothing was approved.' }),
    });
    await t.panel.refresh();
    [...t.root.querySelectorAll('button')].find((b) => /Waiting to pair/.test(b.textContent ?? ''))?.click();
    const card = () => t.root.ownerDocument.querySelector('.phone-approval');
    if (!card()) { const tile = [...t.root.querySelectorAll('[role="button"],button')].find((b) => /Waiting/.test(b.textContent ?? '')); (tile as HTMLElement | undefined)?.click(); }
    expect(card()!.textContent).toContain('Approve only if you are pairing this phone right now and the key matches');
    expect(card()!.textContent).toContain('KITE-4172');
    const approve = [...card()!.querySelectorAll('button')].find((b) => /^Approve/.test(b.textContent ?? ''))!;
    approve.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(t.calls).toContainEqual({ url: '/mobile/pairing-approvals/dev-1/approve', method: 'POST' });
    expect(t.root.textContent).toContain('Another phone is also waiting');
  });

  it('no Approve button when the agent cannot use it', async () => {
    const row = { deviceId: 'dev-1', deviceName: 'iPhone', code: '123456', expiresAt: '2026-11-02T10:12:00Z' };
    const t = mount({
      'GET /mobile/pairing-approvals': () => json(200, { approval: 'dashboard', approvals: [row] }),
      'GET /mobile/devices': () => json(200, { devices: [] }),
    });
    await t.panel.refresh();
    const tile = [...t.root.querySelectorAll('[role="button"],button')].find((b) => /Waiting/.test(b.textContent ?? ''));
    (tile as HTMLElement | undefined)?.click();
    const doc = t.root.ownerDocument;
    expect([...doc.querySelectorAll('.phone-approval button')].some((b) => /^Approve/.test(b.textContent ?? ''))).toBe(false);
  });

  it('D-017: Remove says "Removed." only on a real removal; a 202 (waiting for confirmation) shows the server\'s wording', async () => {
    const pendingDetail = 'This device approves changes, so the owner confirms removing it in their private chat. It keeps working until then.';
    for (const [answer, expected, notExpected] of [
      [() => json(202, { pending: 'pending-owner-confirm', detail: pendingDetail }), pendingDetail, 'Removed.'],
      [() => json(202, { pending: true }), 'Not removed yet. That phone keeps working until the removal is confirmed.', 'Removed.'],
      [() => json(200, { revoked: true }), 'Removed.', 'Not removed yet'],
    ] as Array<[() => Response, string, string]>) {
      const t = mount({
        'GET /mobile/devices?scope=pool': () => json(200, { devices: [{ id: 'dev-0', status: 'revoked', machine: null }] }),
        'GET /mobile/pairing-approvals': () => json(200, { approval: 'dashboard', approvals: [] }),
        'GET /mobile/devices': () => json(200, { devices: [{ id: 'dev-0', deviceName: 'Old phone', deviceKind: 'phone', status: 'active', approvedAt: '2026-10-01T00:00:00Z' }] }),
        'POST /mobile/devices/dev-0/revoke': answer,
      });
      (t.root.ownerDocument.defaultView as unknown as { confirm: () => boolean }).confirm = () => true;
      await t.panel.refresh();
      (t.root.querySelector('[data-glance-tile="paired"]') as HTMLButtonElement).click();
      const remove = [...t.root.querySelectorAll('button')].find((b) => b.textContent === 'Remove')!;
      remove.click();
      await new Promise((r) => setTimeout(r, 10));
      const notice = t.root.querySelector('[role="status"]')!.textContent ?? '';
      expect(notice).toBe(expected);
      expect(notice).not.toContain(notExpected);
    }
  });

  /** One paired phone, a tap on Remove (the question is answered with yes), and what the page shows then. */
  async function removeOne(answer: () => Response, pool: () => Response, approvals: () => Response = () => json(200, { approval: 'dashboard', approvals: [] })) {
    const questions: string[] = [];
    const t = mount({
      'GET /mobile/pairing-approvals': approvals,
      'GET /mobile/devices': () => json(200, { devices: [{ id: 'dev-0', deviceName: 'Old phone', deviceKind: 'phone', status: 'active', approvedAt: '2026-10-01T00:00:00Z', machine: 'm_here' }] }),
      'GET /mobile/devices?scope=pool': pool,
      'POST /mobile/devices/dev-0/revoke': answer,
    });
    (t.root.ownerDocument.defaultView as unknown as { confirm: (q: string) => boolean }).confirm = (q) => { questions.push(q); return true; };
    await t.panel.refresh();
    (t.root.querySelector('[data-glance-tile="paired"]') as HTMLButtonElement).click();
    const button = (text: string) => [...t.root.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement | undefined;
    const tap = async (text: string) => { button(text)!.click(); await new Promise((r) => setTimeout(r, 10)); };
    await tap('Remove');
    return { ...t, questions, button, tap, notice: t.root.querySelector('[role="status"]')!.textContent ?? '' };
  }
  const confirmed = () => json(200, { revoked: true, machine: 'm_there' });
  const poolRow = (over: Record<string, unknown> = {}) => ({ id: 'dev-0', status: 'revoked', machine: 'm_there', ...over });

  it('a removal on another machine counts when the list over all machines shows it there, even if a third machine fails', async () => {
    const r = await removeOne(confirmed, () => json(200, { devices: [poolRow({ status: 'active', machine: 'm_here' }), poolRow()], pool: { failed: [{ machineId: 'm_third', reason: 'unreachable' }] } }));
    expect(r.notice).toBe('Removed.');
    expect(r.questions).toEqual(['Remove this phone? It stops reaching this agent once the removal is confirmed.']);
  });

  it('a confirmed removal that the fresh list does not show is not called removed', async () => {
    for (const pool of [
      () => json(200, { devices: [poolRow({ status: 'active' })] }),
      () => json(200, { devices: [poolRow({ status: undefined })] }),
      () => json(200, { devices: [poolRow({ machine: 'm_here' })] }),
      () => json(200, { devices: [poolRow({ id: 'dev-9' })] }),
      () => json(200, { devices: [], pool: { failed: [{ machineId: 'm_there', reason: 'unreachable' }] } }),
      () => json(200, {}),
      () => json(500, {}),
    ]) {
      const r = await removeOne(confirmed, pool);
      expect(r.notice).toBe('The agent confirmed the removal, but its list does not show it yet. Check the list again before you rely on it.');
      expect(r.button('Remove')!.disabled).toBe(false);
    }
  });

  it('when the owner was asked, the row offers Check again and no second question', async () => {
    const r = await removeOne(() => json(202, { pending: 'pending-owner-confirm', detail: 'The owner confirms this in the private chat.' }), () => json(200, { devices: [] }));
    expect(r.notice).toBe('The owner confirms this in the private chat.');
    expect(r.root.querySelector('.phone-row-detail')!.textContent).toBe('Phone · Not removed yet. The owner was asked.');
    expect(r.button('Remove')).toBeUndefined();
    await r.tap('Check again');
    expect(r.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    // The phone is still in the list: the owner kept it or the question ran out, so Remove is back.
    expect(r.button('Check again')).toBeUndefined();
    expect(r.button('Remove')!.disabled).toBe(false);
  });

  it('signing out forgets that the owner was asked', async () => {
    let signedOut = false;
    const r = await removeOne(() => json(202, { pending: 'pending-owner-confirm', detail: 'The owner confirms this in the private chat.' }), () => json(200, { devices: [] }),
      () => (signedOut ? json(403, {}) : json(200, { approval: 'dashboard', approvals: [] })));
    expect(r.button('Check again')).toBeDefined();
    signedOut = true;
    await r.panel.refresh();
    expect(r.button('Check again')).toBeUndefined();
    expect(r.button('Remove')!.disabled).toBe(false);
  });

  it('when no machine confirmed, Remove can be tapped again', async () => {
    const r = await removeOne(() => json(202, { pending: true, detail: 'No machine confirmed it.' }), () => json(200, { devices: [] }));
    expect(r.notice).toBe('No machine confirmed it.');
    expect(r.button('Remove')!.disabled).toBe(false);
    expect(r.calls.map((c) => c.url)).not.toContain('/mobile/devices?scope=pool');
  });

  it('pairing off: says so', async () => {
    const t = mount({ 'GET /mobile/pairing-approvals': () => json(503, {}), 'GET /mobile/devices': () => json(503, {}) });
    await t.panel.refresh();
    expect(t.root.textContent).toContain('Phone pairing is turned off');
  });
});
