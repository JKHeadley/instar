/**
 * Needs-you schema 2 grace (docs/specs/needs-you-owner-source-adapters.md §1, §4): a source whose read fails after a
 * good read keeps its last good rows on in-place-v2 for the same grace period schema 1 uses, served as legacy rows
 * with their existing links, never admitted in place and never a basis for hiding, with the source still named in
 * couldNotCheck. Past the grace period the rows drop and the source stays named. Schema 1 is unchanged.
 */
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createNeedsComposer, NEEDS_GRACE_MS, NEEDS_GRACE_PRINCIPALS, NEEDS_LEGACY_PARSER, type NeedsSelfRead, type NeedItem, type NeedsDeps, type OwnerNeedsSourceContext } from '../../src/server/needsRoutes.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const NOW = Date.parse('2026-11-30T15:00:00Z');
const iso = (mins: number) => new Date(NOW + mins * 60000).toISOString();

const lanes = (waiting: unknown[]) => ({
  lanes: [
    { lane: 'waiting-on-you', cards: waiting },
    { lane: 'with-agent', cards: [] }, { lane: 'waiting-on-others', cards: [] }, { lane: 'done', cards: [], total: 0 }, { lane: 'archived', cards: [] },
  ],
  waitingOnYou: waiting.length, policy: 'every-agent-card', behind: null, settings: { softOpenCards: 30 },
});
const card = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, title, needLine: 'Needs your approval before the agent starts', lane: 'waiting-on-you', status: 'needs-approval', createdAt: iso(-60), ...extra });

const CARD = 'wc_b473f0d3db7fa5ab';
const ROW = `need:work:${CARD}`;
const HREF = `#/work/board?card=${CARD}`;

const good = (): Record<string, NeedsSelfRead> => ({
  '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [] } },
  '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
  '/pool': { status: 200, body: { machines: [], selfMachineId: 'm_self' } },
  '/work-board': { status: 200, body: lanes([card(CARD, 'Stop duplicate facts (EVO-001)')]) },
});

/** A provider that admits every work board row in place, and records what it was asked and with which context. */
function admitting() {
  const calls: Array<{ id: string; source: string; contextSources: string[] }> = [];
  const provider: NonNullable<NeedsDeps['ownerCardCandidate']> = (item: NeedItem, _req, ctx?: OwnerNeedsSourceContext) => {
    calls.push({ id: item.id, source: item.source, contextSources: (ctx?.rows ?? []).map((r) => r.source) });
    if (item.source !== 'workBoard') return { legacy: true };
    return {
      responsibility: 'owner-required', ownerAction: 'physical', handoffs: [], presentation: 'update-instar-phone',
      actions: [{ kind: 'instructions', template: 'update-instar-phone' }], verifiesCurrentOwnerRequest: () => true,
    };
  };
  return { calls, provider };
}

function setup(provider?: NeedsDeps['ownerCardCandidate']) {
  const over = good();
  let now = NOW;
  const c = createNeedsComposer({ read: async (p) => over[p] ?? { status: 503, body: { error: 'off' } }, consoleDir: CONSOLE,
    agentName: () => 'Echo', machineId: () => 'm_self', now: () => now, ...(provider ? { ownerCardCandidate: provider } : {}) });
  return { over, c, advance: (ms: number) => { now += ms; } };
}

describe('schema 2 grace for a failed source', () => {
  it('a source that fails after a good read keeps its rows as legacy rows with their link, and is named', async () => {
    const { calls, provider } = admitting();
    const { over, c, advance } = setup(provider);
    const first = await c.owner(undefined, 'v2');
    expect(first.items.find((i) => i.id === ROW)).toMatchObject({ presentation: 'update-instar-phone' }); // admitted on a good read
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    calls.length = 0;
    const second = await c.owner(undefined, 'v2');
    const row = second.items.find((i) => i.id === ROW);
    expect(row).toMatchObject({ legacy: true, parser: NEEDS_LEGACY_PARSER, action: { kind: 'href', href: HREF } });
    expect(row).not.toHaveProperty('presentation');
    expect(row).not.toHaveProperty('ownerAction');
    expect(second.couldNotCheck).toContain('the work board');
    expect(second.complete).toBe(false);
    // A grace row is never sent through admission.
    expect(calls.filter((k) => k.source === 'workBoard')).toEqual([]);
  });

  it('a grace row is never admitted, even when the provider would admit it, and never appears as another row\'s context', async () => {
    const { calls, provider } = admitting();
    const { over, c, advance } = setup(provider);
    over['/attention?scope=pool&status=OPEN'] = { status: 200, body: { items: [
      { id: 'att-1', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Pick a logo', updatedAt: iso(-5) },
    ] } };
    await c.owner(undefined, 'v2');
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    calls.length = 0;
    const b = await c.owner(undefined, 'v2');
    expect(b.items.filter((i) => i.source === 'workBoard').every((i) => i.legacy === true && !i.presentation)).toBe(true);
    const attentionCall = calls.find((k) => k.source === 'attention');
    expect(attentionCall).toBeDefined();
    expect(attentionCall!.contextSources).not.toContain('workBoard');
  });

  it('a row the provider would hide is still kept from the grace copy (a failed read is never a basis for hiding)', async () => {
    const { over, c, advance } = setup((item) => (item.source === 'workBoard' ? undefined : { legacy: true }));
    expect((await c.owner(undefined, 'v2')).items.map((i) => i.id)).not.toContain(ROW);
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    const b = await c.owner(undefined, 'v2');
    expect(b.items.find((i) => i.id === ROW)).toMatchObject({ legacy: true, action: { kind: 'href', href: HREF } });
    expect(b.couldNotCheck).toContain('the work board');
  });

  it('a grace card never stands in for a current Chief of Staff wait row (one-row-per-card evidence is fresh only)', async () => {
    const EP = 'a1b2c3d4e5f60718';
    const CK = 'telegram:142440';
    const waitCard = card('wc_ddb230fb7f79c504', 'Real question project is waiting on you', { status: 'with-person', needLine: 'Yours to do', covers: [`cos:waiting:${CK}`], serverOwned: true, waitKind: 'answer', waitEpisode: EP });
    const { over, c, advance } = setup(() => ({ legacy: true }));
    over['/work-board'] = { status: 200, body: lanes([waitCard]) };
    over['/chief-of-staff'] = { status: 200, body: { lease: { live: true, expiresAt: iso(60 * 24 * 5) }, projects: [
      { conversationKey: CK, title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'answer', waitEpisode: EP },
    ] } };
    const fresh = await c.owner(undefined, 'v2');
    // On a good read the card carries the ask and the Chief of Staff row is suppressed behind it.
    expect(fresh.items.map((i) => i.id)).toContain('need:work:wc_ddb230fb7f79c504');
    expect(fresh.items.map((i) => i.id)).not.toContain(`need:cos:waiting:${CK}`);
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    const b = await c.owner(undefined, 'v2');
    expect(b.items.find((i) => i.id === 'need:work:wc_ddb230fb7f79c504')).toMatchObject({ legacy: true });
    expect(b.items.find((i) => i.id === `need:cos:waiting:${CK}`)).toMatchObject({ legacy: true });
  });

  it('a grace Chief of Staff row is never removed behind a fresh card that covers the same wait', async () => {
    const EP = 'a1b2c3d4e5f60718';
    const CK = 'telegram:142440';
    const { over, c, advance } = setup(() => ({ legacy: true }));
    over['/work-board'] = { status: 200, body: lanes([card('wc_ddb230fb7f79c504', 'Real question project is waiting on you', { status: 'with-person', needLine: 'Yours to do', covers: [`cos:waiting:${CK}`], serverOwned: true, waitKind: 'answer', waitEpisode: EP })]) };
    over['/chief-of-staff'] = { status: 200, body: { lease: { live: true, expiresAt: iso(60 * 24 * 5) }, projects: [
      { conversationKey: CK, title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'answer', waitEpisode: EP },
    ] } };
    expect((await c.owner(undefined, 'v2')).items.map((i) => i.id)).not.toContain(`need:cos:waiting:${CK}`);
    over['/chief-of-staff'] = { status: 500, body: {} };
    advance(30_000);
    const b = await c.owner(undefined, 'v2');
    expect(b.items.find((i) => i.id === `need:cos:waiting:${CK}`)).toMatchObject({ legacy: true });
    expect(b.couldNotCheck).toContain('the Chief of Staff');
  });

  it('an unreadable answer (200 with a body the builder cannot read) uses the grace copy too', async () => {
    const { provider } = admitting();
    const { over, c, advance } = setup(provider);
    await c.owner(undefined, 'v2');
    over['/work-board'] = { status: 200, body: { nonsense: true } };
    advance(30_000);
    const b = await c.owner(undefined, 'v2');
    expect(b.items.find((i) => i.id === ROW)).toMatchObject({ legacy: true, action: { kind: 'href', href: HREF } });
    expect(b.couldNotCheck).toContain('the work board');
  });

  it('overlapping reads never use each other\'s results: a good read stays fresh while another read fails', async () => {
    const { provider } = admitting();
    const over = good();
    const queue: Array<() => Promise<NeedsSelfRead>> = [];
    let now = NOW;
    const c = createNeedsComposer({ consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => now, ownerCardCandidate: provider,
      read: async (p) => (p === '/work-board' && queue.length ? queue.shift()!() : over[p] ?? { status: 503, body: { error: 'off' } }) });
    await c.owner(undefined, 'v2'); // the good read the grace copy comes from
    now += 30_000;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    queue.push(async () => { await gate; return good()['/work-board']; }); // read A: good, but late
    queue.push(async () => ({ status: 500, body: {} })); // read B: fails at once
    const a = c.owner(undefined, 'v2');
    const b = await c.owner(undefined, 'v2');
    release();
    const aDone = await a;
    expect(b.items.find((i) => i.id === ROW)).toMatchObject({ legacy: true });
    expect(b.couldNotCheck).toContain('the work board');
    expect(aDone.items.find((i) => i.id === ROW)).toMatchObject({ presentation: 'update-instar-phone' });
    expect(aDone.couldNotCheck).not.toContain('the work board');
  });

  it('the grace copy is kept per owner principal: one device never seeds another device\'s list', async () => {
    const { provider } = admitting();
    const { over, c, advance } = setup(provider);
    const phone = (keyHash: string) => ({ instarDeviceAdmissionIdentity: { keyHash } }) as never;
    await c.owner(phone('device-a'), 'v2');
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    expect((await c.owner(phone('device-a'), 'v2')).items.find((i) => i.id === ROW)).toMatchObject({ legacy: true });
    const other = await c.owner(phone('device-b'), 'v2');
    expect(other.items.map((i) => i.id)).not.toContain(ROW);
    expect(other.couldNotCheck).toContain('the work board');
  });

  it('the provider\'s results never include a source served from its grace copy', async () => {
    const seen: string[][] = [];
    const { over, c, advance } = setup((_item, _req, ctx) => { seen.push(Object.keys(ctx?.results ?? {})); return { legacy: true }; });
    over['/attention?scope=pool&status=OPEN'] = { status: 200, body: { items: [
      { id: 'att-1', status: 'OPEN', priority: 'HIGH', source: 'agent', category: 'decision', title: 'Pick a logo', updatedAt: iso(-5) },
    ] } };
    await c.owner(undefined, 'v2');
    expect(seen.flat()).toContain('workBoard');
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    seen.length = 0;
    await c.owner(undefined, 'v2');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.flat()).not.toContain('workBoard');
  });

  describe('source transitions', () => {
    // The merge watcher answering 'ok' makes this a maintainer's agent, so the conditional feedback source is read.
    const WATCHER = { status: 200, body: { lastTickAt: iso(-1), lastSuccessfulListAt: iso(-1), breaker: { open: false }, invariantOk: true,
      gate: { rollback: [], rollbackStops: [] }, snapshot: { at: iso(-1), entries: [] }, episodes: [], armed: [], armedCount: 0, stuckRed: [] } };
    const FEEDBACK: Record<string, NeedsSelfRead> = {
      '/feedback-factory/readiness-authorities/proposal': { status: 200, body: {} },
      '/feedback-factory/triage/authority/proposal': { status: 200, body: {} },
      '/feedback-factory/execute/status': { status: 200, body: { reason: 'approver-not-independent', needsApproverAcceptance: true } },
      '/feedback-factory/triage/queue': { status: 200, body: { items: [] } },
    };
    const maintainer = () => ({ ...good(), '/green-pr-automerge': WATCHER, ...FEEDBACK });
    const feedbackRows = (a: { items: NeedItem[] }) => a.items.filter((i) => i.source === 'feedback');
    /** A composer whose reads can be held per path (one entry per read, in order). */
    function held(over: Record<string, NeedsSelfRead>) {
      const queue: Record<string, Array<() => Promise<NeedsSelfRead>>> = {};
      let now = NOW;
      const c = createNeedsComposer({ consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => now, ownerCardCandidate: () => ({ legacy: true }),
        read: async (p) => (queue[p]?.length ? queue[p].shift()!() : over[p] ?? { status: 503, body: { error: 'off' } }) });
      return { c, queue, advance: (ms: number) => { now += ms; } };
    }
    /** One held read: `started` resolves once the composer has asked for it; `release` lets it answer. */
    function hold(answer: () => NeedsSelfRead) {
      let release!: () => void; let begin!: () => void;
      const gate = new Promise<void>((r) => { release = r; });
      const started = new Promise<void>((r) => { begin = r; });
      return { started, release, read: async () => { begin(); await gate; return answer(); } };
    }

    it('clears a previously actionable row when the executor reports an informational hold', async () => {
      const over = maintainer();
      const { c, advance } = held(over);
      expect(feedbackRows(await c.owner(undefined, 'v2'))).toHaveLength(1);
      over['/feedback-factory/execute/status'] = {
        status: 200, body: { reason: 'approver-not-independent', needsApproverAcceptance: false },
      };
      advance(10_000);
      expect(feedbackRows(await c.owner(undefined, 'v2'))).toEqual([]);
    });

    it('a conditional source that stops being read loses its grace copy, and gets none back when it is read again and fails', async () => {
      const over = maintainer();
      const { c, advance } = held(over);
      expect(feedbackRows(await c.owner(undefined, 'v2')).length).toBeGreaterThan(0);
      over['/green-pr-automerge'] = { status: 500, body: {} }; // no longer known to be a maintainer's agent: feedback is not read
      advance(10_000);
      expect(feedbackRows(await c.owner(undefined, 'v2'))).toEqual([]);
      over['/green-pr-automerge'] = WATCHER;
      over['/feedback-factory/execute/status'] = { status: 500, body: {} };
      advance(10_000);
      const back = await c.owner(undefined, 'v2');
      expect(feedbackRows(back)).toEqual([]);
      expect(back.couldNotCheck.length).toBeGreaterThan(0);
    });

    it('an older, slower read never revives a copy a newer read cleared', async () => {
      const over = maintainer();
      const { c, queue, advance } = held(over);
      await c.owner(undefined, 'v2');
      advance(10_000);
      const h = hold(() => FEEDBACK['/feedback-factory/execute/status']);
      queue['/feedback-factory/execute/status'] = [h.read];
      const a = c.owner(undefined, 'v2'); // read A: feedback eligible, but its read stalls
      await h.started;
      over['/green-pr-automerge'] = { status: 500, body: {} };
      await c.owner(undefined, 'v2'); // read B (newer): feedback not read, its copy cleared
      h.release();
      expect(feedbackRows(await a).length).toBeGreaterThan(0); // A's own good read is still served to A
      over['/green-pr-automerge'] = WATCHER;
      over['/feedback-factory/execute/status'] = { status: 500, body: {} };
      advance(10_000);
      expect(feedbackRows(await c.owner(undefined, 'v2'))).toEqual([]); // A did not write its older rows back
    });

    it('on a principal with no copy yet, an older read still never publishes what a newer read cleared', async () => {
      const over = maintainer();
      const { c, queue, advance } = held(over);
      const h = hold(() => FEEDBACK['/feedback-factory/execute/status']);
      queue['/feedback-factory/execute/status'] = [h.read];
      const a = c.owner(undefined, 'v2'); // read A, the principal's first: feedback eligible, its read stalls
      await h.started;
      over['/green-pr-automerge'] = { status: 500, body: {} };
      // Read B (newer): feedback not read, and every other source fails, so B has no rows of its own to keep.
      over['/work-board'] = { status: 500, body: {} };
      await c.owner(undefined, 'v2');
      h.release();
      await a;
      over['/green-pr-automerge'] = WATCHER;
      over['/feedback-factory/execute/status'] = { status: 500, body: {} };
      advance(10_000);
      expect(feedbackRows(await c.owner(undefined, 'v2'))).toEqual([]);
    });

    it('on a cold principal, a newer read that finds the board empty wins over an older read still in flight', async () => {
      // Feedback stays eligible and empty, so the newer read writes only empty results (no deletion marker).
      const over: Record<string, NeedsSelfRead> = { ...maintainer(), '/feedback-factory/execute/status': { status: 200, body: {} } };
      const { c, queue, advance } = held(over);
      const h = hold(() => ({ status: 200, body: lanes([card('wc_9000000000000000', 'An older ask')]) }));
      queue['/work-board'] = [h.read];
      const a = c.owner(undefined, 'v2'); // read A, the principal's first: an older board with one ask, slow
      await h.started;
      over['/work-board'] = { status: 200, body: lanes([]) };
      await c.owner(undefined, 'v2'); // read B (newer): the board is empty now
      h.release();
      await a;
      over['/work-board'] = { status: 500, body: {} };
      advance(10_000);
      expect((await c.owner(undefined, 'v2')).items.map((i) => i.id)).not.toContain('need:work:wc_9000000000000000');
    });

    it('a refresh in flight is never lost when another principal arrives at the cap', async () => {
      const over = good();
      const { c, queue, advance } = held(over);
      const phone = (keyHash: string) => ({ instarDeviceAdmissionIdentity: { keyHash } }) as never;
      for (let i = 0; i < NEEDS_GRACE_PRINCIPALS; i++) await c.owner(phone(`live-${i}`), 'v2'); // the cap, all with live rows
      advance(60_000);
      const h = hold(() => ({ status: 200, body: lanes([card('wc_9100000000000000', 'A newer ask')]) }));
      queue['/work-board'] = [h.read];
      const a = c.owner(phone('live-0'), 'v2'); // a refresh for one of them, slow
      await h.started;
      await c.owner(phone('newcomer'), 'v2'); // one more principal, past the cap
      h.release();
      await a;
      over['/work-board'] = { status: 500, body: {} };
      advance(90_000); // past the first copy's grace, inside the refresh's
      const ids = (await c.owner(phone('live-0'), 'v2')).items.map((i) => i.id);
      expect(ids).toContain('need:work:wc_9100000000000000');
    });

    it('an empty newcomer at the cap never costs a live principal its grace copy', async () => {
      const over = good();
      const { c } = held(over);
      const phone = (keyHash: string) => ({ instarDeviceAdmissionIdentity: { keyHash } }) as never;
      for (let i = 0; i < NEEDS_GRACE_PRINCIPALS; i++) await c.owner(phone(`live-${i}`), 'v2');
      over['/work-board'] = { status: 200, body: lanes([]) };
      await c.owner(phone('empty'), 'v2');
      over['/work-board'] = { status: 500, body: {} };
      for (const k of ['live-0', `live-${NEEDS_GRACE_PRINCIPALS - 1}`]) expect((await c.owner(phone(k), 'v2')).items.map((i) => i.id), k).toContain(ROW);
    });

    it('principals with nothing to keep never push out one with live grace rows', async () => {
      const { provider } = admitting();
      const { over, c, advance } = setup(provider);
      const phone = (keyHash: string) => ({ instarDeviceAdmissionIdentity: { keyHash } }) as never;
      await c.owner(phone('keeper'), 'v2');
      over['/work-board'] = { status: 200, body: lanes([]) }; // a good, empty board for everyone else
      for (let i = 0; i < NEEDS_GRACE_PRINCIPALS + 4; i++) await c.owner(phone(`empty-${i}`), 'v2');
      over['/work-board'] = { status: 500, body: {} };
      advance(30_000);
      expect((await c.owner(phone('keeper'), 'v2')).items.find((i) => i.id === ROW)).toMatchObject({ legacy: true });
    });

    it('an older, slower read never overwrites a newer good copy, even in the same millisecond', async () => {
      const over = good();
      const { c, queue, advance } = held(over);
      const h = hold(() => ({ status: 200, body: lanes([card('wc_9000000000000000', 'An older ask')]) }));
      queue['/work-board'] = [h.read];
      const a = c.owner(undefined, 'v2'); // read A: older board, slow
      await h.started;
      await c.owner(undefined, 'v2'); // read B (newer, same clock): the current board
      h.release();
      await a;
      over['/work-board'] = { status: 500, body: {} };
      advance(30_000);
      const ids = (await c.owner(undefined, 'v2')).items.map((i) => i.id);
      expect(ids).toContain(ROW);
      expect(ids).not.toContain('need:work:wc_9000000000000000');
    });

    it('good, then switched off, then failed: the earlier rows come back as legacy rows inside the grace period, as schema 1 does', async () => {
      for (const contract of ['v1', 'v2'] as const) {
        const { over, c, advance } = setup(() => ({ legacy: true }));
        await c.owner(undefined, contract);
        over['/work-board'] = { status: 503, body: { error: 'work board switched off' } };
        advance(10_000);
        expect((await c.owner(undefined, contract)).items.map((i) => i.id), contract).not.toContain(ROW);
        over['/work-board'] = { status: 500, body: {} };
        advance(10_000);
        const b = await c.owner(undefined, contract);
        expect(b.items.map((i) => i.id), contract).toContain(ROW);
        expect(b.couldNotCheck, contract).toContain('the work board');
      }
    });
  });

  it('past the grace period the rows drop and the source stays named', async () => {
    const { provider } = admitting();
    const { over, c, advance } = setup(provider);
    await c.owner(undefined, 'v2');
    over['/work-board'] = { status: 500, body: {} };
    advance(NEEDS_GRACE_MS + 1_000);
    const b = await c.owner(undefined, 'v2');
    expect(b.items.map((i) => i.id)).not.toContain(ROW);
    expect(b.couldNotCheck).toContain('the work board');
  });

  it('a recovered source is admitted again from its fresh read, not served from the grace copy', async () => {
    const { provider } = admitting();
    const { over, c, advance } = setup(provider);
    await c.owner(undefined, 'v2');
    over['/work-board'] = { status: 500, body: {} };
    advance(30_000);
    expect((await c.owner(undefined, 'v2')).items.find((i) => i.id === ROW)).toMatchObject({ legacy: true });
    over['/work-board'] = good()['/work-board'];
    advance(10_000);
    const back = await c.owner(undefined, 'v2');
    expect(back.items.find((i) => i.id === ROW)).toMatchObject({ presentation: 'update-instar-phone' });
    expect(back.couldNotCheck).not.toContain('the work board');
  });

  it('a source that fails on the very first read has no grace copy: named, no rows', async () => {
    const { provider } = admitting();
    const { over, c } = setup(provider);
    over['/work-board'] = { status: 500, body: {} };
    const b = await c.owner(undefined, 'v2');
    expect(b.items.map((i) => i.id)).not.toContain(ROW);
    expect(b.couldNotCheck).toContain('the work board');
  });

  it('schema 1 is unchanged: its grace copy is its own, and a schema 2 read does not feed it', async () => {
    const { provider } = admitting();
    // Only schema 2 has read successfully: schema 1's first read, already failing, has no grace copy of its own.
    const a = setup(provider);
    await a.c.owner(undefined, 'v2');
    a.over['/work-board'] = { status: 500, body: {} };
    a.advance(30_000);
    const v1 = await a.c.owner(undefined, 'v1');
    expect(v1.schemaVersion).toBe(1);
    expect(v1.items.map((i) => i.id)).not.toContain(ROW);
    expect(v1.couldNotCheck).toContain('the work board');
    // Schema 1 after its own good read keeps the row for the grace period, as before, with no schema 2 fields.
    const b = setup(provider);
    await b.c.owner(undefined, 'v1');
    b.over['/work-board'] = { status: 500, body: {} };
    b.advance(30_000);
    const kept = await b.c.owner(undefined, 'v1');
    const row = kept.items.find((i) => i.id === ROW);
    expect(row).toBeDefined();
    expect(row).not.toHaveProperty('legacy');
    expect(row).not.toHaveProperty('parser');
    b.advance(NEEDS_GRACE_MS);
    expect((await b.c.owner(undefined, 'v1')).items.map((i) => i.id)).not.toContain(ROW);
  });
});
