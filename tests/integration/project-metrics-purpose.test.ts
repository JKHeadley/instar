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
