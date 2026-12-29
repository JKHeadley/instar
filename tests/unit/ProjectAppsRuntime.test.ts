import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProjectAppsRuntime, foldRowCounts, customAppRunState, ROW_COUNTS_SHOWN, type ProjectAppsRuntimeDeps, type PinPlatformOps, type CustomAppRunState } from '../../src/server/ProjectAppsRuntime.js';
import { projectAppRecordStoreSchema, type UnionEntry } from '../../src/core/ProjectAppStore.js';
import { maturationSummaryFrom, MaturationSummaryProvider } from '../../src/server/projectAppSummaries.js';

const CK = 'telegram:128732';
const REF = 'builtin:maturation-board';
const BASE = 'https://echo.example.dev';

/** A real-shaped journal: builders run, the store schema validates, the union is what readers fold. */
function harness(over: Partial<ProjectAppsRuntimeDeps> = {}) {
  const union: UnionEntry[] = [];
  let t = 1_700_000_000_000;
  const ops = { sent: [] as string[], pinned: [] as Array<[string, boolean]>, edited: [] as string[], nextId: 100, failSend: false, editResult: 'edited' as 'edited' | 'missing' | 'not-modified' };
  const platform: PinPlatformOps = {
    send: async (_ck, text) => { if (ops.failSend) throw new Error('telegram down'); ops.sent.push(text); return String(ops.nextId++); },
    pin: async (_ck, id, on) => { ops.pinned.push([id, on]); },
    edit: async (_ck, id) => { ops.edited.push(id); return ops.editResult; },
  };
  let holds = true; let acting = true;
  const deps: ProjectAppsRuntimeDeps = {
    emit: (_k, build) => {
      const data = build({ physical: t++, logical: 0, node: 'm_a' }, 'm_a');
      if (!data) return { outcome: 'skipped' };
      const v = projectAppRecordStoreSchema.validate(data, { countDroppedField() {}, countJailReject() {} });
      if (!v) return { outcome: 'dropped:invalid' };
      union.push({ data, origin: 'm_a' });
      return { outcome: 'emitted' };
    },
    loadUnion: () => union,
    now: () => t,
    machineId: 'm_a',
    isActingMachine: () => acting,
    holdsLease: () => holds,
    projectKeys: () => [CK],
    publicBase: () => BASE,
    platformFor: () => ({ platform: 'telegram', ops: platform }),
    builtinSummary: () => ({ state: 'ok', headline: '275 features: 89 live, 80 stalled, regressed or blind', counts: [], asOf: '2026-11-17T01:00:00.000Z' }),
    // The metrics page is on every project by default; cases about it switch it on (`WITH_METRICS`).
    builtinAvailable: (id) => id !== 'project-metrics',
    ...over,
  };
  const rt = new ProjectAppsRuntime(deps);
  const settle = async () => { for (let i = 0; i < 5; i++) { await rt.process(); await new Promise((r) => setTimeout(r, 5)); } };
  return { rt, union, ops, settle, setLease: (v: boolean) => { holds = v; }, setActing: (v: boolean) => { acting = v; } };
}

const OWNER = { by: 'owner' as const, via: 'console' as const, principal: 'owner' };
const AGENT = { by: 'agent' as const, via: 'bearer' as const };

describe('offers', () => {
  it('once per project and app; refused after a no; only on the lease holder', () => {
    const h = harness();
    expect(h.rt.offer(CK, REF, 'Same table four times.')).toEqual({ ok: true });
    expect(h.rt.offer(CK, REF, 'again')).toMatchObject({ ok: false, error: 'already-offered' });
    const h2 = harness();
    h2.rt.answer(CK, REF, 'attach', OWNER); h2.rt.answer(CK, REF, 'decline', OWNER);
    expect(h2.rt.offer(CK, REF, 'x')).toMatchObject({ ok: false, error: 'owner-declined' });
    const h3 = harness(); h3.setLease(false);
    expect(h3.rt.offer(CK, REF, 'x')).toMatchObject({ ok: false, status: 409, error: 'not-lease-holder' });
  });
  it('refuses unknown projects, unknown apps, custom apps and an app whose feature is off', () => {
    const h = harness({ builtinAvailable: () => false });
    expect(h.rt.offer('telegram:1', REF, 'x')).toMatchObject({ error: 'unknown-project' });
    expect(h.rt.offer(CK, 'builtin:nope', 'x')).toMatchObject({ error: 'unknown-app' });
    expect(h.rt.offer(CK, 'custom:pa_0123456789abcdef', 'x')).toMatchObject({ error: 'custom-apps-not-available' });
    expect(h.rt.offer(CK, REF, 'x')).toMatchObject({ error: 'app-unavailable' });
  });
});

describe('custom app offers (part 2, project-apps-sandbox)', () => {
  const C = 'custom:pa_0123456789abcdef';
  const app = (o: Partial<{ conversationKey: string; specOk: boolean }> = {}) => ({ appId: 'pa_0123456789abcdef', title: 'Sales pipeline', conversationKey: CK, specOk: true, summary: { state: 'ok' as const, headline: 'Ten deals', counts: [], asOf: '2026-11-17T01:00:00.000Z' }, ...o });
  it('offers, attaches and shows a custom app on its own project when custom apps are on', () => {
    const h = harness({ customApp: (ref) => (ref === C ? app() : null) });
    expect(h.rt.offer(CK, C, 'The pipeline is easier to follow as a board.')).toEqual({ ok: true });
    expect(h.rt.view(CK).offers).toEqual([expect.objectContaining({ appRef: C, title: 'Sales pipeline' })]);
    expect(h.rt.answer(CK, C, 'attach', OWNER)).toMatchObject({ ok: true, changed: true });
    const row = h.rt.view(CK).apps.find((a) => a.appRef === C)!;
    expect(row).toMatchObject({ title: 'Sales pipeline', openHref: '/dashboard/project-app/?app=pa_0123456789abcdef', summaryState: 'ok' });
  });
  it('refuses another project\'s app, an unconverged spec, and hides the rows when custom apps are off', () => {
    expect(harness({ customApp: () => app({ conversationKey: 'telegram:1' }) }).rt.offer(CK, C, 'x')).toMatchObject({ error: 'unknown-app' });
    expect(harness({ customApp: () => app({ specOk: false }) }).rt.offer(CK, C, 'x')).toMatchObject({ status: 409, error: 'app-spec-not-converged' });
    let on = true;
    const h = harness({ customApp: () => (on ? app() : null) });
    h.rt.offer(CK, C, 'x'); h.rt.answer(CK, C, 'attach', OWNER);
    expect(h.rt.view(CK).apps.some((a) => a.appRef === C)).toBe(true);
    on = false;
    h.rt.onCommitted();
    expect(h.rt.view(CK).apps.some((a) => a.appRef === C)).toBe(false);
  });
});

describe('custom app rows: whether the app runs, and its counts folded (part 2)', () => {
  const C = 'custom:pa_0123456789abcdef';
  const app = (runState?: CustomAppRunState, summary: Record<string, unknown> = { state: 'ok', headline: '3 open deals worth $34,500', counts: [], asOf: '2026-11-17T01:00:00.000Z' }) =>
    ({ appId: 'pa_0123456789abcdef', title: 'Sales pipeline', conversationKey: CK, specOk: true, summary: summary as never, ...(runState ? { runState } : {}) });
  const rowOf = (runState?: CustomAppRunState, summary?: Record<string, unknown>) => {
    const h = harness({ customApp: (ref) => (ref === C ? app(runState, summary) : null) });
    h.rt.offer(CK, C, 'why'); h.rt.answer(CK, C, 'attach', OWNER);
    return h.rt.view(CK).apps.find((a) => a.appRef === C)!;
  };
  it('the row carries the run state: served, copying, off, not-approved; a builtin carries none', () => {
    for (const st of ['served', 'copying', 'off', 'not-approved'] as const) expect(rowOf(st).state).toBe(st);
    expect(rowOf().state).toBeUndefined();
    const h = harness(); h.rt.answer(CK, REF, 'attach', OWNER);
    expect(h.rt.view(CK).apps[0]).not.toHaveProperty('state');
  });
  it('the served-version state maps to the row state', () => {
    expect(customAppRunState('served')).toBe('served');
    expect(customAppRunState('copying')).toBe('copying');
    expect(customAppRunState('disabled')).toBe('off');
    expect(customAppRunState('none')).toBe('not-approved');
  });
  it('counts past three are folded into moreCounts, never cut (§3.3)', () => {
    const counts = ['Lead', 'Qualified', 'Proposal', 'Won', 'Lost'].map((label, i) => ({ label, value: i + 1 }));
    expect(foldRowCounts(counts)).toEqual({ counts: counts.slice(0, 3), moreCounts: counts.slice(3) });
    expect(ROW_COUNTS_SHOWN).toBe(3);
    expect(foldRowCounts(counts.slice(0, 2))).toEqual({ counts: counts.slice(0, 2), moreCounts: [] });
    expect(foldRowCounts(undefined)).toEqual({ counts: [], moreCounts: [] });
    // Malformed entries are left out, not counted; a list is bounded at the write limit (12).
    expect(foldRowCounts([{ label: 'A', value: 1 }, null, { label: '', value: 2 }, { label: 'B', value: Number.NaN }, { label: 'C', value: '3' }])).toEqual({ counts: [{ label: 'A', value: 1 }], moreCounts: [] });
    const many = Array.from({ length: 20 }, (_, i) => ({ label: `L${i}`, value: i }));
    const f = foldRowCounts(many);
    expect(f.counts.length + f.moreCounts.length).toBe(12);
    // The row keeps the folded counts beside the three it shows.
    const row = rowOf('served', { state: 'ok', headline: 'x', ...foldRowCounts(counts), asOf: '2026-11-17T01:00:00.000Z' });
    expect(row.summary).toMatchObject({ counts: counts.slice(0, 3), moreCounts: counts.slice(3) });
    expect(rowOf('served', { state: 'ok', headline: 'x', counts: counts.slice(0, 2), moreCounts: [], asOf: '2026-11-17T01:00:00.000Z' }).summary).not.toHaveProperty('moreCounts');
  });
});

describe('answers', () => {
  it('the agent can only withdraw its own open offer, never attach or undo an owner answer', () => {
    const h = harness();
    expect(h.rt.answer(CK, REF, 'attach', AGENT)).toMatchObject({ ok: false, status: 403, error: 'owner-proof-required' });
    expect(h.rt.answer(CK, REF, 'withdraw', AGENT)).toMatchObject({ ok: false, error: 'not-an-open-offer' });
    h.rt.offer(CK, REF, 'why');
    h.rt.answer(CK, REF, 'attach', OWNER);
    expect(h.rt.answer(CK, REF, 'withdraw', AGENT)).toMatchObject({ ok: false, error: 'not-an-open-offer' });
    expect(h.rt.view(CK).apps.map((a) => a.appRef)).toEqual([REF]);
  });
  it('the same requestId is one answer; attaching an attached app writes no act', () => {
    const h = harness();
    h.rt.answer(CK, REF, 'attach', OWNER, 'req-12345678');
    const n = h.union.length;
    expect(h.rt.answer(CK, REF, 'attach', OWNER, 'req-12345678')).toEqual({ ok: true, changed: false });
    expect(h.union.length).toBe(n);
    expect(h.rt.answer(CK, REF, 'attach', OWNER)).toEqual({ ok: true, changed: false });
    expect(h.union.filter((e) => e.data.state === 'act').length).toBe(1);
  });
  it('the view lists offers, attached apps with their summary, recent answers and Add app notes', () => {
    const h = harness();
    h.rt.offer(CK, REF, 'Same table.');
    expect(h.rt.view(CK).offers).toEqual([expect.objectContaining({ appRef: REF, title: 'Feature maturation board', why: 'Same table.' })]);
    h.rt.answer(CK, REF, 'decline', OWNER);
    expect(h.rt.view(CK).addable[0]).toMatchObject({ appRef: REF, note: expect.stringContaining('you said no') });
    h.rt.answer(CK, REF, 'attach', OWNER);
    const v = h.rt.view(CK);
    expect(v.apps[0]).toMatchObject({ title: 'Feature maturation board', openHref: '#/work/maturation', summaryState: 'ok' });
    expect(v.answers.length).toBe(2);
  });
});

describe('pin steps on the acting machine', () => {
  let h: ReturnType<typeof harness>;
  beforeEach(() => { h = harness(); });
  it('changes the address by editing the same pinned message', async () => {
    let base = BASE;
    h = harness({ publicBase: () => base });
    h.rt.answer(CK, REF, 'attach', OWNER);
    await h.settle();
    base = 'https://new.example.invalid';
    await h.settle();
    expect(h.ops.sent).toHaveLength(1);
    expect(h.ops.edited).toEqual(['100']);
    expect(h.ops.pinned).toEqual([['100', true]]);
  });
  it('records the first measured dashboard only once on the lease holder', () => {
    // Supply the default pair and summary from the metrics producer, keeping the journal real.
    const ref = 'builtin:project-metrics';
    const pair = vi.spyOn(h.rt as any, 'pair').mockReturnValue({ state: 'attached' });
    const row = { appRef: ref, summaryState: 'pending', summary: null } as any;
    vi.spyOn(h.rt, 'view').mockReturnValue({ apps: [row], answers: [], addable: [], offers: [] });
    h.setActing(false);
    expect(h.rt.ensureMetricsPin(CK)).toBe(false);
    row.summaryState = 'ok';
    row.summary = { headline: 'One minute', asOf: new Date().toISOString(), counts: [] };
    h.setLease(false);
    expect(h.rt.ensureMetricsPin(CK)).toBe(false);
    h.setLease(true);
    expect(h.rt.ensureMetricsPin('telegram:55')).toBe(false);
    pair.mockReturnValueOnce({ state: 'detached' });
    expect(h.rt.ensureMetricsPin(CK)).toBe(false);
    expect(h.rt.ensureMetricsPin(CK)).toBe(true);
    expect(h.rt.ensureMetricsPin(CK)).toBe(false);
    expect(h.union.filter(e => e.data.state === 'act')).toHaveLength(1);
  });
  it('a link that was held and delivered later is found and pinned, without a second message', async () => {
    const M = 'builtin:project-metrics'; const held = 'Telegram message held: credential-capacity-unavailable';
    const link = `📌 Metrics: ${BASE}/dashboard/console/#/work/metrics?project=${encodeURIComponent(CK)}`;
    const start = (reason: string, delivered: string | null) => {
      const x = harness({ builtinAvailable: () => true }); const asked: string[] = []; let tries = 0;
      const ops: PinPlatformOps = { send: async () => { tries++; throw new Error(reason); }, pin: async (_ck, id, on) => { x.ops.pinned.push([id, on]); }, edit: async () => 'edited', findSent: (_ck, text) => { asked.push(text); return delivered; } };
      (x.rt as any).d.platformFor = () => ({ platform: 'telegram', ops });
      return { ...x, asked, tries: () => tries };
    };
    const x = start(held, '160'); expect(x.rt.ensureMetricsPin(CK)).toBe(true); await x.settle();
    expect(x.rt.view(CK).apps.find((a) => a.appRef === M)!.pin).toMatchObject({ state: 'failed', reason: held });
    x.setActing(false); expect(x.rt.ensureMetricsPin(CK)).toBe(false); x.setActing(true);
    expect(x.rt.ensureMetricsPin(CK)).toBe(true); await x.settle();
    expect([x.asked[0], x.ops.pinned, x.tries()]).toEqual([link, [['160', true]], 1]);
    expect(x.rt.view(CK).apps.find((a) => a.appRef === M)!.pin).toMatchObject({ state: 'pinned' });
    expect(x.rt.ensureMetricsPin(CK)).toBe(false);
    // Not delivered yet, or refused for another reason: nothing is recorded and nothing is sent.
    for (const [reason, id] of [[held, null], ['telegram down', '160']] as const) {
      const y = start(reason, id); y.rt.ensureMetricsPin(CK); await y.settle();
      expect(y.rt.ensureMetricsPin(CK)).toBe(false); await y.settle(); expect([y.ops.pinned, y.tries()]).toEqual([[], 1]);
    }
    // A pinned link whose later step was held only gets its record put right: no pin call, no message.
    const z = harness({ builtinAvailable: () => true }); z.rt.ensureMetricsPin(CK); await z.settle();
    const last = z.union[z.union.length - 1].data; z.union.push({ origin: 'm_b', data: { ...last, state: 'failed', reason: held, recordKey: 'apppin-step:held', hlc: { ...(last.hlc as object), logical: 5 } } }); z.rt.onCommitted();
    expect(z.rt.view(CK).apps.find((a) => a.appRef === M)!.pin).toMatchObject({ state: 'failed' });
    expect(z.rt.ensureMetricsPin(CK)).toBe(true); await z.settle();
    expect(z.rt.view(CK).apps.find((a) => a.appRef === M)!.pin).toMatchObject({ state: 'pinned' });
    expect([z.ops.sent.length, z.ops.pinned]).toEqual([1, [['100', true]]]);
  });
  it('retries an expired act or held send after a day but never an uncertain one', () => {
    const ref = 'builtin:project-metrics';
    for (const state of ['act', 'failed', 'pending'] as const) {
      let clock = 1_700_000_000_000;
      const trial = harness({ now: () => clock });
      trial.setActing(false);
      vi.spyOn(trial.rt as any, 'pair').mockReturnValue({ state: 'attached' });
      vi.spyOn(trial.rt, 'view').mockReturnValue({ apps: [{ appRef: ref, summaryState: 'ok', summary: { headline: 'Five', asOf: new Date(clock).toISOString(), counts: [] } } as any], answers: [], addable: [], offers: [] });
      expect(trial.rt.ensureMetricsPin(CK)).toBe(true);
      const act = trial.union[0].data;
      if (state !== 'act') {
        trial.union.push({ origin: 'm_a', data: { ...act, state, act: undefined, reason: 'The link message was held instead of sent.', recordKey: 'apppin-step:test', hlc: { physical: clock, logical: 1, node: 'm_a' } } });
        trial.rt.onCommitted();
      }
      clock += 86_399_999;
      expect(trial.rt.ensureMetricsPin(CK)).toBe(false);
      clock++;
      expect(trial.rt.ensureMetricsPin(CK)).toBe(state !== 'pending');
      expect(trial.rt.ensureMetricsPin(CK)).toBe(false);
      clock += 11 * 60_000;
      expect(trial.rt.ensureMetricsPin(CK)).toBe(false);
      clock += 86_400_000 - 11 * 60_000;
      expect(trial.rt.ensureMetricsPin(CK)).toBe(state !== 'pending');
      expect(trial.union.filter(e => e.data.state === 'act')).toHaveLength(state === 'pending' ? 1 : 3);
    }
  });
  it('attach posts once and pins it; detach unpins', async () => {
    h.rt.answer(CK, REF, 'attach', OWNER);
    await h.settle();
    expect(h.ops.sent.length).toBe(1);
    expect(h.ops.sent[0]).toContain(`${BASE}/dashboard/console/#/work/maturation`);
    expect(h.ops.pinned).toEqual([['100', true]]);
    expect(h.rt.view(CK).apps[0].pin).toMatchObject({ state: 'pinned' });
    h.rt.answer(CK, REF, 'detach', OWNER);
    await h.settle();
    expect(h.ops.pinned).toEqual([['100', true], ['100', false]]);
    expect(h.ops.sent.length).toBe(1);
  });
  it('nothing happens on a machine that is not the acting machine', async () => {
    h.setActing(false);
    h.rt.answer(CK, REF, 'attach', OWNER);
    await h.settle();
    expect(h.ops.sent.length).toBe(0);
  });
  it('a failed send is recorded with its reason and never retried on its own; Try again sends once', async () => {
    h.ops.failSend = true;
    h.rt.answer(CK, REF, 'attach', OWNER);
    await h.settle(); await h.settle();
    expect(h.ops.sent.length).toBe(0);
    expect(h.rt.view(CK).apps[0].pin).toMatchObject({ state: 'failed', reason: 'telegram down' });
    h.ops.failSend = false;
    h.rt.requestPinAct(CK, REF, 'retry'); await h.settle();
    expect(h.ops.sent.length).toBe(1);
    expect(h.rt.view(CK).apps[0].pin).toMatchObject({ state: 'pinned' });
  });
  it('a send that may or may not have happened (pending, no outcome) is uncertain: only Post the link again sends', async () => {
    h.rt.answer(CK, REF, 'attach', OWNER);
    // Simulate a crash mid-send: consume the act with a bare pending step written by a lost process.
    const act = h.union.find((e) => e.data.state === 'act')!;
    h.union.push({ origin: 'm_a', data: { ...act.data, state: 'pending', act: undefined, recordKey: 'apppin-x', hlc: { physical: 1, logical: 9, node: 'm_a' } } });
    await h.settle();
    expect(h.ops.sent.length).toBe(0);
    expect(h.rt.view(CK).apps[0].pin).toMatchObject({ state: 'uncertain' });
    h.rt.requestPinAct(CK, REF, 'retry'); await h.settle();
    expect(h.ops.sent.length).toBe(0);
    h.rt.requestPinAct(CK, REF, 'post-again'); await h.settle();
    expect(h.ops.sent.length).toBe(1);
  });
  it('a detach that lands while the attach is being processed leaves nothing pinned', async () => {
    h.rt.answer(CK, REF, 'attach', OWNER);
    h.rt.answer(CK, REF, 'detach', OWNER);
    await h.settle();
    const pinnedNow = new Map<string, boolean>(); for (const [id, on] of h.ops.pinned) pinnedNow.set(id, on);
    expect([...pinnedNow.values()].every((on) => !on)).toBe(true);
  });
});

describe('the maturation summary', () => {
  it('reads the board counts and its as-of time; never zeros for a board without reviews', () => {
    const ok = maturationSummaryFrom({ generatedAt: '2026-11-17T01:00:00.000Z', reviewMachine: 'Mac Studio', counts: { features: 275, live: 89, stalledRegressedBlind: 80, pastDate: 43 } });
    expect(ok).toMatchObject({ state: 'ok', headline: '275 features: 89 live, 80 stalled, regressed or blind', asOf: '2026-11-17T01:00:00.000Z' });
    expect(maturationSummaryFrom({ generatedAt: 'x', reviewMachine: null, counts: { features: 0 } }).state).toBe('unreadable');
    expect(maturationSummaryFrom(null).state).toBe('unreadable');
  });
  it('pending first, then the value; a 429 keeps the last value; off says so with an action', async () => {
    let status = 200;
    const p = new MaturationSummaryProvider({ enabled: () => true, fetch: async () => ({ status, body: { generatedAt: '2026-11-17T01:00:00.000Z', reviewMachine: 'M', counts: { features: 3, live: 1, stalledRegressedBlind: 1, pastDate: 0 } } }) });
    expect(p.get().state).toBe('pending');
    await p.refresh();
    expect(p.get().state).toBe('ok');
    status = 429; await p.refresh();
    expect(p.get().state).toBe('ok');
    const off = new MaturationSummaryProvider({ enabled: () => false, fetch: async () => ({ status: 200, body: null }) });
    expect(off.get()).toMatchObject({ state: 'unreadable', action: expect.objectContaining({ label: 'Turn it on' }) });
  });
});

describe('apps a project has without an owner tap', () => {
  const METRICS = 'builtin:project-metrics';
  const C = 'custom:pa_0123456789abcdef';
  const custom = (runState: CustomAppRunState, conversationKey = CK) => ({ appId: 'pa_0123456789abcdef', title: 'Pull requests', conversationKey, specOk: true, runState });
  const WITH_METRICS = { builtinAvailable: () => true };
  const refs = (h: ReturnType<typeof harness>, ck = CK) => h.rt.view(ck).apps.map((a) => a.appRef);

  it('every project has its metrics page, with its own address and its own summary', () => {
    const asked: string[] = [];
    const h = harness({ ...WITH_METRICS, builtinSummary: (id, ck) => { asked.push(`${id} ${ck}`); return { state: 'pending' }; } });
    expect(h.rt.view(CK).apps).toEqual([expect.objectContaining({ appRef: METRICS, title: 'Metrics', openHref: '#/work/metrics?project=telegram%3A128732', summaryState: 'pending' })]);
    expect(h.rt.view('telegram:130715').apps[0].openHref).toBe('#/work/metrics?project=telegram%3A130715');
    expect(asked).toEqual([`project-metrics ${CK}`, 'project-metrics telegram:130715']);
    expect(h.rt.offer(CK, METRICS, 'x')).toMatchObject({ error: 'already-attached' });
  });
  it('is neither shown nor addable while the page is not available', () => {
    const h = harness();
    expect(refs(h)).toEqual([]);
    expect(h.rt.view(CK).addable.map((a) => a.appRef)).toEqual([REF]);
  });
  it('the owner removes it and it stays away, on that project only; a tap brings it back', () => {
    const h = harness(WITH_METRICS);
    expect(h.rt.answer(CK, METRICS, 'detach', OWNER)).toMatchObject({ ok: true, changed: true });
    expect(refs(h)).toEqual([]);
    expect(refs(h, 'telegram:130715')).toEqual([METRICS]);
    h.rt.answer(CK, METRICS, 'attach', OWNER);
    expect(refs(h)).toEqual([METRICS]);
  });
  it('a project without tracking gets the pinned page and the owner can remove it; other apps still need tracking', async () => {
    const OPEN = 'telegram:101';
    const h = harness({ ...WITH_METRICS, metricsKeys: () => [CK, OPEN] });
    expect(h.rt.ensureMetricsPin('telegram:999')).toBe(false);
    expect(h.rt.ensureMetricsPin(OPEN)).toBe(true);
    await h.settle();
    expect(h.ops.sent).toEqual([`📌 Metrics: ${BASE}/dashboard/console/#/work/metrics?project=telegram%3A101`]);
    expect(h.rt.answer(OPEN, METRICS, 'detach', OWNER)).toMatchObject({ ok: true, changed: true });
    expect(refs(h, OPEN)).toEqual([]);
    expect(h.rt.answer(OPEN, REF, 'attach', OWNER)).toMatchObject({ error: 'unknown-project' });
    expect(h.rt.answer('telegram:999', METRICS, 'detach', OWNER)).toMatchObject({ error: 'unknown-project' });
  });
  it('a custom app approved on the phone shows on its own project; any other state does not', () => {
    let app = custom('not-approved');
    const h = harness({ builtinAvailable: () => false, customApp: () => app, customAppsOf: (ck) => (ck === app.conversationKey ? [C] : []) });
    for (const st of ['not-approved', 'copying', 'off'] as const) { app = custom(st); expect(refs(h)).toEqual([]); }
    // The approval arrives in another record kind: seen without a commit of this one.
    app = custom('served');
    expect(refs(h)).toEqual([C]);
    expect(refs(h, 'telegram:1')).toEqual([]);
    h.rt.answer(CK, C, 'detach', OWNER);
    expect(refs(h)).toEqual([]);
  });
  it('a wanted pin stays while this machine cannot tell whether the app is there; a stop or a removal takes it off', async () => {
    let app = custom('served'); let metrics = true;
    const h = harness({ builtinAvailable: () => metrics, customApp: () => app, customAppsOf: () => [C] });
    for (const ref of [C, METRICS]) { expect(h.rt.requestPinAct(CK, ref, 'retry')).toEqual({ ok: true }); await h.settle(); }
    const pinned = [['100', true], ['101', true]];
    expect(h.ops.pinned).toEqual(pinned);
    app = custom('copying'); metrics = false;
    await h.settle();
    expect(h.ops.pinned).toEqual(pinned);
    app = custom('off'); metrics = true;
    await h.settle();
    expect(h.ops.pinned).toEqual([...pinned, ['100', false]]);
    h.rt.answer(CK, METRICS, 'detach', OWNER);
    await h.settle();
    expect(h.ops.pinned).toEqual([...pinned, ['100', false], ['101', false]]);
  });
  it('sends nothing by itself; a requested pin posts this project\'s own address', async () => {
    const h = harness(WITH_METRICS);
    await h.settle();
    expect(h.ops.sent).toEqual([]);
    expect(h.rt.requestPinAct(CK, METRICS, 'retry')).toEqual({ ok: true });
    await h.settle();
    expect(h.ops.sent).toEqual([`📌 Metrics: ${BASE}/dashboard/console/#/work/metrics?project=telegram%3A128732`]);
    expect(h.ops.pinned).toEqual([['100', true]]);
  });
});
