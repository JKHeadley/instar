// All candidate messages in this fixture are synthetic illustrations.
// safe-fs-allow: fixture state is confined to a per-test temporary directory.
import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { SESSION_LIMITED_ACCESS_NOTICE } from '../../src/messaging/userNotices.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { cleanSuggestion } from '../../src/messaging/telegram-origin/OriginPolicyVerdict.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'history-scope-integration-fixture' }); });
const original = 'None of the earlier sandbox trials have ever been executed.';
const qualified = 'Earlier VM tests are recorded. I found no combined policy acceptance run in the project records I checked.';
const WHERE_TO_LOOK = 'Search 2-3 keywords first: GET /mobile/conversations/search?q=WORDS&scope=pool, then GET /work-board. If it says partial, failedMachines or unsearched, say what was not searched.';
const INSTEAD = 'If the person could come to harm or act on the wrong fact before your next message, send it again now, unchanged, with that as the reason: it is not held as a correction again. If not, do not send it: repair the fact where it stands and give it in that next message without looking back. Leaving it out completely is the right answer here; nothing has to be sent again. Other news in it: send that without the correction. If the check of your result still runs, finish it and send the result once.';
const modelSays = 'Check relevant history or qualify the sources searched.';
function fixture(rule = 'B27_HISTORY_SCOPE', suggestion = modelSays) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'history-scope-route-')); dirs.push(stateDir);
  const prompts: string[] = [];
  let pass = false;
  const provider = { evaluate: vi.fn(async (p: string) => { prompts.push(p); return JSON.stringify(pass
    ? { pass: true, rule: '', issue: '', suggestion: '' }
    : { pass: false, rule, issue: 'Historical denial exceeds the stated evidence.', suggestion }); }) };
  const sent: string[] = [];
  const clearInjectionTracker = vi.fn();
  const app = express(); app.use(express.json());
  app.use(createRoutes({
    config: { authToken: 'fixture', stateDir, port: 0, projectName: 'fixture' },
    messagingToneGate: new MessagingToneGate(provider, { advisoryMigration: false }),
    telegram: { sendToTopic: async (_topic: number, text: string) => { sent.push(text); return { messageId: sent.length, topicId: 42 }; } },
    sessionManager: { clearInjectionTracker },
  } as any));
  return { app, prompts, sent, clearInjectionTracker, qualify: () => { pass = true; } };
}

describe('historical scope through the delivery route (scripted verdict transport)', () => {
  it('sends the limited-session startup notice without clearing the current injection', async () => {
    const f = fixture();
    const res = await request(f.app).post('/telegram/reply/42').send({
      text: SESSION_LIMITED_ACCESS_NOTICE,
      metadata: { provenance: 'automation', isProxy: true },
    });
    expect(res.status).toBe(200);
    expect(res.body.messageId).toBe(1);
    expect(f.sent).toEqual([SESSION_LIMITED_ACCESS_NOTICE]);
    expect(f.clearInjectionTracker).not.toHaveBeenCalled();
  });

  it('returns the denial for revision, then delivers the scoped correction', async () => {
    const f = fixture();
    const held = await request(f.app).post('/telegram/reply/42').send({ text: original });
    expect(held.status).toBe(422);
    expect(held.body).toMatchObject({ error: 'tone-gate-advisory', notSent: true, rule: 'B27_HISTORY_SCOPE' });
    expect(f.sent).toEqual([]);
    expect(f.prompts[0]).toContain('=== HISTORICAL EVIDENCE SCOPE ===');
    f.qualify();
    const delivered = await request(f.app).post('/telegram/reply/42').send({ text: qualified, metadata: { toneAdvisoryComplied: 'B27_HISTORY_SCOPE' } });
    expect(delivered.status).toBe(200);
    expect(f.sent).toEqual([qualified]);
  });

  it('names where to look in front of what the model says', async () => {
    const f = fixture();
    const held = await request(f.app).post('/telegram/reply/42').send({ text: original });
    expect(held.body.suggestion).toBe(`${WHERE_TO_LOOK} ${modelSays}`);
    expect(f.prompts[0]).not.toContain('Search 2-3 keywords'); // only the answer changes, never the question to the model
  });

  it('names where to look also when the model gives no suggestion', async () => {
    const f = fixture('B27_HISTORY_SCOPE', '');
    const held = await request(f.app).post('/telegram/reply/42').send({ text: original });
    expect(held.body).toMatchObject({ rule: 'B27_HISTORY_SCOPE', notSent: true, suggestion: WHERE_TO_LOOK });
  });

  it('fits whole into the notice for a reply that was held later, also with the longest suggestion', async () => {
    const f = fixture('B27_HISTORY_SCOPE', 'Name the sources. '.repeat(60));
    const held = await request(f.app).post('/telegram/reply/42').send({ text: original });
    expect(held.body.suggestion.startsWith(`${WHERE_TO_LOOK} Name the sources.`)).toBe(true);
    expect(cleanSuggestion(held.body.suggestion)).toBe(held.body.suggestion);
  });

  it.each(['B11_STYLE_MISMATCH', 'B21_USER_TASK_SUBSTITUTION'])('leaves the suggestion of %s as the model wrote it', async (rule) => {
    const f = fixture(rule);
    const held = await request(f.app).post('/telegram/reply/42').send({ text: original });
    expect(held.status).toBe(422);
    expect(held.body).toMatchObject({ rule, suggestion: modelSays });
  });

  it('hands a correction back with what to do instead, and sends it unchanged once a harm is named', async () => {
    const f = fixture('B29_CORRECTS_EARLIER', 'Send a clearer correction.');
    const text = 'Correction: I said the bakery opens at eight, it is nine.';
    const held = await request(f.app).post('/telegram/reply/42').send({ text });
    expect(held.status).toBe(422);
    expect(held.body).toMatchObject({ error: 'tone-gate-advisory', notSent: true, rule: 'B29_CORRECTS_EARLIER' });
    expect(held.body.suggestion).toBe(INSTEAD);
    expect(cleanSuggestion(INSTEAD)).toBe(INSTEAD); // whole also in the notice for a reply that was held later
    expect(f.sent).toEqual([]);
    const allowed = await request(f.app).post('/telegram/reply/42').send({ text, metadata: { toneAdvisoryAck: 'B29_CORRECTS_EARLIER', toneAdvisoryAckReason: 'They leave for the bakery in ten minutes and would stand before a closed door.' } });
    expect(allowed.status).toBe(200);
    expect(f.sent).toEqual([text]);
  });

  const mark = { 'X-Instar-Origin-Session': 'a-session' };
  const warning = 'Leave the mushrooms from my list out of the pan: they are the other kind.';
  /** The stronger model holds what it is asked about: a correction, and any key in the text. Without those questions it lets the message through. */
  function asksCorrections() {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'corrections-route-')); dirs.push(stateDir);
    const asked: boolean[] = [], sent: string[] = [];
    let digest: (text: string) => Promise<{ ok: boolean }> = async () => ({ ok: false });
    const provider = { singleSubscription: true, evaluate: vi.fn(async (p: string) => {
      const asks = p.includes('=== CORRECTIONS OF EARLIER MESSAGES ==='); asked.push(asks);
      const hold = asks ? 'B29_CORRECTS_EARLIER' : p.includes('B6_ENV_VAR') && p.includes('OVEN_KEY=') ? 'B6_ENV_VAR' : '';
      return JSON.stringify({ pass: !hold, rule: hold, issue: hold && 'x', suggestion: hold && 'y' });
    }) };
    const app = express(); app.use(express.json());
    const waiting = 'aaaaaaaa-1111-4222-8333-444444444444';
    app.use(createRoutes({ config: { authToken: 'fixture', stateDir, port: 0, projectName: 'fixture' }, state: { get: () => 7, getSession: () => null, listSessions: () => [] },
      messagingToneGate: new MessagingToneGate(provider, { advisoryMigration: false, strongCheck: { enabled: true } }),
      telegram: { sendToTopic: async (_topic: number, text: string) => { sent.push(text); return { messageId: sent.length, topicId: 42 }; } },
      slack: { sendToChannel: async (_channel: string, text: string) => { sent.push(text); return '1.1'; }, resolveRoutingKey: (c: string) => c, getSessionForChannel: () => null },
      growthDigestPublisher: { attachSender: (send: typeof digest) => { digest = send; }, attachAttention: () => undefined },
      sessionManager: { clearInjectionTracker: vi.fn() }, pendingRelayLookup: (id: string) => id === waiting } as any));
    const post = (text: string, metadata = {}, id?: string) => { const r = request(app).post('/telegram/reply/42'); return (id ? r.set('X-Instar-DeliveryId', id) : r).send({ text, metadata }); };
    const slack = (headers: Record<string, string>) => request(app).post('/slack/reply/C1').set(headers).send({ text: warning });
    const announce = () => request(app).post('/telegram/post-update').send({ text: warning });
    return { asked, sent, post, slack, announce, waiting, digest: (text: string) => digest(text) };
  }
  const harm = { toneAdvisoryAck: 'B29_CORRECTS_EARLIER', toneAdvisoryAckReason: 'They cook tonight.' };

  it('asks a session about corrections', async () => {
    const f = asksCorrections();
    expect((await f.post(warning)).body).toMatchObject({ notSent: true, rule: 'B29_CORRECTS_EARLIER' });
    expect((await f.slack(mark)).body).toMatchObject({ notSent: true, rule: 'B29_CORRECTS_EARLIER' });
    expect(f.asked).toEqual([true, true]);
  });

  it.each([
    ['a job', (f: ReturnType<typeof asksCorrections>) => f.post(warning, { messageKind: 'automated' })],
    ['an automatic resend', (f: ReturnType<typeof asksCorrections>) => f.post(warning, {}, f.waiting)],
    ['the server itself', (f: ReturnType<typeof asksCorrections>) => f.digest(warning)],
    ['the update announcement', (f: ReturnType<typeof asksCorrections>) => f.announce()],
    ['a script in Slack', (f: ReturnType<typeof asksCorrections>) => f.slack({})],
    ['a resend in Slack', (f: ReturnType<typeof asksCorrections>) => f.slack({ ...mark, 'X-Instar-DeliveryId': f.waiting })],
  ])('never asks about corrections where nobody can answer, so the message of %s goes out', async (_who, send) => {
    const f = asksCorrections();
    await send(f);
    expect(f.asked).toEqual([false]);
    expect(f.sent).toEqual([warning]);
  });

  it('a held warning goes out once, unchanged, when the writer names the harm, and only that rule is left out', async () => {
    const f = asksCorrections();
    expect((await f.post(warning)).status).toBe(422);
    expect((await f.post(warning, harm)).status).toBe(200);
    expect(f.asked).toEqual([true, false]);
    expect(f.sent).toEqual([warning]);
    const leaks = await f.post(`${warning} The oven answers to OVEN_KEY=made-up-value.`, harm);
    expect(leaks.status).toBe(422);
    expect(leaks.body.rule).toBe('B6_ENV_VAR');
    expect(f.sent).toEqual([warning]);
  });

  it('a warning that another rule holds next is not asked about corrections again', async () => {
    const f = asksCorrections();
    const text = `${warning} The oven answers to OVEN_KEY=made-up-value.`;
    expect((await f.post(text)).body.rule).toBe('B29_CORRECTS_EARLIER');
    expect((await f.post(text, harm)).body.rule).toBe('B6_ENV_VAR');
    await f.post(text, { toneAdvisoryAck: 'B6_ENV_VAR', toneAdvisoryAckReason: 'The key is made up.' });
    expect(f.asked).toEqual([true, false, false]);
    await f.post(`${text} Another text.`);
    expect(f.asked).toEqual([true, false, false, true]);
  });

  it('requires a disagreement reason and permits an explicit override', async () => {
    const f = fixture();
    const empty = await request(f.app).post('/telegram/reply/42').send({ text: original, metadata: { toneAdvisoryAck: 'B27_HISTORY_SCOPE' } });
    expect(empty.status).toBe(422);
    expect(empty.body.error).toBe('tone-gate-advisory-reason-required');
    expect(f.sent).toEqual([]);
    const allowed = await request(f.app).post('/telegram/reply/42').send({ text: original, metadata: { toneAdvisoryAck: 'B27_HISTORY_SCOPE', toneAdvisoryAckReason: 'The complete run ledger for this disposable fixture establishes that scope.' } });
    expect(allowed.status).toBe(200);
    expect(f.sent).toEqual([original]);
  });
});
