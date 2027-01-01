/**
 * S2251 — an update nobody asked for is accepted at once and goes out ten minutes later; until then
 * its session can replace or withdraw it. Real reply route, real runtime, real store worker, one
 * clock the test moves. Every case counts the messages that reached Telegram.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { MIN, unaskedHarness } from '../helpers/unaskedUpdate.js';

let worker: URL;
const open: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker('retry-clock'); });
afterEach(async () => { for (const close of open.splice(0)) await close(); vi.unstubAllGlobals(); });

async function boot(minutes?: number) {
  const h = await unaskedHarness(worker, minutes);
  open.push(h.close);
  const auth = { Authorization: 'Bearer agent-test' };
  return { ...h,
    reply: (text: string, metadata?: Record<string, unknown>) => request(h.current().app).post('/telegram/reply/42').set(auth)
      .set('X-Instar-Origin-Session', h.current().sessionToken).send({ text, ...(metadata ? { metadata } : {}) }),
    withdraw: (id: string) => request(h.current().app).post(`/telegram/origins/operations/${id}/withdraw`).set(auth).send({}) };
}

describe('an update nobody asked for', () => {
  it('waits, is not called stuck, and goes out once at its time, also after a restart, without a second check', async () => {
    const h = await boot();
    const start = Date.now();
    const answer = await h.reply('The blue lamp is ready.');
    expect(answer.status).toBe(409);
    expect(answer.body).toMatchObject({ error: 'telegram-origin-held', reason: 'lease-not-held', outcome: 'held', goesOutAt: new Date(start + 10 * MIN).toISOString() });
    h.clock.advance(10 * MIN - 1000);
    await h.tick(); await h.current().runtime.recoverHeld();
    expect(h.sent).toEqual([]);
    const { store } = h.current().runtime;
    expect(await store.unresolvedHeldOperationCount('42')).toBe(0);
    await h.restart();
    h.clock.advance(2000);
    await h.tick(); await h.tick();
    expect(h.sent).toEqual(['The blue lamp is ready.']);
    expect(h.checks()).toBe(0);
  });

  it('goes at once when it asks something or is named critical', async () => {
    const h = await boot();
    expect((await h.reply('Two lamps are here.\n\nWhat I need from you\n- Which one? Reply "blue" or "red".')).status).toBe(200);
    expect((await h.reply('The lamp is hot.', { critical: 'someone may touch it' })).status).toBe(200);
    expect(h.sent).toHaveLength(2);
  });

  it('replaced twice, it goes out once with the last text although the first was written 43 minutes before', async () => {
    const h = await boot(15);
    let id = (await h.reply('Lamp one.')).body.operationId as string;
    for (const text of ['Lamp two.', 'Lamp three.']) {
      h.clock.advance(14 * MIN); await h.tick();
      const next = await h.reply(text, { replaceWaiting: id });
      expect(next.body).toMatchObject({ goesOutAt: new Date(Date.now() + 15 * MIN).toISOString() });
      expect((await h.current().runtime.store.getOperation(id))?.operation?.state).toBe('superseded');
      id = next.body.operationId as string;
    }
    h.clock.advance(15 * MIN - 1000); await h.tick();
    expect(h.sent).toEqual([]);
    h.clock.advance(2000); await h.tick(); await h.tick();
    expect(h.sent).toEqual(['Lamp three.']);
  });

  it('a third replacement goes at once', async () => {
    const h = await boot();
    let id = (await h.reply('Lamp one.')).body.operationId as string;
    for (const text of ['Lamp two.', 'Lamp three.']) id = (await h.reply(text, { replaceWaiting: id })).body.operationId as string;
    expect((await h.reply('Lamp four.', { replaceWaiting: id })).status).toBe(200);
    h.clock.advance(11 * MIN); await h.tick();
    expect(h.sent).toEqual(['Lamp four.']);
  });

  it('withdrawn, it is never sent and not offered for sending again; too late changes nothing', async () => {
    const h = await boot();
    const first = (await h.reply('Lamp one.')).body.operationId as string;
    expect((await h.withdraw(first)).body).toMatchObject({ withdrawn: true });
    h.clock.advance(11 * MIN); await h.tick(); await h.current().runtime.recoverHeld();
    expect(h.sent).toEqual([]);
    expect((await h.withdraw(first)).body).toMatchObject({ withdrawn: false, outcome: { outcome: 'not-delivered', safeToResend: false } });

    const second = (await h.reply('Lamp two.')).body.operationId as string;
    h.clock.advance(11 * MIN); await h.tick();
    expect(h.sent).toEqual(['Lamp two.']);
    const late = await h.withdraw(second);
    expect(late.status).toBe(409); expect(late.body).toMatchObject({ withdrawn: false, outcome: { outcome: 'delivered' } });
    const replaced = await h.reply('Lamp three.', { replaceWaiting: second });
    expect(replaced.status).toBe(409); expect(replaced.body).toMatchObject({ reason: 'resting-closed' });
    expect(h.sent).toEqual(['Lamp two.']);
  });

  it('withdrawn or replaced at the moment of sending: one message or none, never two', async () => {
    const h = await boot();
    const first = (await h.reply('Lamp one.')).body.operationId as string;
    h.clock.advance(11 * MIN);
    const [, withdrawal] = await Promise.all([h.tick(), h.withdraw(first)]);
    expect(h.sent).toHaveLength(withdrawal.body.withdrawn ? 0 : 1);
    h.sent.length = 0;
    const second = (await h.reply('Lamp two.')).body.operationId as string;
    h.clock.advance(11 * MIN);
    const [, replacement] = await Promise.all([h.tick(), h.reply('Lamp three.', { replaceWaiting: second })]);
    h.clock.advance(11 * MIN); await h.tick();
    expect(h.sent).toEqual([replacement.body.goesOutAt ? 'Lamp three.' : 'Lamp two.']);
  });

  it('a person writes meanwhile: its session is told once; without a reaction it goes out at its time', async () => {
    const h = await boot();
    const id = (await h.reply('The blue lamp is ready.')).body.operationId as string;
    h.clock.advance(3 * MIN); h.history.push({ fromUser: true, agent: false, at: Date.now() });
    await h.tick(); await h.tick();
    expect(h.lines).toHaveLength(1);
    expect(h.lines[0]).toContain(id); expect(h.lines[0]).toContain('The blue lamp is ready.'); expect(h.lines[0]).toContain('withdraw it');
    h.clock.advance(8 * MIN); await h.tick();
    expect(h.sent).toEqual(['The blue lamp is ready.']);
  });

  it('a person writes meanwhile: the answer put into the waiting update goes at once, and only the answer', async () => {
    const h = await boot();
    const id = (await h.reply('The blue lamp is ready.')).body.operationId as string;
    h.clock.advance(3 * MIN); h.history.push({ fromUser: true, agent: false, at: Date.now() });
    expect((await h.reply('Yes, and the blue lamp is ready.', { replaceWaiting: id })).status).toBe(200);
    h.clock.advance(11 * MIN); await h.tick();
    expect(h.sent).toEqual(['Yes, and the blue lamp is ready.']);
  });
});
