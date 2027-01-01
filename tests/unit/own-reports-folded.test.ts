import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isOwnReport } from '../../src/messaging/ownReports.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { mountNotificationRoutes } from '../../src/server/notificationRoutes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const row = (sourceContext: string, text: string, category = 'attention-item') => ({ category, sourceContext, text });

const BUSY = 'This machine is overloaded and has stopped taking new work\nLoad verdict: saturated. New automatic work waits until it eases; one recovery session stays free.';
const STUCK = "⚠️ A task I was running got stuck and wouldn't stop on its own. I had to force it to close. I'm picking back up now.";
/** One whole report of each kind of source: a program, a family of programs, a collecting program, a report without a program name, a worktree report. */
const REPORTS: Array<[string, string]> = [
  ['work-admission', BUSY],
  ['ws7-pin-persistence', 'Topic 12 (name unresolved) placement diverged from its pin\nTopic 12 (name unresolved) placement diverged from its pin'],
  ['degradation', 'Green-PR auto-merge needs attention\nPR #12 red for 3h — Docs Coverage, Unit Tests (node 20, shard 1/4)\nPR #13 red for 4h — Secret Scan'],
  ['self-action-governor', 'Request flood detected\nOver the last 7 days, the limits would have blocked more than a quarter of requests for lamp-check, door-check. Observation continues.'],
  ['self-action-governor', 'Observed actions are ready for promotion\nFor 30 days, lamp-check met the criteria for enforcing limits. You decide whether to turn enforcement on.'],
  ['health-check', 'degradation:some-check on Kitchen Mac\ndegradation:some-check on Kitchen Mac: seen since 2026-01-02T12:00:00.000Z; owned by the subsystem that reported it (some-check)'],
  ['src/commands/server.ts', STUCK],
  ['x', 'Worktree activity detected after session "security-review" completed:\n\nUNMERGED WORK:\n  Branch: one-tap-sign-in\n  Commits ahead: 2\n  Files: src/password.ts\n\n\nAction needed: merge or delete these branches to prevent work loss.'],
  ['x', 'Stale worktrees detected:\n  echo/security-tap — 60h old\n\nOrphan branches:\n  one-tap-pairing'],
];

describe('which notices are the agent\'s own reports', () => {
  it('folds the whole of a known report, and keeps the same report on top as soon as it goes on with anything else', () => {
    for (const [program, report] of REPORTS) {
      expect(isOwnReport(row(program, report)), report).toBe(true);
      for (const more of ['Stop the upload.', '— choose a device', 'Choose a computer to continue.', 'Could you pause the upload?', 'Something nobody has named yet.'])
        for (const joint of [' ', '. ', '\n', '\n\n']) expect(isOwnReport(row(program, report + joint + more)), report + joint + more).toBe(false);
    }
  });
  it('leaves an unknown program, an unknown report and an inherited name on top', () => {
    for (const program of ['a-program-of-tomorrow', 'constructor', '__proto__', 'toString']) expect(isOwnReport(row(program, BUSY)), program).toBe(false);
    for (const [program] of REPORTS) expect(isOwnReport(row(program, 'This needs you.')), program).toBe(false);
    expect(isOwnReport(row('degradation', 'Green-PR auto-merge needs attention\nPR #12 changes docs/a.md — it waits for your code-owner review on GitHub'))).toBe(false);
    expect(isOwnReport(row('src/commands/server.ts', "I've restarted my session for this conversation and I'm ready."))).toBe(false);
    expect(isOwnReport(row('work-admission', BUSY, 'owner-decision'))).toBe(false);
  });
  it('folds a letter between agents, but never one that speaks of a person, asks, or comes from another source', () => {
    const hub = 'src/threadline/CollaborationSurfacer.ts';
    const started = (gist: string) => `🧵 garden-agent started a Threadline conversation:\n${gist}\n\n(Reply here if you want to weigh in.)`;
    const nudged = (gist: string) => `🧵 collaboration re-drive — garden-agent\nNudged garden-agent on CMT-12 (1/2): ${gist}`;
    for (const letter of [started, nudged]) {
      const plain = letter('The list is written, and a pin of it waits.');
      expect(isOwnReport(row(hub, plain))).toBe(true);
      expect(isOwnReport(row('x', plain))).toBe(false);
      expect(isOwnReport(row(hub, plain + '\nStop the upload.'))).toBe(false);
      for (const ask of ['Action required from the owner: choose a device.', 'Owner must confirm the change.', 'Tell your human.', 'Please read it.', 'Could you read it?', 'It needs you.', 'Enter the PIN.', 'A payment failed.'])
        expect(isOwnReport(row(hub, letter(ask))), ask).toBe(false);
    }
    expect(isOwnReport(row(hub, 'collaboration re-drive: the change waits.'))).toBe(false);
  });
  it('takes nothing behind a name for a part of the name', () => {
    const more = ' — choose a device';
    expect(isOwnReport(row('health-check', 'disk-low on Kitchen Mac\ndisk-low on Kitchen Mac: seen since 2026-01-02T12:00:00.000Z; owned by the disk steward'))).toBe(true);
    expect(isOwnReport(row('health-check', `disk-low on Kitchen Mac${more}\ndisk-low on Kitchen Mac: seen since 2026-01-02T12:00:00.000Z; owned by the disk steward`))).toBe(false);
    expect(isOwnReport(row('health-check', `disk-low on Kitchen Mac\ndisk-low on Kitchen Mac: seen since 2026-01-02T12:00:00.000Z; owned by the disk steward${more}`))).toBe(false);
    expect(isOwnReport(row('lease-job-coverage', `Scheduled jobs need review after lease handoff\nCoverage uncertain for 1 peer(s): Kitchen Mac${more}`))).toBe(false);
  });
});

describe('the feed', () => {
  const cleanup: Array<() => Promise<void>> = [];
  afterEach(async () => { for (const close of cleanup.splice(0)) await close(); });
  it('leaves them out, counts them apart, and gives all of them when asked for', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'own-reports-'));
    const gate = new NotificationSelectivityGate(root, 'machine-a', () => ({ enabled: true, dryRun: false }));
    cleanup.push(async () => { await gate.close(); SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/own-reports-folded.test.ts' }); });
    await gate.store.record({ ...row('work-admission', BUSY), topicId: 5 });
    await gate.store.record({ ...row('daily-note', 'The daily note is written.', 'job-status'), topicId: 5 });
    const app = express(), router = express.Router(); app.use(express.json());
    mountNotificationRoutes(router, { config: { stateDir: root }, telegram: { selectivity: gate } } as unknown as RouteContext, () => false); app.use(router);
    const texts = async (query: string) => { const { body } = await request(app).get('/notifications/quiet?' + query); return { texts: body.items.map((i: { text: string }) => i.text).sort(), unread: body.unread, own: body.ownReports }; };
    expect(await texts('unread=true')).toEqual({ texts: ['The daily note is written.'], unread: 1, own: 1 });
    expect(await texts('unread=true&category=own-reports')).toEqual({ texts: [BUSY], unread: 1, own: 1 });
    expect((await texts('topicId=5')).texts).toHaveLength(2);
    expect((await texts('category=attention-item')).texts).toEqual([BUSY]);
    // Read reports stay reachable when the person looks at all notices: the number counts what the fold will list.
    await gate.store.ack(gate.store.list({ own: true })[0].id);
    expect((await texts('unread=true')).own).toBe(0);
    expect(await texts('unread=false&category=own-reports')).toEqual({ texts: [BUSY], unread: 1, own: 1 });
  });
  it('a request never disappears into the row of a report, in either order, also when the rows overflow', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'own-reports-'));
    const gate = new NotificationSelectivityGate(root, 'machine-a', () => ({ enabled: true, dryRun: false }));
    cleanup.push(async () => { await gate.close(); SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/own-reports-folded.test.ts' }); });
    const report = BUSY, asks = 'This needs you.', top = () => gate.store.list({ own: false, limit: 200 }).map(r => r.text);
    for (const [topicId, order] of [[1, [report, asks]], [2, [asks, report]]] as Array<[number, string[]]>) {
      for (const text of order) await gate.store.record({ ...row('work-admission', text), topicId });
      expect(gate.store.list({ topicId }).map(r => [r.text, r.count]).sort()).toEqual([[report, 1], [asks, 1]].sort());
    }
    for (let topicId = 100; topicId < 200; topicId++) await gate.store.record({ ...row('work-admission', report), topicId });
    const before = top().length;
    for (const text of [report, asks, report]) await gate.store.record({ ...row('work-admission', text), topicId: 900 });
    expect(top()).toHaveLength(before + 1);
    expect(gate.store.list({ own: true, limit: 200 }).every(r => r.text === report)).toBe(true);
  });
});

describe('the page', () => {
  let dom: JSDOM;
  afterEach(() => { dom?.window.close(); vi.unstubAllGlobals(); vi.resetModules(); });
  const item = (id: string, extra = {}) => ({ id, machineId: 'machine-a', category: 'attention-item', text: 'This machine is busy.', count: 1, read: false, updatedAt: new Date().toISOString(), ...extra });
  async function open(own: object, top: object = {}) {
    dom = new JSDOM('<main id="page"></main>', { url: 'https://agent.example/dashboard', pretendToBeVisual: true });
    vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document); vi.stubGlobal('localStorage', dom.window.localStorage);
    const fetch = vi.fn(async (url: string, options?: RequestInit) => ({ ok: true, json: async () => options?.method === 'PATCH' ? { ok: true }
      : url.includes('selectivity') ? { categories: [], jobs: [] }
        : url.includes('category=own-reports') ? { items: [], unread: 1, ownReports: 2, hasMore: false, unavailable: [], ...own }
          : url.includes('/quiet?') ? { items: [item('top-1', { text: 'The daily note is written.' })], unread: 1, ownReports: 2, unavailable: [], ...top } : {} }));
    vi.stubGlobal('fetch', fetch);
    const main = document.querySelector('main')!, { renderNotifications } = await import('../../dashboard/console/notifications.js');
    return { main, fetch, render: (view?: object) => renderNotifications(main, {}, view), fold: () => main.querySelector<HTMLDetailsElement>('details.own-reports')! };
  }
  it('shows the number, reads the reports only when opened, and counts down when one is marked read', async () => {
    const page = await open({ items: [item('own-1')] }), { main, fetch } = page;
    await page.render();
    const fold = page.fold(), asked = () => fetch.mock.calls.filter(([url]) => String(url).includes('own-reports')).length;
    expect(main.querySelector('h2')!.textContent).toBe('1 unread notices');
    expect(fold).not.toBeNull();
    expect(fold.querySelector('summary')!.textContent).toBe('The agent’s own reports (2)');
    expect(asked()).toBe(0);
    fold.open = true;
    await vi.waitFor(() => expect(fold.querySelector('article')?.textContent).toContain('This machine is busy.'));
    expect(asked()).toBe(1);
    const button = fold.querySelector<HTMLButtonElement>('article button')!; button.click(); button.click();
    await vi.waitFor(() => expect(fold.querySelector('article')).toBeNull());
    expect(fold.querySelector('summary')!.textContent).toBe('The agent’s own reports (1)');
    expect(main.textContent).toContain('The daily note is written.');
  });
  it('keeps a report in the view of all notices when it is marked read', async () => {
    const page = await open({ items: [item('own-1')] }); await page.render({ unread: false });
    const fold = page.fold(); expect(fold).not.toBeNull(); fold.open = true;
    await vi.waitFor(() => expect(fold.querySelector('article button')).not.toBeNull());
    fold.querySelector<HTMLButtonElement>('article button')!.click();
    await vi.waitFor(() => expect(fold.querySelector('article')!.textContent).toContain('Read.'));
    expect(fold.querySelector('article button')).toBeNull();
    expect(fold.querySelector('summary')!.textContent).toBe('The agent’s own reports (2)');
  });
  it('a report that can only be marked on its own computer has no button, and a computer that did not answer is named as missing', async () => {
    const page = await open({ items: [item('own-1', { machineId: 'machine-b', canMarkRead: false })], unavailable: ['machine-c'] }); await page.render({ unread: true });
    const fold = page.fold(); expect(fold).not.toBeNull(); fold.open = true;
    await vi.waitFor(() => expect(fold.querySelector('article')?.textContent).toContain('Mark it as read there.'));
    expect(fold.querySelector('article button')).toBeNull();
    expect(fold.textContent).toContain('Some machines did not answer. Their reports are unknown until they return.');
  });
});
