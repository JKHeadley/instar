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
