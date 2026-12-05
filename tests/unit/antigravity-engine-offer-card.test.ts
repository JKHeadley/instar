/**
 * D111 (+ P25): the one-tap "set up a second engine" offer during a full Antigravity wall.
 * Both branches: a sign-in driver applies (one Approve card; approval starts the sign-in
 * once) and none applies (the line names the reset date). P25: a purchase states its cost.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgyEngineOffer, ENGINE_PLAN_COST, recommendEngine, type OfferEngine } from '../../src/providers/adapters/antigravity-cli/engineOfferCard.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import { agyCapacityWaitNotice } from '../../src/core/agyCapacityWait.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-engine-offer-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-engine-offer-card.test.ts' }));
let seq = 0;
const NOW = Date.parse('2026-12-02T05:00:00Z');

function board() {
  const cards = new Map<string, { approved?: boolean; title: string; need: string }>();
  return {
    cards,
    createCard: (_by: unknown, input: { title: string; need: string }, opts: { cardId: string }) => {
      if (cards.has(opts.cardId)) return { ok: false, error: 'card-exists' };
      cards.set(opts.cardId, { title: input.title, need: input.need });
      return { ok: true };
    },
    view: (id: string) => {
      const c = cards.get(id);
      if (!c) return null;
      return { status: 'open', card: c.approved ? { approvedBy: { by: { kind: 'person', personKey: 'owner', proof: 'presence', isOwner: true }, source: 'tap', at: new Date(NOW).toISOString() }, approvalValid: true } : {} };
    },
  };
}

function offer(rec: { framework: OfferEngine; loginHeld: boolean; driverAvailable: boolean }) {
  const b = board();
  const started: OfferEngine[] = [];
  const o = new AgyEngineOffer({
    stateDir: path.join(root, `s-${++seq}`), agentId: 'echo', workBoard: () => b as never,
    recommend: () => rec, startLogin: async (f) => { started.push(f); }, now: () => NOW, timeZone: 'UTC',
  });
  return { o, b, started };
}

describe('recommendEngine (D111)', () => {
  it('Codex when a ChatGPT login is held, else Claude', () => {
    expect(recommendEngine({ chatgptHeld: true, claudeHeld: false, driverAvailable: () => true }).framework).toBe(CODEX_CLI_FRAMEWORK);
    expect(recommendEngine({ chatgptHeld: false, claudeHeld: true, driverAvailable: () => true })).toMatchObject({ framework: CLAUDE_CODE_FRAMEWORK, loginHeld: true });
    expect(recommendEngine({ chatgptHeld: false, claudeHeld: false, driverAvailable: () => true }).loginHeld).toBe(false);
  });
});

describe('AgyEngineOffer', () => {
  it('a driver applies: one Approve card; the approval starts the sign-in exactly once', async () => {
    const t = offer({ framework: CODEX_CLI_FRAMEWORK, loginHeld: true, driverAvailable: true });
    const line = t.o.offerLine(NOW + 3_600_000)!;
    expect(line).toContain('Approve');
    expect(line).not.toContain('$'); // a held login costs nothing extra
    expect(t.b.cards.size).toBe(1);
    t.o.offerLine(NOW + 3_600_000); // a second wall notice does not add a card
    expect(t.b.cards.size).toBe(1);
    expect(await t.o.tick()).toBe('pending');
    [...t.b.cards.values()][0]!.approved = true;
    expect(await t.o.tick()).toBe('started');
    expect(await t.o.tick()).toBe('started');
    expect(t.started).toEqual([CODEX_CLI_FRAMEWORK]);
    expect(t.o.offerLine(NOW + 3_600_000)).toBeNull(); // approved: no more offer
  });

  it('no driver: the line says it is set up after the reset and names the date; no card', () => {
    const t = offer({ framework: CLAUDE_CODE_FRAMEWORK, loginHeld: true, driverAvailable: false });
    const line = t.o.offerLine(Date.parse('2026-12-03T10:00:00Z'))!;
    expect(line).toContain('after the reset on');
    expect(line).toContain('December 3');
    expect(t.b.cards.size).toBe(0);
  });

  it('P25: an engine that needs a purchase states the cost in the line and the card', () => {
    const t = offer({ framework: CLAUDE_CODE_FRAMEWORK, loginHeld: false, driverAvailable: true });
    const line = t.o.offerLine(null)!;
    expect(line).toContain(ENGINE_PLAN_COST[CLAUDE_CODE_FRAMEWORK]);
    expect([...t.b.cards.values()][0]!.need).toContain(ENGINE_PLAN_COST[CLAUDE_CODE_FRAMEWORK]);
  });

  it('the capacity-wait notice carries the offer line, or none when it is null', () => {
    const base = agyCapacityWaitNotice(null, NOW, 'UTC', { offerOtherEngine: true, offerLine: null });
    expect(base).not.toContain('second AI engine');
    expect(agyCapacityWaitNotice(null, NOW, 'UTC', { offerOtherEngine: true, offerLine: 'OFFER' })).toMatch(/\n\nOFFER$/);
  });
});
