import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { authMiddleware, requestTimeout } from '../../src/server/middleware.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const dirs: string[] = [];
const headers = { Authorization: 'Bearer fixture-bearer', 'X-Instar-Request': '1' };
const input = { name: 'Project Momentum', projectId: 'momentum', projectVersion: 1 };
const endpoint = '/telegram/topics';

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'project-topic-creation-test' });
  }
});

async function fixture(opts: { timeoutMs?: number } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-topic-'));
  dirs.push(dir);
  const tracker = new InitiativeTracker(dir);
  await tracker.create({ id: 'momentum', kind: 'project', title: 'Project Momentum',
    description: 'Verify project creation.', phases: [{ id: 'phase', name: 'Proof' }] });
  const create = vi.fn(async () => ({ topicId: 90101, reused: false, name: input.name }));
  const find = vi.fn((): number | undefined => undefined);
  const send = vi.fn(async (): Promise<unknown> => ({ messageId: 1 }));
  const holdsLease = vi.fn(() => true);
  const app = express();
  app.use(express.json());
  if (opts.timeoutMs !== undefined) app.use(requestTimeout(opts.timeoutMs));
  app.use(authMiddleware(() => 'fixture-bearer', 'echo'));
  app.use(createRoutes({
    config: { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, sessions: {}, scheduler: {} },
    startTime: new Date(), scheduler: null, initiativeTracker: tracker,
    telegram: { findOrCreateForumTopic: create, findTopicIdByName: find, sendToTopic: send },
    coordinator: { enabled: true, holdsLease },
    sessionManager: { listRunningSessions: () => [] },
    state: { get: () => undefined, getCoherenceJournal: () => undefined },
  } as unknown as RouteContext));
  return { app, tracker, create, find, send, holdsLease };
}

describe('Telegram project topic creation', () => {
  it('binds the new topic before reporting success and replays an exact binding', async () => {
    const { app, tracker, create, find, send } = await fixture();
    const boundWhenSent: Array<string | undefined> = [];
    send.mockImplementation(async () => { boundWhenSent.push(tracker.get('momentum')?.telegramTopicId); return { messageId: 7 }; });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ topicId: 90101, projectId: 'momentum', projectVersion: 2, messageSent: true });
    expect(boundWhenSent).toEqual(['90101']);
    const readBack = await request(app).get('/projects/momentum').set(headers);
    expect(readBack.status).toBe(200);
    expect(JSON.stringify(readBack.body)).toContain('"telegramTopicId":"90101"');
    expect(tracker.get('momentum')?.telegramTopicId).toBe('90101');
    find.mockReturnValue(90101);
    const replay = await request(app).post(endpoint).set(headers).send(input);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ topicId: 90101, reused: true, projectVersion: 2 });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid input, stale versions and a non-holder before creating a topic', async () => {
    const { app, create, holdsLease } = await fixture();
    expect((await request(app).post(endpoint).set(headers).send({ ...input, kind: 'issue' })).status).toBe(400);
    expect((await request(app).post(endpoint).set(headers).send({ ...input, projectVersion: 8 })).status).toBe(409);
    holdsLease.mockReturnValue(false);
    expect((await request(app).post(endpoint).set(headers).send(input)).status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses to adopt an existing topic from a name match', async () => {
    const { app, tracker, create, send } = await fixture();
    create.mockResolvedValue({ topicId: 90101, reused: true, name: input.name });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toEqual({ error: 'project-topic-existing-conversation', topicId: 90101 });
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('reports the exact orphan topic if the registry changes during creation', async () => {
    const { app, tracker, create, send } = await fixture();
    create.mockImplementation(async () => {
      await tracker.update('momentum', { title: 'New title' });
      return { topicId: 90101, reused: false, name: input.name };
    });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toEqual({ error: 'project-topic-version-changed', topicId: 90101, projectId: 'momentum', currentVersion: 2 });
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a pending bind with the exact topic when the lease is lost during creation', async () => {
    const { app, tracker, create, holdsLease, send } = await fixture();
    create.mockImplementation(async () => {
      holdsLease.mockReturnValue(false);
      return { topicId: 90102, reused: false, name: input.name };
    });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(503);
    expect(result.body).toEqual({ error: 'project-topic-binding-pending', topicId: 90102, projectId: 'momentum' });
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a bound topic whose first message failed, and says so on replay', async () => {
    const { app, tracker, create, find, send } = await fixture();
    send.mockRejectedValueOnce(new Error('telegram down'));
    const first = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(first.status).toBe(503);
    expect(first.body).toEqual({ error: 'project-topic-follow-up-failed', topicId: 90101, projectId: 'momentum' });
    expect(tracker.get('momentum')?.telegramTopicId).toBe('90101');
    find.mockReturnValue(90101);
    const replay = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ topicId: 90101, reused: true, messageSent: false, firstMessageNotSent: true });
    expect(create).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('refuses a fresh topic id that another project already holds', async () => {
    const { app, tracker, send } = await fixture();
    await tracker.create({ id: 'other', kind: 'project', title: 'Other', description: 'Holds a stale binding.',
      phases: [{ id: 'phase', name: 'Proof' }] });
    await tracker.update('other', { telegramTopicId: '90101' });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toEqual({ error: 'project-topic-existing-conversation', topicId: 90101 });
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('does not report success when the store hands back a row without the binding', async () => {
    const { app, tracker, send } = await fixture();
    const before = tracker.get('momentum')!;
    vi.spyOn(tracker, 'update').mockResolvedValueOnce({ ...before, version: 2 });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ error: 'project-topic-binding-not-saved', topicId: 90101, projectId: 'momentum' });
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a quietly held first message as not sent', async () => {
    const { app, send } = await fixture();
    send.mockResolvedValueOnce({ delivered: false, recorded: true, quietId: 'q1', topicId: 90101 });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ topicId: 90101, messageSent: false, firstMessageHeld: true });
  });

  it('refuses a fresh topic id that a task record already holds', async () => {
    const { app, tracker } = await fixture();
    await tracker.create({ id: 'some-task', kind: 'task', title: 'Task', description: 'Holds a stale binding.',
      phases: [{ id: 'phase', name: 'Proof' }] });
    await tracker.update('some-task', { telegramTopicId: '90101' });
    const result = await request(app).post(endpoint).set(headers).send(input);
    expect(result.status).toBe(409);
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
  });

  it('records the exact topic id when a late success finishes after the request deadline', async () => {
    const { app, tracker, create } = await fixture({ timeoutMs: 40 });
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    let finished!: () => void;
    const done = new Promise<void>(resolve => { finished = resolve; });
    create.mockImplementation(async () => {
      await new Promise(r => setTimeout(r, 120));
      return { topicId: 90103, reused: false, name: input.name };
    });
    report.mockImplementation(() => { finished(); });
    const result = await request(app).post(endpoint).set(headers).send(input);
    expect(result.status).toBe(408);
    await done;
    expect(tracker.get('momentum')?.telegramTopicId).toBe('90103');
    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({ feature: 'routes.telegramProjectTopic' });
    expect(String(report.mock.calls.at(-1)?.[0].reason)).toContain('topic 90103');
    expect(String(report.mock.calls.at(-1)?.[0].reason)).toContain('binding saved');
    report.mockRestore();
  });

  it('records the exact topic id when a late refusal follows the request deadline', async () => {
    const { app, tracker, create, holdsLease } = await fixture({ timeoutMs: 40 });
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let finished!: () => void;
    const done = new Promise<void>(resolve => { finished = resolve; });
    create.mockImplementation(async () => {
      await new Promise(r => setTimeout(r, 120));
      holdsLease.mockReturnValue(false);
      return { topicId: 90104, reused: false, name: input.name };
    });
    report.mockImplementation(() => { finished(); });
    const result = await request(app).post(endpoint).set(headers).send(input);
    expect(result.status).toBe(408);
    await done;
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(String(report.mock.calls.at(-1)?.[0].reason)).toContain('topic 90104');
    expect(String(report.mock.calls.at(-1)?.[0].reason)).toContain('binding not saved');
    expect(logged.mock.calls.some(c => String(c[0]).includes('topic 90104'))).toBe(true);
    report.mockRestore();
    logged.mockRestore();
  });

  it('refuses to bind a replacement record that reuses the project id and version', async () => {
    const { app, tracker, create, send } = await fixture();
    create.mockImplementation(async () => {
      const original = tracker.get('momentum')!;
      await tracker.remove('momentum');
      await tracker.create({ id: 'momentum', kind: 'project', title: 'Replacement', description: 'Reuses the id.',
        phases: [{ id: 'phase', name: 'Proof' }] });
      // Force the same-millisecond case: identical id, version and createdAt.
      const replacement = tracker.get('momentum')! as { createdAt: string };
      replacement.createdAt = original.createdAt;
      return { topicId: 90105, reused: false, name: input.name };
    });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toEqual({ error: 'project-topic-project-replaced', topicId: 90105, projectId: 'momentum' });
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('reports an archive during creation as a version conflict with the current version', async () => {
    const { app, tracker, create, send } = await fixture();
    create.mockImplementation(async () => {
      await tracker.update('momentum', { status: 'archived' });
      return { topicId: 90106, reused: false, name: input.name };
    });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toEqual({ error: 'project-topic-version-changed', topicId: 90106, projectId: 'momentum', currentVersion: 2 });
    expect(send).not.toHaveBeenCalled();
  });

  it('does not report success when the update claims the binding but the store does not hold it', async () => {
    const { app, tracker, send } = await fixture();
    const before = tracker.get('momentum')!;
    vi.spyOn(tracker, 'update').mockResolvedValueOnce({ ...before, version: 2, telegramTopicId: '90101' });
    const result = await request(app).post(endpoint).set(headers).send({ ...input, firstMessage: 'Hello' });
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ error: 'project-topic-binding-not-saved', topicId: 90101, projectId: 'momentum' });
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps ordinary creation working without a project link', async () => {
    const { app, tracker, create } = await fixture();
    const result = await request(app).post(endpoint).set(headers).send({ name: 'Ordinary conversation' });
    expect(result.status).toBe(201);
    expect(result.body).not.toHaveProperty('projectId');
    expect(tracker.get('momentum')?.telegramTopicId).toBeUndefined();
    expect(create).toHaveBeenCalledOnce();
  });
});
