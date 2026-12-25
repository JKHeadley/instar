/**
 * survivor-report: the 2026-12-24 power cut. The leading machine and its stand-in are gone, a third
 * machine keeps running: the person hears of it once, and once more when it is over.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SurvivorReport, survivorReportEnabled, type SurvivorPoolView } from '../../src/lifeline/survivorReport.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';

function rig() {
  const s = {
    t: 1_798_000_000_000, on: true, telegram: true, server: true, holder: 'studio', holdsLease: false,
    online: { studio: true, mini: true, windows: true, laptop: false } as Record<string, boolean>,
    sent: [] as string[], episodes: [] as string[],
  };
  const names: Record<string, string> = { studio: 'Mac Studio', mini: 'Mac Mini', windows: 'Windows PC', laptop: 'Laptop' };
  const report = new SurvivorReport({
    enabled: () => s.on,
    pool: async (): Promise<SurvivorPoolView | null> => (s.server ? {
      selfMachineId: 'windows', router: { holder: s.holder, holdsLease: s.holdsLease },
      machines: Object.keys(names).map((id) => ({ machineId: id, nickname: names[id], online: s.online[id] })),
    } : null),
    telegramAnswers: async () => s.telegram,
    send: async (text, episode) => { s.sent.push(text); s.episodes.push(episode); },
    now: () => s.t,
  });
  const minutes = async (n: number) => { for (let i = 0; i < n * 4; i++) { s.t += 15_000; await report.round(); } };
  return { s, minutes, report };
}
const cut = (r: ReturnType<typeof rig>) => { r.s.online.studio = false; r.s.online.mini = false; };

describe('survivor-report', () => {
  it('is off unless set, and off with the project switch', async () => {
    expect(survivorReportEnabled({})).toBe(false);
    expect(survivorReportEnabled({ multiMachine: { takeoverReadyPool: { survivorReport: { enabled: true } } } })).toBe(true);
    expect(survivorReportEnabled({ multiMachine: { takeoverReadyPool: { enabled: false, survivorReport: { enabled: true } } } })).toBe(false);
    const r = rig();
    r.s.on = false;
    cut(r);
    await r.minutes(30);
    expect(r.s.sent).toEqual([]);
  });

  it('tells the person once after five minutes, and once when the leader is back', async () => {
    const r = rig();
    await r.minutes(3);
    cut(r);
    await r.minutes(5);
    expect(r.s.sent).toEqual([]);
    await r.minutes(20);
    // The laptop was away before the loss, so it is not named.
    expect(r.s.sent).toEqual(['Mac Studio and Mac Mini have not answered Windows PC for 5 minutes. '
      + 'Until that changes your messages may stay unanswered. They are kept. I write once more when somebody answers again.']);
    r.s.online.studio = true;
    await r.minutes(10);
    expect(r.s.sent).toHaveLength(2);
    expect(r.s.sent[1]).toBe('Mac Studio answers again, after about 25 minutes.');
  });

  it('says so when this machine has taken over', async () => {
    const r = rig();
    await r.minutes(1);
    cut(r);
    await r.minutes(6);
    r.s.holder = 'windows';
    r.s.holdsLease = true;
    await r.minutes(3);
    expect(r.s.sent[1]).toBe('Windows PC has taken over and answers your messages now.');
    expect(r.s.sent).toHaveLength(2);
    expect(r.report.reporting).toBe(false);
  });

  it('a restart of the leader (two minutes) and the loss of another machine say nothing', async () => {
    const r = rig();
    await r.minutes(1);
    r.s.online.studio = false;
    await r.minutes(2);
    r.s.online.studio = true;
    await r.minutes(1);
    r.s.online.mini = false;
    await r.minutes(30);
    expect(r.s.sent).toEqual([]);
  });

  it('its own line is cut: nothing is sent, nor afterwards when the leader answers again', async () => {
    const r = rig();
    await r.minutes(1);
    cut(r);
    r.s.telegram = false;
    await r.minutes(30);
    r.s.telegram = true;
    r.s.online.studio = true;
    await r.minutes(5);
    expect(r.s.sent).toEqual([]);
  });

  it('its own server does not answer: nothing is claimed', async () => {
    const r = rig();
    await r.minutes(1);
    cut(r);
    r.s.server = false;
    await r.minutes(30);
    expect(r.s.sent).toEqual([]);
  });

  it('both messages reach the person where ordinary automatic notices are held back', async () => {
    const r = rig();
    await r.minutes(1);
    cut(r);
    await r.minutes(6);
    r.s.online.studio = true;
    await r.minutes(1);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'survivor-report-'));
    const gate = new NotificationSelectivityGate(root, 'windows', () => ({ enabled: true, dryRun: false }));
    try {
      const decide = (sourceContext: string, significantClass?: 'agent-cannot-operate') =>
        gate.decide(1, { origin: 'automated', category: 'attention-item', sourceContext, significantClass }).decision;
      expect(decide('x')).toBe('record');
      expect(r.s.episodes.map((e) => decide(`survivor-report:${e}`, 'agent-cannot-operate'))).toEqual(['deliver-push', 'deliver-push']);
    } finally {
      await gate.close();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'survivorReport-test-cleanup' });
    }
  });

  it('the message reader runs it on its round and sends it as "the agent cannot operate"', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/lifeline/TelegramLifeline.ts'), 'utf8');
    expect(src).toContain('if (!this.polling || this.survivorReport.reporting) void this.survivorReport.round();');
    expect(src).toMatch(/significantClass: 'agent-cannot-operate', sourceContext: `survivor-report:/);
  });
});
