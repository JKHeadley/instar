/** GET /owner-standing-decisions/session-context: who sees the page, and what of it. Real routes, real count of people. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { MemoryPrivacy } from '../../src/users/MemoryPrivacy.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const page = (card: string) => `# Page\n<!-- card:start -->\n${card}\n<!-- card:end -->\nLong story below.\n`;
const EMPTY = { present: false, block: '' };
let home: string, stateDir: string, file: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'standing-page-'));
  stateDir = path.join(home, '.instar');
  file = path.join(stateDir, 'state', 'owner-standing-decisions.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
});
afterEach(() => SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'owner-standing-decisions-routes.test' }));

/** One agent. `telegram`: who may write to it; 'broken': the list cannot be read. `wired` false: memory protection is not connected yet. */
function agent(o: { enabled?: unknown; telegram?: number[] | 'broken'; wired?: boolean; session?: Record<string, unknown> } = {}) {
  const privacy = new MemoryPrivacy({
    stateDir, instarRoot: home, agentId: 'a', config: () => ({ enabled: o.enabled ?? false }) as never, users: () => [],
    reachable: () => { if (o.telegram === 'broken') throw new Error('no list'); return { telegramAuthorizedIds: o.telegram ?? [11] } as never; },
  });
  const wiring = o.wired === false ? {} : { memoryPrivacyWiring: { privacy, sandboxReady: () => true }, config: {} };
  const session = o.session && { id: 's', name: 'garden', tmuxSession: 'garden', status: 'running', startedAt: '2026-05-01T10:00:00.000Z', ...o.session };
  const auth = createConversationBindAuth(stateDir);
  const app = express();
  app.use(authMiddleware('tok'));
  app.use('/', createRoutes({
    config: { projectName: 'garden', projectDir: home, stateDir, port: 0, authToken: 'tok', sessions: {}, scheduler: {}, monitoring: {} },
    sessionManager: {
      listRunningSessions: () => (session ? [session] : []),
      memoryPrivacyStatus: () => SessionManager.prototype.memoryPrivacyStatus.call(wiring as never),
      settingsNameSeveralPeople: () => SessionManager.prototype.settingsNameSeveralPeople.call(wiring as never),
    },
    state: { getJobState: () => null, getSession: () => null, get: () => undefined }, startTime: new Date(), conversationBindAuth: auth,
  } as unknown as RouteContext));
  return async (headers: Record<string, string> = {}) => {
    const r = await request(app).get('/owner-standing-decisions/session-context')
      .set({ Authorization: 'Bearer tok', ...(session ? { 'X-Instar-Bind-Token': auth.mint('garden', [7]) } : {}), ...headers });
    expect(r.status).toBe(200);
    return r.body as { present: boolean; block: string };
  };
}

describe('GET /owner-standing-decisions/session-context', () => {
  it('is shown to the owner, to scheduled runs, and to any start on an agent of one person, also with memory protection off', async () => {
    fs.writeFileSync(file, page('- "Water the beds early." (42)'));
    for (const [name, o] of Object.entries({
      'owner, protection on, several people': { enabled: true, telegram: [11, 12], session: { memoryAudience: 'owner' } },
      'scheduled run, protection on, several people': { enabled: true, telegram: [11, 12], session: { jobSlug: 'watering', triggeredBy: 'scheduler:cron' } },
      'no marker, protection off, one person': { enabled: false },
      'scheduled run, protection off': { enabled: false, session: { jobSlug: 'watering', triggeredBy: 'scheduler:cron' } },
    })) {
      const r = await agent(o)();
      expect(r.present, name).toBe(true);
      expect(r.block, name).toContain('- "Water the beds early." (42)');
      expect(r.block, name).not.toContain('Long story');
    }
  });

  it('refuses a conversation that supplies a job name without a scheduler start', async () => {
    fs.writeFileSync(file, page('- Prune in spring.'));
    const read = agent({ enabled: true, telegram: [11, 12], session: { jobSlug: 'watering' } });
    expect(await read({ 'X-Instar-Memory-Scope': 'system' })).toEqual(EMPTY);
  });

  it('takes nothing away when a start proof matches no live run', async () => {
    fs.writeFileSync(file, page('- Prune in spring.'));
    const unmatched = { 'X-Instar-Memory-Scope': 'system', 'X-Instar-Standing-Page-Token': 'matches-no-run' };
    expect((await agent({ enabled: true })(unmatched)).present, 'one person, protection on').toBe(true);
    expect((await agent({ enabled: false })(unmatched)).present, 'one person, protection off').toBe(true);
    expect(await agent({ enabled: true, telegram: [11, 12] })(unmatched), 'several people').toEqual(EMPTY);
  });

  it('gives every other caller nothing, and no hint that there is a page', async () => {
    fs.writeFileSync(file, page('- "Water the beds early." (42)'));
    const several = { enabled: true, telegram: [11, 12] };
    expect((await agent({ ...several, session: { memoryAudience: 'owner' } })()).present).toBe(true); // the page is there
    for (const [name, o, headers] of [
      ['somebody else', { ...several, session: { memoryAudience: 'person:u2' } }],
      ['a scheduled run in a place of its own', { ...several, session: { jobSlug: 'watering', triggeredBy: 'scheduler:cron', memoryScopeDir: '/x' } }],
      ['no marker, several people', several],
      ['protection off, but the settings name two people', { enabled: false, telegram: [11, 12] }],
      ['a scheduled run, protection off, two people', { enabled: false, telegram: [11, 12], session: { jobSlug: 'watering', triggeredBy: 'scheduler:cron' } }],
      ['protection off, and the list of people cannot be read', { enabled: false, telegram: 'broken' as const }],
      ['protection not connected yet', { enabled: true, wired: false }],
      ['a narrower audience that the caller states', { enabled: false }, { 'X-Instar-Memory-Scope': 'person' }],
    ] as Array<[string, Parameters<typeof agent>[0], Record<string, string>?]>) expect(await agent(o)(headers), name).toEqual(EMPTY);
  });

  it('shows whole lines up to its limits, then the path; bytes count too', async () => {
    const read = agent();
    for (const letter of ['a', '\u4e2d']) {
      const lines = Array.from({ length: 80 }, (_, i) => `- ${String(i).padStart(2, '0')} ${letter.repeat(70)}`);
      fs.writeFileSync(file, page(lines.join('\n')));
      const { block } = await read();
      const shown = block.split('\n').filter((l) => l.startsWith('- '));
      expect(shown).toEqual(lines.slice(0, shown.length));
      expect(shown.length).toBeGreaterThan(20);
      expect(shown.length).toBeLessThan(80);
      expect(block).toContain(`The page goes on: ${file}`);
      expect(Buffer.byteLength(block)).toBeLessThan(10_000);
    }
    const { block } = await read();
    expect(block.split('\n').at(-1)).toBe('</owner-standing-decisions>');
  });

  it('says in one line when the page is there and cannot be shown, and nothing when there is none or it is empty', async () => {
    const read = agent();
    expect(await read()).toEqual(EMPTY);
    fs.writeFileSync(file, page('  '));
    expect(await read()).toEqual(EMPTY);
    for (const [name, text] of [['no marks', 'Water early.'], ['a mark twice', page('a') + page('b')], ['too large', page('x'.repeat(70_000))]]) {
      fs.writeFileSync(file, text!);
      expect((await read()).block, name).toBe(`The page of the owner's standing decisions could not be shown. Read ${file} before you hold work or ask the owner.`);
    }
    // The page may live elsewhere: a link is followed.
    fs.writeFileSync(path.join(home, 'elsewhere.md'), page('- Prune in spring.'));
    fs.renameSync(file, path.join(home, 'old.md'));
    fs.symlinkSync(path.join(home, 'elsewhere.md'), file);
    expect((await read()).block).toContain('- Prune in spring.');
  });
});
