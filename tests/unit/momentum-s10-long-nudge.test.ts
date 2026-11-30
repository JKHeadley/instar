/**
 * Project Momentum S10, reviewer blocker 1: a nudge longer than the intake's file threshold (500 characters) is typed as
 * a one-line `[Long message saved …]` reference. That reference must carry the wake id, the Chief of Staff key and the
 * episode key, so the receipt matcher still finds a backed delivery in the turn.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { markerCarry, allWakeMarkers, feedClaudeLine, closeClaudeTurn, emptyScanState, resolveReceipt } from '../../src/core/MomentumWakeReceipt.js';

const W = '0123456789abcdef0123456789abcdef';
const K = 'telegram:7001:7:3';
const E = 'f'.repeat(32);
const SID = '11111111-2222-3333-4444-555555555555';

describe('S10 long nudges keep their markers', () => {
  const long = `[chief-of-staff automated — not operator words; key ${K}] ${'Continue the next step of the plan. '.repeat(20)}[momentum-episode ${E}] [momentum-wake ${W}]`;

  it('the wake is over the file threshold', () => { expect(long.length).toBeGreaterThan(500); });

  it('markerCarry returns every exact marker token, in order', () => {
    const carry = markerCarry(long);
    expect(carry).toBe(`[chief-of-staff automated — not operator words; key ${K}] [momentum-episode ${E}] [momentum-wake ${W}]`);
    expect(allWakeMarkers(carry).map((m) => `${m.kind}:${m.id}`)).toEqual([`cos:${K}`, `episode:${E}`, `wake:${W}`]);
    expect(markerCarry('no markers here')).toBe('');
  });

  it('the reference line typed for a long wake resolves to one backed delivery', () => {
    const ref = `[telegram:7001 "Project"] [Long message saved to /tmp/msg-7001.txt — read it to see the full message] ${markerCarry(long)}`;
    const st = emptyScanState(0);
    feedClaudeLine(st, JSON.stringify({ type: 'user', sessionId: SID, promptId: 'p1', timestamp: '2026-11-29T10:00:05.000Z', message: { role: 'user', content: ref } }), SID);
    const scan = closeClaudeTurn(st, Date.parse('2026-11-29T10:02:00.000Z'));
    const r = resolveReceipt(scan, (id) => (id === W || id === K ? { reservationId: W, deliveringAt: Date.parse('2026-11-29T10:00:00.000Z'), source: 'momentum' } : null));
    expect(r.result).toBe('received');
    expect(r.deliveries).toEqual([{ id: W, source: 'momentum', markerAt: Date.parse('2026-11-29T10:00:05.000Z'), kind: 'new-turn' }]);
    expect(r.doubleNudge).toBe(false);
    expect(r.episodeKeys).toEqual([E]);
  });

  it('SessionManager types the carried markers on the long-message reference line', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/core/SessionManager.ts'), 'utf8');
    // Reserved sends only: an owner message that merely quotes a marker gets the pre-S10 reference line, byte for byte.
    expect(src).toContain("const carry = currentLiteralSendSource()?.source === 'reserved' ? markerCarry(text) : '';");
    expect(src).toContain("read it to see the full message]${carry ? ` ${carry}` : ''}`;");
  });
});
