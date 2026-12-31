import { it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ProjectMetricsService } from '../../src/server/ProjectMetricsService.js';
import { mountProjectMetricsRoutes } from '../../src/server/projectMetricsRoutes.js';

it('keeps peer measurements but ignores the peer attribution and checks access before reading', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'garden-purpose-'));
  try {
    const project = { key: 'telegram:1234', title: 'Garden' };
    fs.mkdirSync(path.join(stateDir, 'project-metrics'));
    fs.writeFileSync(path.join(stateDir, 'project-metrics/purposes.json'), JSON.stringify({ [project.key]: { serves: 'Our garden' } }));
    let calls = 0;
    const s = new ProjectMetricsService({ stateDir, projectDir: stateDir, projects: () => [project], milestones: () => [],
      run: async () => ({ stdout: '' }), elsewhere: async () => {
        calls++;
        return { away: [], views: [{ machineId: 'other', view: { ...project, measuredOn: 'Desk', state: 'definition-refused' as const,
          picture: null, colour: 'grey' as const, decidedBy: null, metrics: [], problems: ['No target'], purpose: { words: 'Unverified' } } }] };
      } });
    const app = express(), router = express.Router();
    mountProjectMetricsRoutes(router, { service: () => s, ownerOk: (req) => req.get('Authorization') === 'Bearer example' });
    app.use(router);
    const uri = '/work/projects/telegram%3A1234/metrics';
    expect((await request(app).get(uri)).status).toBe(403);
    expect(calls).toBe(0);
    const r = await request(app).get(uri).set('Authorization', 'Bearer example');
    expect(r.body).toMatchObject({ measuredOn: 'Desk', purpose: { serves: 'Our garden' } });
    expect(r.body.purpose.words).toBeUndefined();
  } finally {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/integration/project-metrics-purpose.test.ts' });
  }
});

it('gives the first step still ahead, never a passed one, and keeps the numbers when the record is broken', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'garden-next-'));
  try {
    const now = Date.UTC(2027, 0, 3, 12); const file = path.join(stateDir, 'project-metrics/milestones.json');
    fs.mkdirSync(path.dirname(file));
    const s = new ProjectMetricsService({ stateDir, projectDir: stateDir, now: () => now, projects: () => [{ key: 'telegram:1234', title: 'Garden' }],
      milestones: () => [], run: async () => ({ stdout: '' }) });
    const app = express(), router = express.Router();
    mountProjectMetricsRoutes(router, { service: () => s, ownerOk: (req) => req.get('Authorization') === 'Bearer example' });
    app.use(router);
    const get = (key: string) => request(app).get(`/work/projects/${encodeURIComponent(key)}/metrics`);
    const step = (words: string, due: string | null) => ({ words, due });
    const past = step('Dig the bed', '2027-01-02T12:00:00Z'), soon = step('Plant the hedge', '2027-01-04T12:00:00Z'), later = step('Cut the hedge', '2027-01-09T12:00:00Z'), open = step('Paint the gate', null);
    const read = async (steps: unknown) => {
      const row = { goal: 'A closed hedge.', goalOrigin: 'yours', origin: 'yours', steps };
      fs.writeFileSync(file, JSON.stringify({ schemaVersion: 1, projects: { 'telegram:1234': row, 'telegram:5678': { ...row, steps: [step('Secret orchard', null)] } } }));
      const r = await get('telegram:1234').set('Authorization', 'Bearer example').expect(200);
      expect(r.body.title).toBe('Garden');
      return r.body.next;
    };
    expect(await read([open, later, past, soon])).toEqual(soon);
    expect(await read([past, open])).toEqual(open);
    expect(await read([past])).toBeUndefined();
    expect(await read('none')).toBeUndefined();
    // A project the reader may not see gives no row and no word of its step.
    const hidden = await get('telegram:5678').set('Authorization', 'Bearer example');
    expect([hidden.status, JSON.stringify(hidden.body).includes('orchard')]).toEqual([404, false]);
    const stranger = await get('telegram:1234');
    expect([stranger.status, stranger.body.next]).toEqual([403, undefined]);
    fs.writeFileSync(file, '{ broken');
    const broken = await get('telegram:1234').set('Authorization', 'Bearer example').expect(200);
    expect([broken.body.title, broken.body.next]).toEqual(['Garden', undefined]);
  } finally {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/integration/project-metrics-purpose.test.ts' });
  }
});
