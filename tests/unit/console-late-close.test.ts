/**
 * Forms of the console that close themselves a moment after their answer.
 * A person can close such a form at once and open another one: the late closing must
 * not take that one, and what is typed in it, away.
 * Runs the shipped console in jsdom with made-up answers. The late step is held and
 * started by the test, so no case waits for a clock.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Node = { textContent: string | null; click(): void; querySelector(q: string): Node | null; value: string; type: string };
type Form = {
  page: string; hash: string; ms: number; says: string;
  pin?: true; // the server keeps the PIN for this act and says so in its answer
  then?: string; // the address afterwards, where the form also leaves its page
  get: Record<string, unknown>; press: Array<[selector: string, text?: string]>;
};

const soon = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const demo = { id: 'uuid-1', name: 'demo', tmuxSession: 'demo', status: 'running', startedAt: soon(-10), platform: 'telegram', platformId: 1, platformName: 'Example', machineId: 'm1', machineNickname: 'Machine A', telemetry: { lastActivity: soon(-10), toolsUsed: [], eventCount: 0 } };
const sessions = {
  '/sessions': [demo],
  '/sessions?scope=pool': { sessions: [demo], pool: { enabled: false, selfMachineId: 'm1', selfMachineNickname: 'Machine A', machines: [], failed: [], duplicateTopics: [] } },
  '/topic-profile/options': { regime: 'live', doors: [], newTopicDefault: { framework: null, model: null } },
};
const job = { slug: 'tidy', name: 'Tidy up', description: 'Example', schedule: '0 */4 * * *', priority: 'medium', enabled: true, execute: { type: 'skill', value: 'tidy' }, origin: 'instar', hasUserFork: false, runsOnThisMachine: true, state: { slug: 'tidy', lastRun: soon(-120), lastResult: 'success', nextScheduled: soon(12), consecutiveFailures: 0 }, machineId: 'm1' };

/** One form per page: how a person gets to its last button, what it says then, and when it closes itself. */
const FORMS: Form[] = [
  { page: 'What I may do', hash: '#/settings/allowed', ms: 700, says: 'Switched to Collaborative.',
    get: { '/autonomy': { profile: 'supervised', resolved: { autoApplyUpdates: true }, availableProfiles: [] }, '/autonomy/history': { history: [] }, '/features': { features: [] }, '/guards?scope=pool': { machineId: 'm1', nickname: null, guards: [] } },
    press: [['.seg-step', 'Collaborative'], ['.sheet button', 'Switch']] },
  { page: 'Development', hash: '#/work/development?s=shipping', ms: 1200, says: 'Auto-merging is stopped; nothing new will be armed.',
    get: { '/green-pr-automerge': { lastTickAt: soon(-3), lastSuccessfulListAt: soon(-3), breaker: { open: false }, invariantOk: true, gate: { rollback: [], emergencyPause: [], poolArmed: true, mergeAllowed: true }, snapshot: { at: soon(-3), entries: [] }, episodes: [], armed: [], armedCount: 0, stuckRed: [] } },
    press: [['.dev-foot button', 'Stop auto-merging'], ['.sheet button', 'Stop auto-merging']] },
  // This slip also removes a sign-in from a machine, so ending it needs the PIN itself (src/server/everydayPages.ts, 'slip.end').
  { page: 'Permission slips, after the PIN', hash: '#/people/mandates', ms: 1000, pin: true, says: 'Revoked. Everything this slip allowed is refused from now on.',
    get: { '/mandate': { mandates: [{ id: 'm1', scope: 'example', agents: ['a'.repeat(32), 'b'.repeat(32)], authorities: [{ action: 'account-follow-me', bounds: { accountId: 'example', targetMachineId: 'm1', mechanism: 're-mint' } }], author: 'example', createdAt: soon(-60), expiresAt: soon(600), revoked: null, grants: [], authProof: 'x', authorshipValid: true }] }, '/mandate/audit?limit=200': { total: 0, chain: { ok: true }, entries: [] }, '/permissions/users': { users: [] } },
    press: [['.slip-card'], ['.sheet button[data-revoke]'], ['.sheet button[data-revoke-confirm]'], ['.sheet .pin-form button[type="submit"]']] },
  { page: 'Promises', hash: '#/work/promises', ms: 700, says: 'Marked as done.',
    get: { '/commitments?scope=mesh': { enabled: true, scope: 'mesh', commitments: [{ id: 'CMT-1', status: 'pending', owner: 'agent', blockedOn: 'user-input', createdAt: soon(-60), agentResponse: 'Do X', userRequest: 'Please X', viewSource: 'own', originMachineId: 'm1' }] } },
    press: [['#sec-waiting button.row'], ['.sheet-actions button', 'I handled this'], ['.confirm-row button', 'I handled this']] },
  { page: 'Schedule', hash: '#/work/schedule', ms: 700, says: 'Your copy is made; Edit now works on it.',
    get: { '/jobs': { jobs: [job], queue: [] }, '/jobs?scope=pool': { jobs: [job], count: 1, pool: { enabled: false, selfMachineId: 'm1', peersQueried: 0, peersOk: 0, failed: [] } } },
    press: [['#sec-coming button.row'], ['.more-actions button', 'Make my own copy'], ['.confirm-row button', 'Make my own copy']] },
  { page: 'Passwords', hash: '#/people/secrets', ms: 900, says: 'Cancelled. The link no longer works.',
    get: { '/secrets/pending': { pending: [{ token: 'tok1', label: 'Example', topicId: 1, createdAt: Date.now(), expiresAt: Date.now() + 600_000, expired: false, localUrl: '/secrets/drop/tok1', tunnelUrl: null }] } },
    press: [['button[data-more="tok1"]'], ['.sheet button[data-cancel]'], ['.sheet button[data-cancel-confirm]']] },
  { page: 'Sessions, closing one', hash: '#/work/sessions?s=demo', ms: 900, says: 'Closed.', then: '#/work/sessions', get: sessions,
    press: [['button.sess-more'], ['.sheet button[data-close]'], ['.sheet button[data-close-confirm]']] },
  { page: 'Sessions, starting one', hash: '#/work/sessions', ms: 1200, says: 'Started “example” with no conversation.', get: sessions,
    press: [['button[data-new]'], ['.sheet button[data-create]']] },
];

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const WAIT = { timeout: 5000, interval: 10 };
let dom: JSDOM;
const all = (q: string) => [...dom.window.document.querySelectorAll(q)] as unknown as Node[];
const says = () => all('.sheet .action-status').map((e) => e.textContent);

/** Open the page and press through to the form's answer. Returns the late steps it left and the number of reads so far. */
async function answered(form: Form, press = form.press) {
  const late: Array<() => void> = [];
  const count = { reads: 0 };
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: `http://localhost:4040/dashboard/console/${form.hash}`, pretendToBeVisual: true });
  dom.window.localStorage.setItem('instar_token', 't');
  Object.assign(dom.window, {
    scrollTo: () => {},
    Terminal: class { buffer = { active: { baseY: 0, viewportY: 0 } }; loadAddon() {} open() {} clear() {} onScroll() {} write() {} reset() {} scrollToBottom() {} dispose() {} },
    FitAddon: { FitAddon: class { fit() {} } },
  });
  const table: Record<string, unknown> = { '/sessions': { sessions: [] }, '/health': { project: { name: 'example' } }, '/pool': { enabled: false, selfMachineId: 'm1', machines: [] }, ...form.get };
  const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => JSON.parse(JSON.stringify(body)) });
  const later = globalThis.setTimeout;
  for (const [k, v] of Object.entries({
    window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history,
    localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    requestAnimationFrame: (fn: () => void) => later(fn, 0),
    setTimeout: (fn: () => void, ms?: number) => (ms === form.ms ? late.push(fn) : later(fn, ms)),
    setInterval: () => 0, // the page's own clocks stand still
    WebSocket: class { readyState = 0; send() {} close() {} },
    fetch: async (url: string, opts?: { method?: string; body?: string }) => {
      if (opts?.method && opts.method !== 'GET') return form.pin && !JSON.parse(opts.body ?? '{}').pin ? answer(403, { error: 'Operator PIN required', proof: 'pin', why: 'removes' }) : answer(200, {});
      count.reads++;
      return url in table ? answer(200, table[url]) : answer(404, {});
    },
  })) vi.stubGlobal(k, v);
  vi.resetModules();
  await import('../../dashboard/console/console.js');
  for (const [selector, text] of press) {
    const button = await vi.waitFor(() => {
      const hit = all(selector).find((b) => !text || b.textContent === text || b.querySelector('.seg-label')?.textContent === text);
      if (!hit) throw new Error(`${form.page}: no button ${selector} ${text ?? ''}`);
      return hit;
    }, WAIT);
    for (const box of all('.sheet .pin-input, .sheet input[aria-label="Name"]')) box.value = box.type === 'password' ? '123456' : 'example';
    button.click();
  }
  await vi.waitFor(() => expect(late).toHaveLength(1), WAIT);
  return { closeLate: () => late[0](), count };
}

afterEach(async () => {
  await new Promise((r) => setTimeout(r, 0)); // the page finishes drawing before its document goes
  dom?.window.close();
  vi.unstubAllGlobals();
});

describe('a form that closes itself after its answer', () => {
  it.each(FORMS)('$page: leaves a form opened meanwhile alone, with what is typed in it', async (form) => {
    const { closeLate, count } = await answered(form);
    expect(says()).toContain(form.says);
    all('.sheet-close')[0].click();
    const { sheet, el } = await import('../../dashboard/console/ui.js');
    const draft = el('textarea', {}) as Node;
    sheet({ title: 'Another form' }, draft);
    draft.value = 'my draft';
    const { hash } = dom.window.location;
    const before = count.reads;
    closeLate();
    expect(all('.sheet textarea')[0]?.value).toBe('my draft');
    expect(dom.window.location.hash).toBe(hash);
    await vi.waitFor(() => expect(count.reads).toBeGreaterThan(before), WAIT); // the page behind it is still brought up to date
  });

  it.each(FORMS)('$page: still closes by itself', async (form) => {
    const { closeLate, count } = await answered(form);
    expect(says()).toContain(form.says);
    const before = count.reads;
    closeLate();
    expect(all('.sheet')).toEqual([]);
    expect(dom.window.location.hash).toBe(form.then ?? form.hash);
    await vi.waitFor(() => expect(count.reads).toBeGreaterThan(before), WAIT);
  });

  it('closes by itself also when "Keep it" was pressed while the request was running', async () => {
    const form = FORMS.find((f) => f.page === 'Passwords')!;
    const { closeLate } = await answered(form, [...form.press, ['.sheet .confirm-row button', 'Keep it']]);
    closeLate();
    expect(all('.sheet')).toEqual([]);
  });

  it('no page closes "whatever is open" from a timer', () => {
    const found = fs.readdirSync(CONSOLE).filter((f) => f.endsWith('.js')).flatMap((f) => fs.readFileSync(path.join(CONSOLE, f), 'utf8').split('\n')
      .flatMap((line, i) => (/setTimeout\(\s*(?:closeSheet\b|\([^)]*\)\s*=>\s*\{?\s*closeSheet\()/.test(line) ? [`${f}:${i + 1}`] : [])));
    expect(found).toEqual([]);
  });
});
