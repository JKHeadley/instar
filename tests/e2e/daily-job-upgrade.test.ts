import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { installBuiltinJobs } from '../../src/scheduler/InstallBuiltinJobs.js';
import { loadJobs } from '../../src/scheduler/JobLoader.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

it('installs daily scripts and gates the active manifest while keeping custom hours and disabled jobs', () => {
  const agentStateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-checks-'));
  try {
    const packageRoot = path.join(agentStateDir, 'package');
    const templates = 'src/scaffold/templates/jobs/instar';
    fs.mkdirSync(path.dirname(path.join(packageRoot, templates)), { recursive: true });
    fs.symlinkSync(path.resolve(templates), path.join(packageRoot, templates), 'junction');
    const install = () => installBuiltinJobs({ agentStateDir, packageRoot, port: 42601 });
    expect(install().errors).toEqual([]);
    const file = path.join(agentStateDir, 'jobs.json');
    const load = (slug: string) => loadJobs(file).find(j => j.slug === slug)!;
    const relation = 'relationship-maintenance';
    const overdue = 'evolution-overdue-check';
    const digest = 'rope-health-digest';
    const pacing = 'token-pacing-daily';
    expect(load(pacing)).toMatchObject({ enabled: true, runner: 'script', schedule: '15 8 * * *' });
    for (const slug of [overdue, digest, pacing]) {
      expect(load(slug).execute).toEqual({ type: 'script', value: slug + '.mjs' });
      expect(fs.existsSync(path.join(agentStateDir, 'jobs/instar/scripts', slug + '.mjs'))).toBe(true);
    }
    const script = path.join(agentStateDir, 'jobs/instar/scripts', overdue + '.mjs');
    fs.writeFileSync(script, '// old dashboard writer');
    fs.writeFileSync(file, JSON.stringify([{ ...load(relation), enabled: false, execute: { type: 'prompt', value: 'Legacy' } }]));
    for (const slug of [relation, overdue, digest, pacing]) {
      const manifest = path.join(agentStateDir, 'jobs/schedule', slug + '.json');
      const old = JSON.parse(fs.readFileSync(manifest, 'utf8'));
      fs.writeFileSync(manifest, JSON.stringify({ ...old, gate: undefined, execute: { type: 'agentmd' },
        schedule: '8 9 * * *', enabled: slug === relation }));
    }
    for (let n = 0; n < 2; n++) {
      expect(install().errors).toEqual([]);
      expect(fs.readFileSync(script, 'utf8')).toContain('/evolution/actions/work-list');
      expect(load(overdue).gate).toBeFalsy();
      expect(load(relation)).toMatchObject({ enabled: true, schedule: '8 9 * * *', gate: expect.stringContaining('relationship-maintenance.mjs') });
      for (const slug of [overdue, digest, pacing]) {
        expect(load(slug)).toMatchObject({ enabled: false, schedule: '8 9 * * *', execute: { type: 'script' } });
      }
    }
  } finally { SafeFsExecutor.safeRmSync(agentStateDir, { recursive: true, force: true, operation: 'daily jobs cleanup' }); }
});
