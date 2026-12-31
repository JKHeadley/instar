/**
 * Console Machines page (docs/specs/console-features/capacity.md, "Machines"):
 * headline per state, the never-"offline" rule, the single-machine card, the
 * server liveness override, connections, this machine's parts and usage, and the
 * shipped page in jsdom (no stray "null", a card opens its sheet).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { buildMachinesPage, stateOf, loadVerdict, ropesFor, healthOf, usageOf, poolUsageOf, openBreakers, poolNames, ackResultWords, waitingMachines, waitingAnswerWords, BREAKER_READ } from '../../dashboard/console/machines-model.js';
import { NEED_SOURCES } from '../../dashboard/console/needs-model.js';

const NOW = Date.parse('2026-10-25T23:30:00Z');
const ok = (data: unknown) => ({ ok: true, data });
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const mach = (over: Record<string, unknown>) => ({ machineId: 'm1', nickname: 'Mac Studio', online: true, routerReceivedAt: minsAgo(0.2), loadAvg: 4, hardware: { cpuCores: 16 }, ...over });

describe('machines page model', () => {
  it('fails honestly', () => {
    expect(buildMachinesPage({ ok: false, reason: 'no answer within 5 seconds' }, null, NOW).ok).toBe(false);
  });
  it('all answering', () => {
    const p = buildMachinesPage(ok({ selfMachineId: 'm1', machines: [mach({}), mach({ machineId: 'm2', nickname: 'Mac Mini' })] }), null, NOW);
    expect(p.headline).toBe('Both machines are answering.');
    expect(p.machines.find((m) => m.isSelf)!.name).toBe('Mac Studio');
  });
  it('order never depends on which machine served the page: trouble first, then the leading machine', () => {
    const pool = (self: string) => ok({ selfMachineId: self, router: { holder: 'm2' }, machines: [mach({}), mach({ machineId: 'm2', nickname: 'Mac Mini' }), mach({ machineId: 'm3', nickname: 'Laptop' })] });
    const a = buildMachinesPage(pool('m1'), null, NOW).machines.map((m) => m.name);
    const b = buildMachinesPage(pool('m3'), null, NOW).machines.map((m) => m.name);
    expect(a).toEqual(['Mac Mini', 'Laptop', 'Mac Studio']);
    expect(b).toEqual(a);
  });
  it('poolUsageOf reads every machine from the pooled resources answer, and an older single-machine answer', () => {
    const u = poolUsageOf(ok({ machine: 'Mac Studio', headline: 'x', combined: { headline: '2 of 3 machines · 8.1 GB of memory', busiest: 'Busiest: Mac Studio, 43% CPU', notAnswering: ['Mama PC'] }, machines: [
      { name: 'Mama PC', state: 'not-answering', line: 'Not answering', sessions: [] },
      { name: 'Mac Studio', state: 'answering', line: '43% CPU · 6.1 GB', server: { name: 'The agent server', cpuPercent: 4, memoryBytes: 1e9 }, sessions: [{ name: 'build', cpuPercent: 20, memoryBytes: 5e8 }] },
    ] }));
    expect(u).toMatchObject({ ok: true, pooled: true, summary: '2 of 3 machines · 8.1 GB of memory', notAnswering: ['Mama PC'] });
    expect(u.byName['Mama PC']).toEqual({ line: 'Not answering', state: 'not-answering', rows: [] });
    expect(u.byName['Mac Studio'].rows.map((r: { main: string }) => r.main)).toEqual(['The agent server', 'build']);
    const old = poolUsageOf(ok({ machine: 'Mac Studio', enabled: true, headline: 'Instar is using 4% CPU', sessions: [] }));
    expect(old).toMatchObject({ ok: true, pooled: false, summary: 'Instar is using 4% CPU' });
    expect(Object.keys(old.byName)).toEqual(['Mac Studio']);
    expect(poolUsageOf({ ok: false, reason: 'timed out' })).toEqual({ ok: false, reason: 'timed out' });
  });
  describe('a list of sessions that leaves some out says so (What’s using it)', () => {
    const session = (n: number) => ({ name: `job ${n}`, cpuPercent: 1, memoryBytes: 1e8 });
    const rowsFor = (shown: number, sessionsShownOf?: unknown) => poolUsageOf(ok({ machines: [{
      name: 'Machine A', state: 'answering', line: '43% CPU · 6.1 GB', server: { name: 'The agent server', cpuPercent: 4, memoryBytes: 1e9 },
      sessions: Array.from({ length: shown }, (_, i) => session(i)), sessionsShownOf,
    }] })).byName['Machine A'].rows as Array<{ main: string; sub: string }>;

    it('partial: the last row names both numbers, and the server is in neither', () => {
      const rows = rowsFor(5, 12);
      expect(rows).toHaveLength(7);
      expect(rows[0]).toEqual({ main: 'The agent server', sub: '4% CPU · 1.0 GB' });
      expect(rows[1]).toEqual({ main: 'job 0', sub: '1% CPU · 0.1 GB' });
      expect(rows.at(-1)).toEqual({ main: 'Showing 5 of 12 sessions', sub: '' });
    });

    it('complete, or no usable total: nothing is added', () => {
      for (const total of [5, undefined, null, 'many', 0]) expect(rowsFor(5, total).map((r) => r.main).join()).not.toContain('Showing');
      expect(rowsFor(0, 0)).toHaveLength(1);
    });

    it('the answer of an older server, which is cut on this page, says so too', () => {
      const old = (n: number) => poolUsageOf(ok({ machine: 'Machine A', enabled: true, headline: 'x', sessions: Array.from({ length: n }, (_, i) => session(i)) })).self.rows as Array<{ main: string }>;
      expect(old(7).map((r) => r.main)).toEqual(['job 0', 'job 1', 'job 2', 'job 3', 'job 4', 'Showing 5 of 7 sessions']);
      expect(old(5)).toHaveLength(5);
    });
  });
  it('names a struggling machine, and one that is not answering, never "offline"', () => {
    const p = buildMachinesPage(ok({ machines: [mach({}), mach({ machineId: 'm2', nickname: 'Mama PC', loadAvg: 64 })] }), null, NOW);
    expect(p.headline).toBe('Mama PC is struggling.');
    const q = buildMachinesPage(ok({ machines: [mach({}), mach({ machineId: 'm3', nickname: 'Laptop', routerReceivedAt: minsAgo(40) })] }), null, NOW);
    expect(q.headline).toBe("Laptop isn't answering.");
    expect(JSON.stringify(q)).not.toMatch(/offline/i);
  });
  it('a machine with no evidence is unclear, not dead', () => {
    const p = buildMachinesPage(ok({ machines: [mach({}), mach({ machineId: 'm2', nickname: 'Laptop', routerReceivedAt: undefined })] }), null, NOW);
    expect(p.headline).toBe("I can't see Laptop clearly right now.");
  });
  it('a single-machine install gets one card', () => {
    const p = buildMachinesPage(ok({ enabled: false, machines: [] }), null, NOW);
    expect(p.single).toBe(true);
    expect(p.machines).toHaveLength(1);
    expect(p.headline).toBe('One machine, answering.');
  });
  it('the server liveness block wins over the estimate when present', () => {
    expect(stateOf(mach({ liveness: { state: 'struggling', evidenceAt: minsAgo(3) } }), NOW)).toMatchObject({ state: 'attn', label: 'struggling', estimated: false });
    expect(stateOf(mach({}), NOW).estimated).toBe(true);
  });
  describe('a machine that does not answer: for how long, and whether anything is fixing it', () => {
    const away = (over: Record<string, unknown>) => mach({ machineId: 'm2', nickname: 'Laptop', liveness: { state: 'unreachable', shape: 'silent', source: 'direct', evidenceAt: minsAgo(180) }, ...over });
    const page = (m: unknown) => buildMachinesPage(ok({ selfMachineId: 'm1', machines: [mach({}), m] }), null, NOW);
    it('silent for three hours and reconnecting', () => {
      const p = page(away({ reconnect: { state: 'retrying' } }));
      expect(p.headline).toBe("Laptop isn't answering.");
      expect(p.sub).toContain('Laptop: not answering for 3 hours; reconnecting by itself.');
      expect(p.machines[0]).toMatchObject({ name: 'Laptop', state: 'bad', absence: 'not answering for 3 hours; reconnecting by itself' });
    });
    it('silent for three hours and nothing known to be fixing it', () => {
      expect(page(away({})).machines[0].absence).toBe('not answering for 3 hours; not known whether anything is fixing it');
    });
    it('one known only from a relayed note keeps the time of that note', () => {
      expect(page(away({ liveness: { state: 'unreachable', shape: 'silent', source: 'relayed', evidenceAt: minsAgo(180) } })).machines[0].absence).toBe('not answering (for how long is not known); not known whether anything is fixing it; last evidence 3 hours ago');
    });
    it('one that refuses the connection does not answer either', () => {
      expect(page(away({ liveness: { state: 'unreachable', shape: 'refusing', source: 'direct', evidenceAt: minsAgo(180) } })).machines[0]).toMatchObject({ state: 'bad', absence: expect.stringContaining('for 3 hours') });
    });
    it.each([
      ['struggling', { state: 'unreachable', shape: 'struggling', source: 'direct', evidenceAt: minsAgo(3) }, 'attn', 'struggling'],
      ['not checked recently', { state: 'stale', source: 'relayed', evidenceAt: minsAgo(50) }, 'stale', 'stale'],
      ['without any evidence', { state: 'unknown', source: 'none', evidenceAt: null }, 'unknown', 'unknown'],
      ['answering', { state: 'live', source: 'direct', evidenceAt: minsAgo(0.3) }, 'ok', 'live'],
    ])('one that is %s is not said to be away', (_what, liveness, state, label) => {
      const row = page(away({ liveness })).machines.find((m: { name: string; absence?: string | null }) => m.name === 'Laptop');
      expect(row).toMatchObject({ state, label });
      expect(row!.absence ?? null).toBeNull();
    });
  });
  it('load verdicts', () => {
    expect(loadVerdict(0.5)).toBe('ok'); expect(loadVerdict(1.5)).toBe('busy'); expect(loadVerdict(3)).toBe('overloaded'); expect(loadVerdict(undefined)).toBeNull();
  });
  it('connections in words, unknown when the health read failed', () => {
    const health = ok({ multiMachine: { syncStatus: { ropeHealth: [{ peer: 'm2', kind: 'tailscale', state: 'healthy', lastResultAt: NOW - 60_000 }, { peer: 'm2', kind: 'cloudflare', state: 'healthy', lastResultAt: null }] } } });
    const r = ropesFor('m2', health, NOW)!;
    expect(r.map((x) => x.kind)).toEqual(['Tailscale', 'Tunnel']);
    expect(r[1].state).toBe('unknown');
    expect(ropesFor('m2', { ok: false, reason: 'x' }, NOW)).toBeNull();
  });
  it('this machine’s parts and usage, honest on failure', () => {
    expect(healthOf(ok({ activeCapabilities: [{ label: 'A', status: 'active' }], issues: [] })).summary).toBe('All 1 parts working.');
    expect(healthOf(ok({ activeCapabilities: [], issues: [{ title: 'Broken' }] })).summary).toBe('1 part needs a look.');
    expect(healthOf(ok({ activeCapabilities: [] })).ok).toBe(false);
    const u = usageOf(ok({ sources: [{ source: 'aggregate', currentCpuPercent: 55, currentRssBytes: 12e9, peakCpuPercent: 61 }, { source: 'session:abc', currentCpuPercent: 3, currentRssBytes: 5e8 }] }), { abc: 'Fix it' });
    expect(u.summary).toContain('55% CPU');
    expect(u.rows[0].main).toBe('Fix it');
  });
});

describe('machines page in a DOM', () => {
  let dom: JSDOM;
  afterEach(() => dom?.window.close());
  it('opens the largest measured owners and the last real clearing without exposing paths', async () => {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const pool = { selfMachineId: 'm1', machines: [mach({ nickname: 'Local' }), mach({ machineId: 'm2', nickname: 'Remote' })] };
    const owners = [1, 6, 2, 4, 5, 3].map(n => ({ owner: 'group' + n, agent: true, bytes: n * 1e9 }));
    owners[1] = { owner: '~/Projects', agent: false, bytes: 6e9 };
    const status = { measured: true, freeBytes: 41e9, totalBytes: 994e9, wholeDisk: { at: Date.now() - 13 * 3600000, partial: true, owners },
      prune: { lastRun: { dryRun: false, bytesFreed: 9e9, at: Date.now() - 7200000, categories: [{ category: 'npm-cache', bytesFreed: 9e9 }] } } };
    const doc = dom.window.document;
    const get = async (url: string) => url === '/pool' ? ok(pool) : url === '/disk-steward?scope=pool'
      ? ok({ peers: [{ machineId: 'm2', status }] }) : { ok: false };
    await renderMachines(doc.querySelector('main'), { get });
    const cards = [...doc.querySelectorAll<HTMLButtonElement>('.machine-card')];
    for (const name of ['Remote', 'Local']) {
      cards.find(c => c.querySelector('.mc-name')?.textContent === name)!.click();
      const details = [...doc.querySelectorAll<HTMLDetailsElement>('.sheet-body dd details')].pop()!;
      expect(details).toBeDefined();
      expect(details.open).toBe(false);
      details.querySelector('summary')!.click();
      await vi.waitFor(() => expect(details.childElementCount).toBeGreaterThan(1));
      if (name === 'Local') {
        expect(details.textContent).toContain('No reading yet of what takes the space');
        expect(details.textContent).not.toContain('Projects');
        continue;
      }
      expect(details.querySelectorAll('.meter')).toHaveLength(5);
      expect(details.textContent).toContain('Some folders are larger than shown.');
      expect(details.textContent).toContain('Measured 13 h ago.');
      expect(details.textContent).toContain('Projects folder · 6 GB');
      expect(details.textContent).toContain('Agent Group5 · 5 GB');
      expect(details.textContent).toContain('Cleared: 9 GB, 2 h ago · downloaded packages');
      expect(details.textContent).not.toMatch(/group1|~\/|npm-cache/);
    }
  });
  it('ranks an unfinished own folder from saved sizes and combines hidden folders', async () => {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const at = Date.now() - 48 * 3600000;
    const disk = { measured: true, freeBytes: 16e9, totalBytes: 100e9, sizes: { at, folders: [{ bytes: 7e9 }, { bytes: 8e9 }] },
      wholeDisk: { at, partial: true, unfinished: ['~/.instar/agents/demo'], notOpenedBytes: 33e9,
        owners: [{ owner: 'peer', agent: true, bytes: 9e9 }, { owner: '~/.one', bytes: 3e9 }, { owner: '~/.two', bytes: 4e9 }] },
      prune: { lastRun: { at, bytesFreed: 2e9, categories: [{ category: 'context-archive', bytesFreed: 2e9 }] } } };
    const get = async (url: string) => url === '/pool' ? ok({ selfMachineId: 'm1', machines: [mach({ nickname: 'Local' })] })
      : url === '/health' ? ok({ project: 'demo' }) : url === '/disk-steward?scope=pool' ? ok(disk) : { ok: false };
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get });
    doc.querySelector<HTMLButtonElement>('.machine-card')!.click();
    const details = doc.querySelector<HTMLDetailsElement>('.sheet-body dd details')!;
    details.querySelector('summary')!.click();
    await vi.waitFor(() => expect(details.textContent).toContain('Not fully measured: Demo, at least 15 GB'));
    expect(details.querySelector('.meter')?.parentElement?.textContent).toContain('Agent Demo · 15 GB');
    expect(details.querySelectorAll('.meter')).toHaveLength(3);
    expect(details.textContent).toContain('Other home folders · 7 GB');
    expect(details.textContent).toContain('Not opened or not measured: 18 GB');
    expect(details.textContent).toContain('Cleared: 2 GB, 2 days ago · old packed work logs');
    expect(details.textContent).not.toContain('~/');
  });
  it('does not call folders larger than shown when their own reading was complete', async () => {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const disk = { measured: true, freeBytes: 16e9, totalBytes: 100e9, sizes: { at: Date.now(), partial: false, folders: [{ name: 'logs', bytes: 7e9 }] } };
    const get = async (url: string) => url === '/pool' ? ok({ selfMachineId: 'm1', machines: [mach({ nickname: 'Local' })] })
      : url === '/disk-steward?scope=pool' ? ok(disk) : { ok: false };
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get });
    doc.querySelector<HTMLButtonElement>('.machine-card')!.click();
    const details = doc.querySelector<HTMLDetailsElement>('.sheet-body dd details')!;
    details.querySelector('summary')!.click();
    await vi.waitFor(() => expect(details.textContent).toContain('own folders were measured.'));
    expect(details.textContent).not.toContain('Some folders are larger than shown.');
  });
  it('shows storage for the selected peer and keeps the sheet when the disk read fails', async () => {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const pool = { selfMachineId: 'm1', machines: [mach({ nickname: 'Local' }), mach({ machineId: 'm2', nickname: 'Remote' })] };
    const status = { measured: true, freeBytes: 38 * 2 ** 30, totalBytes: 926 * 2 ** 30,
      prune: { lastRun: { dryRun: false, bytesFreed: 9e9, at: Date.now() - 7200000 } } };
    const doc = dom.window.document;
    for (const failed of [false, true]) {
      const get = async (url: string) => {
        if (url === '/pool') return ok(pool);
        if (url !== '/disk-steward?scope=pool') return { ok: false };
        if (failed) throw new Error('unavailable');
        return ok({ ...status, freeBytes: 88e9, peers: [{ machineId: 'm2', status }] });
      };
      await renderMachines(doc.querySelector('main'), { get });
      [...doc.querySelectorAll<HTMLButtonElement>('.machine-card')].find(c => c.querySelector('.mc-name')?.textContent === 'Remote')!.click();
      const sheet = [...doc.querySelectorAll('.sheet-body')].pop()!;
      expect(sheet.querySelector('dt')?.textContent).toBe('Storage');
      expect(sheet.querySelector('dd')?.textContent).toBe(failed ? 'no reading' : '41 GB of 994 GB free (4%); 9.0 GB cleared 2 h ago; uploads are refused until there is room');
      expect(sheet.textContent).toContain('State');
    }
  });
  it.each([false, true])('shows a legacy self reading on the serving card and its sheet (pool enabled: %s)', async (pooled) => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const legacy = { machine: 'This machine', enabled: true, headline: '4% CPU', server: { name: 'Agent server' }, sessions: [{ name: 'Local task' }] };
    const pool = pooled ? { selfMachineId: 'm1', machines: [mach({}), mach({ machineId: 'm2', nickname: 'This machine' })] } : { enabled: false, machines: [] };
    const get = async (url: string) => url === '/pool' ? ok(pool) : url === '/mobile/resources' ? ok(legacy) : { ok: false, reason: 'off' };
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get });
    const cards = [...doc.querySelectorAll<HTMLButtonElement>('.machine-card')];
    const self = cards.find((c) => c.querySelector('.mc-name')?.textContent === (pooled ? 'Mac Studio' : 'Your machine'))!;
    expect(self.textContent).toContain('Using 4% CPU');
    self.click();
    expect(doc.querySelector('.sheet-body')?.textContent).toContain('Agent server');
    expect(doc.querySelector('.sheet-body')?.textContent).toContain('Local task');
    if (pooled) {
      const peer = cards.find((c) => c !== self)!;
      expect(peer.textContent).not.toContain('4% CPU');
      peer.click();
      const detail = [...doc.querySelectorAll('.sheet-body')].pop()!;
      expect(detail.textContent).toContain('no resource reading here');
      expect(detail.textContent).not.toContain('Local task');
    }
  });
  it('a machine that answers without resource figures is not called silent, and "Using" stands before figures only', async () => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const { summarizeResourceMachines } = await import('../../src/server/mobileCapacityRoutes.js');
    const now = Date.now(), seen = new Date(now).toISOString();
    const total = { key: 'total', name: 'Total', cpuPercent: 30, memoryBytes: 2e9, newestAt: seen };
    const answers = [
      ['Machine A', { ok: false, reason: 'not-answering' }, 'Resource use: Figures unavailable'],
      ['Machine B', { ok: true, body: { enabled: false } }, 'Resource use: Not recorded there'],
      ['Machine C', { ok: true, body: { enabled: true, sessions: [] } }, 'Resource use: No reading yet'],
      ['Machine D', { ok: true, body: { enabled: true, total: { ...total, stale: true }, sessions: [] } }, 'Resource use: Last read 1 min ago: 30% CPU · 2.0 GB'],
      ['Machine E', { ok: true, body: { enabled: true, total, sessions: [] } }, 'Using 30% CPU · 2.0 GB'],
    ] as const;
    const info = (name: string) => ({ key: name, name, isSelf: false, leading: false, sessions: 0, maxSessions: 5, version: null });
    const resources = summarizeResourceMachines(answers.map(([name, answer]) => ({ info: info(name), answer })), now);
    const pool = { selfMachineId: 'm0', machines: answers.map(([nickname], i) => mach({ machineId: `m${i}`, nickname, routerReceivedAt: seen, liveness: { state: 'live', source: 'direct', evidenceAt: seen } })) };
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get: async (url: string) => url === '/pool' ? ok(pool) : url === '/mobile/resources' ? ok(resources) : { ok: false, reason: 'off' } });
    const cards = [...doc.querySelectorAll<HTMLButtonElement>('.machine-card')];
    expect(cards.map((c) => [c.querySelector('.mc-name')!.textContent, [...c.querySelectorAll('.mc-evidence')][1]!.textContent]).sort()).toEqual(answers.map(([name, , words]) => [name, words]));
    expect(doc.querySelector('main')!.textContent).not.toMatch(/not answering/i);
    cards.find((c) => c.querySelector('.mc-name')!.textContent === 'Machine A')!.click();
    expect(doc.querySelector('.sheet-body')!.textContent).toContain('Figures unavailable.');
    expect(doc.querySelector('.sheet-body')!.textContent).not.toMatch(/not answering/i);
  });
  it('says one absence one way on the card and in its sheet, and keeps the evidence line of a machine that answers', async () => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/machines' });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    const { renderMachines } = await import('../../dashboard/console/machines.js');
    const at = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
    const pool = { selfMachineId: 'm1', machines: [
      mach({ liveness: { state: 'live', source: 'self', evidenceAt: at(0) } }),
      mach({ machineId: 'm2', nickname: 'Laptop', liveness: { state: 'unreachable', shape: 'silent', source: 'direct', evidenceAt: at(185) }, reconnect: { state: 'retrying' } }),
    ] };
    const doc = dom.window.document;
    await renderMachines(doc.querySelector('main'), { get: async (url: string) => url === '/pool' ? ok(pool) : { ok: false, reason: 'off' } });
    const card = (name: string) => [...doc.querySelectorAll<HTMLButtonElement>('.machine-card')].find((c) => c.querySelector('.mc-name')?.textContent === name)!;
    expect(card('Laptop').textContent).toContain('not answering for 3 hours; reconnecting by itself');
    expect(card('Laptop').textContent).not.toContain('last evidence');
    expect(card('Mac Studio').textContent).toContain('last evidence');
    card('Laptop').click();
    const sheetText = doc.querySelector('.sheet-body')!.textContent!;
    expect(sheetText).toContain('not answering for 3 hours; reconnecting by itself');
    expect(sheetText).not.toContain('Last evidence');
  });
  it('renders cards without stray text and opens a machine sheet', async () => {
    dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/machines' });
    const g = globalThis as Record<string, unknown>;
    Object.assign(g, { window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    dom.window.localStorage.setItem('instar_token', 't');
    const table: Record<string, unknown> = {
      '/sessions': { sessions: [] },
      '/health': { project: { name: 'echo' } },
      '/pool': { selfMachineId: 'm1', machines: [mach({ routerReceivedAt: new Date().toISOString() }), mach({ machineId: 'm2', nickname: 'Mac Mini', routerReceivedAt: new Date().toISOString() })] },
      '/guards': { summary: { offDeviant: 0, loadBearingGapKeys: [] }, guards: [] },
      '/sessions?scope=pool': { sessions: [{ id: 's1', name: 'Fix it', status: 'running', machineId: 'm1' }], pool: { failed: [] } },
      '/systems/status': { activeCapabilities: [{ label: 'Session Recovery', status: 'active' }], issues: [] },
      '/mobile/resources': { machine: 'Mac Studio', enabled: true, headline: 'x', scope: 'pool', combined: { headline: 'All 2 machines · 3.0 GB of memory · 1 session', busiest: 'Busiest: Mac Mini, 30% CPU' }, machines: [
        { name: 'Mac Studio', state: 'answering', line: '12% CPU · 1.0 GB', sessions: [{ name: 'Fix it', cpuPercent: 8, memoryBytes: 5e8 }] },
        { name: 'Mac Mini', state: 'answering', line: '30% CPU · 2.0 GB', sessions: [] },
      ] },
    };
    g.fetch = async (url: string) => { const b = table[url]; return b === undefined ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(b)) }; };
    vi.resetModules();
    await import('../../dashboard/console/console.js');
    for (let i = 0; i < 15; i++) await new Promise((r) => setTimeout(r, 20));
    const doc = dom.window.document;
    expect(doc.querySelector('.page-title')!.textContent).toBe('Both machines are answering.');
    expect(doc.querySelector('#main')!.textContent).not.toContain('null');
    expect(doc.querySelectorAll('.machine-card')).toHaveLength(2);
    const main = doc.querySelector('#main')!.textContent!;
    expect(main).not.toMatch(/this one|this machine/i);
    expect(main).toContain('All 2 machines · 3.0 GB of memory · 1 session');
    const card = (name: string) => [...doc.querySelectorAll('.machine-card')].find((c) => c.querySelector('.mc-name')!.textContent === name) as HTMLButtonElement;
    expect(card('Mac Mini').textContent).toContain('Using 30% CPU · 2.0 GB');
    card('Mac Studio').click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 20));
    expect(doc.querySelector('.sheet-title')!.textContent).toBe('Mac Studio');
    expect(doc.querySelector('.sheet-body')!.textContent).toContain('All 1 parts working.');
    expect(doc.querySelector('.sheet-body')!.textContent).toContain('Fix it');
    // A machine other than the one serving the page shows its resources and a Remote desktop link too.
    card('Mac Mini').click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 20));
    const sheetBody = [...doc.querySelectorAll('.sheet-body')].pop()!;
    expect(sheetBody.textContent).toContain('30% CPU · 2.0 GB');
    expect(sheetBody.querySelector('a[href="/dashboard/desktop.html?machineId=m2"]')!.textContent).toBe('Open Mac Mini');
  });
});

describe('machineCarePool (CMT-1199)', () => {
  it('gives each machine its own line, names the ones it cannot read, and keeps the watch-only header', async () => {
    const { machineCarePool } = await import('../../dashboard/console/machines-model.js');
    expect(machineCarePool({ ok: false })).toBeNull();
    const v = machineCarePool({ ok: true, data: {
      scope: 'pool',
      machines: [
        { machineId: 'm_self', machineNickname: 'Studio', self: true, state: { uptimeDays: 2, safetyHolds: [], lastRehearsal: null } },
        { machineId: 'm_mini', machineNickname: 'Mac Mini', self: false, state: { uptimeDays: 9, safetyHolds: [{ active: true, label: 'A person using the machine now' }], lastRehearsal: { outcome: 'would-roll' } } },
      ],
      pool: { failed: [{ machineId: 'm_pc', machineNickname: 'Mama PC', reason: 'route-missing' }, { machineId: 'm_x', reason: 'peer-unreachable' }] },
    } });
    expect(v.header).toBe('Restart care is watching only, nothing restarts.');
    expect(v.byMachine.m_self).toBe('Up 2 days · no practice run yet');
    expect(v.byMachine.m_mini).toBe('Up 9 days · practice run: would have waited a night · holding: A person using the machine now');
    expect(v.selfLine).toBe('Up 2 days · no practice run yet');
    expect(v.missing).toEqual(['Mama PC: can’t tell, on an older version', 'a machine with no name yet: can’t tell, not answering (for how long is not known); not known whether anything is fixing it']);
  });

  it('treats an older server that ignores scope=pool as this machine only', async () => {
    const { machineCarePool } = await import('../../dashboard/console/machines-model.js');
    const v = machineCarePool({ ok: true, data: { uptimeDays: 3, safetyHolds: [], lastRehearsal: { outcome: 'would-restart' } } });
    expect(v).toEqual({ header: 'Restart care is watching only, nothing restarts.', byMachine: {}, selfLine: 'Up 3 days · practice run: would have restarted', missing: [] });
  });
});

describe('machineCareLine', () => {
  it('says plainly that nothing restarts, and reports the last practice run', async () => {
    const { machineCareLine } = await import('../../dashboard/console/machines-model.js');
    expect(machineCareLine({ ok: false })).toBeNull();
    expect(machineCareLine({ ok: true, data: { uptimeDays: 3.2, safetyHolds: [], lastRehearsal: null } })).toBe('Restart care is watching only, nothing restarts. · Up 3.2 days · No practice run yet');
    const line = machineCareLine({ ok: true, data: { uptimeDays: 9, safetyHolds: [{ active: true, label: 'A person using the machine now' }, { active: false, label: 'x' }], lastRehearsal: { outcome: 'would-roll' } } });
    expect(line).toContain('would have waited a night');
    expect(line).toContain('Holding now: A person using the machine now');
  });
});

describe('stopped test-line repair (breaker): Machines row and Needs-you item', () => {
  const H = 3600_000;
  const skewFile = (open: Record<string, unknown>, closed: Record<string, unknown[]> = {}, lead = 'm1') => ({ version: 1, open, closed, leadMachineId: lead, updatedAt: minsAgo(1) });
  const flapping = { episodeId: 'e1', machineId: 'm5', openedAt: minsAgo(180), breaker: 'flapping', failures: 0, attempts: [] };
  const closedFlap = (mins: number) => ({ episodeId: `c${mins}`, machineId: 'm5', openedAt: minsAgo(mins), closedAt: minsAgo(mins - 20), breaker: 'flapping', outcome: 'cleared-externally', failures: 0, attempts: [] });
  const read = (over: Record<string, unknown> = {}) => ok({ scope: 'pool', machineId: 'm1', leadMachineId: 'm1', holdsLease: true, leaseHolder: 'm1', flappingWindowMs: 24 * H, flappingEpisodes: 3, ackExpiryMs: 24 * H, acks: {}, skew: skewFile({ m5: flapping }), machines: [{ machineId: 'm5', ok: true, skew: skewFile({}, {}, 'm5'), acks: {} }], ...over });
  const pool = ok({ machines: [{ machineId: 'm1', nickname: 'Mac Studio' }, { machineId: 'm5', nickname: 'M5' }] });
  const three = () => [closedFlap(60 * 9), closedFlap(60 * 5), closedFlap(60 * 2)];
  const ackInForce = { m5: { by: 'person', expiresAt: new Date(NOW + 20 * H).toISOString() } };
  const source = NEED_SOURCES.find((s: { id: string }) => s.id === 'test-line')!;

  it('reads the pooled skew route', () => {
    expect(BREAKER_READ).toBe('/local-verify/skew?scope=pool');
    expect(source.reads).toEqual({ skew: BREAKER_READ, pool: '/pool' });
    expect(source.page).toBe('capacity/machines');
  });

  it('open breaker, no ack: a "stopped" card with display name, plain reason, how long, Acknowledge here', () => {
    const rows = openBreakers(read(), poolNames(pool), NOW)!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ machineId: 'm5', name: 'M5', state: 'stopped', title: 'Automatic repair is stopped on M5', since: 'Behind Mac Studio’s version for 3 h.', actionLine: 'Tap to let automatic repair start again on M5 for the next 24 hours.', ackHere: true, leadName: 'Mac Studio' });
    expect(rows[0].why).toMatch(/dropped out of the test line too many times/);
    expect(rows[0].why).not.toMatch(/flapping|breaker/);
  });

  it('no "about to stop" card: flapping and lead-unstable trips repair on and tell after, so only a stopped repair shows', () => {
    // Episodes that would have armed the old card (three flapping closures in the window, or many superseded ones): nothing.
    expect(openBreakers(read({ skew: skewFile({}, { m5: three() }) }), poolNames(pool), NOW)).toEqual([]);
    const sup = (m: number) => ({ ...closedFlap(m), outcome: 'superseded', breaker: undefined });
    expect(openBreakers(read({ skew: skewFile({}, { m5: [closedFlap(60 * 6), sup(300), sup(200), sup(100), sup(50)] }) }), {}, NOW)).toEqual([]);
    // No row ever says a repair "will stop".
    for (const r of openBreakers(read(), poolNames(pool), NOW)!) { expect(r.state).toBe('stopped'); expect(r.title).not.toMatch(/will stop/); }
    // An older server that does not say how long an ack lasts: the action line names no length.
    expect(openBreakers(read({ ackExpiryMs: undefined }), poolNames(pool), NOW)![0].actionLine).toBe('Tap to let automatic repair start again on M5.');
  });

  it('an open breaker with an ack in force (a person\'s, or the steward\'s own tell-after ack): nothing', () => {
    expect(openBreakers(read({ acks: ackInForce }), {}, NOW)).toEqual([]);
    expect(openBreakers(read({ acks: { m5: { by: 'line-steward-auto', expiresAt: new Date(NOW + 20 * H).toISOString() } } }), {}, NOW)).toEqual([]);
  });

  it('nothing in the window: nothing (old breakers, superseded-only rows without a breaker, closed open row, steward off)', () => {
    expect(openBreakers(read({ skew: skewFile({}, { m5: [closedFlap(60 * 30)] }) }), {}, NOW)).toEqual([]);
    expect(openBreakers(read({ skew: skewFile({}, { m5: [{ ...closedFlap(60), breaker: undefined }] }) }), {}, NOW)).toEqual([]);
    expect(openBreakers(read({ skew: skewFile({ m5: { ...flapping, closedAt: minsAgo(1), openedAt: minsAgo(60 * 30) } }) }), {}, NOW)).toEqual([]);
    expect(openBreakers({ ok: false, status: 503, reason: 'switched off on this agent' } as never, {}, NOW)).toEqual([]);
  });

  it('can\'t tell (null), never "nothing stopped": failed read, misshapen read, acks not sent', () => {
    expect(openBreakers({ ok: false, status: 500, reason: 'the server answered 500' } as never, {}, NOW)).toBeNull();
    expect(openBreakers(ok({ nope: 1 }), {}, NOW)).toBeNull();
    expect(openBreakers(read({ acks: undefined }), {}, NOW)).toBeNull();
    // The window length and episode limit are no longer needed: without them a read still tells.
    expect(openBreakers(read({ flappingWindowMs: undefined, flappingEpisodes: undefined, skew: skewFile({}) }), {}, NOW)).toEqual([]);
  });

  it('on a non-lead it uses the lease holder\'s file and acks, ignores a former lead\'s stale copy, and names where to acknowledge', () => {
    const r = ok({ scope: 'pool', machineId: 'm1', leadMachineId: 'm1', holdsLease: false, leaseHolder: 'm2', flappingWindowMs: 24 * H, flappingEpisodes: 3, acks: {}, skew: skewFile({ m5: flapping }), machines: [{ machineId: 'm2', ok: true, acks: {}, skew: skewFile({ m5: { ...flapping, breaker: 'permanent-failure' } }, {}, 'm2') }] });
    const rows = openBreakers(r, { m2: 'Mac Mini', m5: 'M5' }, NOW)!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'permanent-failure', ackHere: false, leadName: 'Mac Mini' });
    expect(openBreakers(ok({ ...r.data, machines: [{ machineId: 'm2', ok: true, acks: {}, skew: skewFile({}, {}, 'm2') }] }), {}, NOW)).toEqual([]);
    expect(openBreakers(ok({ ...r.data, machines: [{ machineId: 'm2', ok: true, acks: ackInForce, skew: skewFile({ m5: flapping }, {}, 'm2') }] }), {}, NOW)).toEqual([]);
    expect(openBreakers(ok({ ...r.data, machines: [{ machineId: 'm2', ok: false, skew: null }] }), {}, NOW)).toBeNull();
  });

  it('the Needs-you source: one item per machine that opens the Machines page at it; none when none', () => {
    const rows = source.rows({ skew: read(), pool }, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: 'need:test-line:m5', main: 'Automatic repair is stopped on M5', tone: 'attn', action: { kind: 'href', href: '#/capacity/machines?ack=m5' } });
    expect(rows[0].sub).toContain('Tap to let automatic repair start again on M5 for the next 24 hours.');
    expect(source.rows({ skew: read({ skew: skewFile({}, { m5: three() }) }), pool }, NOW)).toEqual([]);
    expect(source.rows({ skew: read({ skew: skewFile({}) }), pool }, NOW)).toEqual([]);
    expect(source.rows({ skew: read({ acks: ackInForce }), pool }, NOW)).toEqual([]);
    expect(source.rows({ skew: { ok: false, status: 500, reason: 'x' }, pool }, NOW)).toBeNull();
  });

  it('the Machines page shows one amber "can\'t tell" note when the breaker read cannot be told, and none when it can', async () => {
    const render = async (skew: unknown) => {
      const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/machines' });
      Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
      const { renderMachines } = await import('../../dashboard/console/machines.js');
      const get = async (url: string) => url === '/pool' ? pool : url === BREAKER_READ ? skew : { ok: false, reason: 'off' };
      await renderMachines(dom.window.document.querySelector('main'), { get });
      const out = { notes: [...dom.window.document.querySelectorAll('.breaker-unknown')].map((n) => n.textContent), cards: dom.window.document.querySelectorAll('[data-operator-need="test-line"]').length };
      dom.window.close();
      return out;
    };
    const cantTell = 'Can’t tell whether automatic repair is stopped on any machine right now.';
    expect(await render({ ok: false, status: 500, reason: 'the server answered 500' })).toEqual({ notes: [cantTell], cards: 0 });
    expect(await render(read({ acks: undefined }))).toEqual({ notes: [cantTell], cards: 0 });
    expect(await render(read())).toEqual({ notes: [], cards: 1 });
    expect(await render(read({ skew: skewFile({}) }))).toEqual({ notes: [], cards: 0 });
    expect(await render({ ok: false, status: 503, reason: 'switched off on this agent' })).toEqual({ notes: [], cards: 0 });
  });

  it('the page headline says a machine needs one tap, and its mark turns amber, whenever a card shows', () => {
    const p = ok({ selfMachineId: 'm1', machines: [mach({}), mach({ machineId: 'm5', nickname: 'M5' })] });
    const calm = buildMachinesPage(p, null, NOW);
    expect(calm).toMatchObject({ headline: 'Both machines are answering.', tone: 'ok' });
    const one = buildMachinesPage(p, null, NOW, { breakers: openBreakers(read(), poolNames(pool), NOW)! });
    expect(one).toMatchObject({ headline: 'Both machines are answering. M5 needs one tap.', tone: 'attn' });
    const two = buildMachinesPage(p, null, NOW, { breakers: [{ name: 'M5' }, { name: 'Laptop' }] as never });
    expect(two.headline).toBe('Both machines are answering. 2 machines need one tap each.');
  });

  it('the Acknowledge result is always plain words', () => {
    expect(ackResultWords(200, 'M5')).toBe('Done. Automatic repair on M5 can go ahead.');
    expect(ackResultWords(403, 'M5')).toMatch(/PIN unlock ended/);
    expect(ackResultWords(0, 'M5')).toMatch(/could not be reached/);
    expect(ackResultWords(500, 'M5')).toBe('That did not go through. Try again in a moment.');
  });
});

describe('a machine only known through a removed one: Machines card and Needs-you item', () => {
  const removed = { machineId: 'm_barn', name: 'Old Barn', revokedAt: '2026-12-30T00:00:00.000Z' };
  const answer = (held: boolean) => ok({ machines: [{ machineId: 'm_pond', signingKey: 'k1', held, name: 'Pond House', removed }] });

  it('says paused only for one that waits, and still active for an earlier removal', () => {
    expect(waitingMachines(answer(true))![0]).toMatchObject({ title: 'Keep Pond House?', why: expect.stringContaining('It is paused until you answer') });
    expect(waitingMachines(answer(false))![0].why).toContain('Pond House is still active');
  });

  it('is one row per removal, none on an older server, and never "nothing" when unread', () => {
    const source = NEED_SOURCES.find((s: { id: string }) => s.id === 'waiting-machines')!;
    expect(source.rows({ waiting: answer(true) }, NOW)).toMatchObject([{ main: 'Keep Pond House?', action: { href: '#/capacity/machines?waiting=m_pond' } }]);
    const two = ok({ machines: [...answer(true).data.machines, { machineId: 'm_mill', signingKey: 'k2', held: true, name: 'Mill', removed }] });
    expect(source.rows({ waiting: two }, NOW)).toMatchObject([{ main: 'Keep Pond House, Mill?', refs: ['m_pond', 'm_mill'] }]);
    expect(source.rows({ waiting: ok({ machines: [] }) }, NOW)).toEqual([]);
    expect(source.rows({ waiting: { ok: false, status: 404, reason: 'x' } }, NOW)).toEqual([]);
    expect(source.rows({ waiting: { ok: false, status: 500, reason: 'x' } }, NOW)).toBeNull();
  });

  it('stays on the page without a question while its key cannot be read', () => {
    const unread = ok({ machines: [{ ...answer(true).data.machines[0], signingKey: null }] });
    expect(waitingMachines(unread)![0]).toMatchObject({ canAnswer: false, title: 'Pond House can’t be checked', why: expect.stringContaining('Pairing it again') });
    expect(NEED_SOURCES.find((s: { id: string }) => s.id === 'waiting-machines')!.rows({ waiting: unread }, NOW)).toEqual([]);
    expect(waitingMachines(answer(true))![0].canAnswer).toBe(true);
  });

  it('says the result in plain words', () => {
    expect(waitingAnswerWords(200, 'keep', 'Pond House')).toBe('Done. Pond House stays.');
    expect(waitingAnswerWords(200, 'remove', 'Pond House')).toBe('Done. Pond House is removed.');
    expect(waitingAnswerWords(409, 'keep', 'Pond House')).toContain('nothing was done');
  });
});
