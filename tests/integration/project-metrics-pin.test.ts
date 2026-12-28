/** From the first real reading to the pinned link: the measuring service and the project apps wired as server.ts does it. */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProjectAppsRuntime } from '../../src/server/ProjectAppsRuntime.js';
import { ProjectMetricsService } from '../../src/server/ProjectMetricsService.js';
import { projectAppRecordStoreSchema, type UnionEntry } from '../../src/core/ProjectAppStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CK = 'telegram:1234'; const BASE = 'https://echo.example.dev';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-pin-'));
afterAll(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/project-metrics-pin.test.ts' }); });

describe('the metrics link in the project\'s conversation', () => {
  it('nothing is posted before a number was measured; the first one posts and pins exactly one link', async () => {
    fs.mkdirSync(path.join(dir, 'state/project-metrics'), { recursive: true }); fs.writeFileSync(path.join(dir, 'read.py'), '#');
    const metric = { id: 'response', name: 'Gate opening', role: 'result', kind: 'climb', unit: 'ms', better: 'down', target: 300, freshForMinutes: 120, minCases: 8, steps: {}, reader: { program: 'read.py' } };
    fs.writeFileSync(path.join(dir, 'state/project-metrics/telegram-1234.json'), JSON.stringify({ conversationKey: CK, picture: 'stopwatch', metrics: [metric, { ...metric, id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', unit: '%', target: 0 }] }));
    const union: UnionEntry[] = []; const sent: string[] = []; const pinned: Array<[string, boolean]> = []; let t = Date.UTC(2026, 11, 28, 12); let value: number | null = null;
    let runtime: ProjectAppsRuntime | null = null;
    const service = new ProjectMetricsService({
      stateDir: path.join(dir, 'state'), projectDir: dir, now: () => t, ...{ acting: () => false }, projects: () => [{ key: CK, title: 'Garden' }], milestones: () => [],
      run: async () => ({ stdout: JSON.stringify({ value, at: new Date(t).toISOString(), cases: 10 }) }), onReading: (k) => { runtime?.ensureMetricsPin(k); },
    });
    runtime = new ProjectAppsRuntime({
      emit: (_k, build) => { const data = build({ physical: t++, logical: 0, node: 'm_a' }, 'm_a'); if (!data || !projectAppRecordStoreSchema.validate(data, { countDroppedField() {}, countJailReject() {} })) return { outcome: 'dropped:invalid' }; union.push({ data, origin: 'm_a' }); return { outcome: 'emitted' }; },
      loadUnion: () => union, now: () => t, machineId: 'm_a', isActingMachine: () => true, holdsLease: () => true, projectKeys: () => [CK], publicBase: () => BASE,
      platformFor: () => ({ platform: 'telegram', ops: { send: async (_ck, text) => { sent.push(text); return '100'; }, pin: async (_ck, id, on) => { pinned.push([id, on]); }, edit: async () => 'edited' } }),
      builtinSummary: (id, ck) => (id === 'project-metrics' && ck ? service.summary(ck) : { state: 'unreadable', why: 'Unknown app.' }), builtinAvailable: (id) => id === 'project-metrics',
    });
    const settle = async () => { for (let i = 0; i < 5; i++) { await runtime!.process(); await new Promise((r) => setTimeout(r, 5)); } };
    const row = () => runtime!.view(CK).apps.find((a) => a.appRef === 'builtin:project-metrics');

    await service.tick(); await settle();
    expect(row()).toMatchObject({ title: 'Metrics', summaryState: 'pending' });
    expect(sent).toEqual([]);

    value = 2400; t += 60 * 60_000; await service.tick(); await settle();
    expect(sent).toEqual([`📌 Metrics: ${BASE}/dashboard/console/#/work/metrics?project=${encodeURIComponent(CK)}`]);
    expect(pinned).toEqual([['100', true]]);
    expect(row()).toMatchObject({ summaryState: 'ok' });

    t += 60 * 60_000; await service.tick(); await settle();
    expect(sent).toHaveLength(1);
  });
});
