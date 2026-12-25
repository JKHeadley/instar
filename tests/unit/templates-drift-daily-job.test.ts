/**
 * The daily job `templates-drift-verifier` must really check, and a failure must be a failed run.
 * Seen on 24 and 25 December 2026: 'Command "tsx" not found ... skipping', recorded as a success.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getDefaultJobs } from '../../src/commands/init.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { verifyOwnTemplates } from '../../src/monitoring/verify-deployed-templates.js';

const SLUG = 'templates-drift-verifier';
/** Word for word what agents have in jobs.json today. */
const OLD = `cd "$(npm root -g 2>/dev/null)/instar" 2>/dev/null || cd "$(dirname $(which instar 2>/dev/null) 2>/dev/null)/.." 2>/dev/null; pnpm tsx scripts/verify-deployed-templates.ts 2>&1 || node -e "console.log('templates-drift-verifier: instar source not locally available; skipping')"`;
type Job = { slug: string; execute: { type: string; value: string } };
const shipped = () => (getDefaultJobs(4040) as Job[]).find((j) => j.slug === SLUG)!;

let base: string;
let home: string;
beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'drift job-')));
  home = path.join(base, 'agents', 'mine');
  fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
  DegradationReporter.resetForTesting();
});
afterEach(() => {
  DegradationReporter.resetForTesting();
  SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'tests/unit/templates-drift-daily-job.test.ts' });
});

describe('the command of the daily check', () => {
  /** Run it as the scheduler does: /bin/sh in the agent's folder. The stand-in answers for the built check. */
  function run(program: string | null) {
    const dir = path.join(home, '.instar', 'shadow-install', 'node_modules', 'instar', 'dist', 'monitoring');
    fs.mkdirSync(dir, { recursive: true });
    if (program !== null) fs.writeFileSync(path.join(dir, 'verify-deployed-templates.js'), program);
    return spawnSync('/bin/sh', ['-c', shipped().execute.value], { cwd: home, encoding: 'utf8', timeout: 20_000 });
  }
  it('starts the built check from the agent\'s own install and names the agent\'s folder', () => {
    const r = run('console.log("checked " + process.argv[2])');
    expect([r.status, r.stdout.trim()]).toEqual([0, `checked ${home}`]);
  });
  it('fails when the check fails', () => {
    expect(run('process.exit(3)').status).not.toBe(0);
  });
  it('fails when the installed package does not hold the check', () => {
    expect(run(null).status).not.toBe(0);
  });
});

describe('what the daily check looks at', () => {
  const script = (agent: string, text: string) => {
    const dir = path.join(base, 'agents', agent, '.claude', 'scripts');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'telegram-reply.sh'), text);
  };
  it('reports a changed script of its own once, where the agent\'s digest reads it, and leaves a neighbour alone', async () => {
    script('mine', '#!/bin/sh\necho changed\n');
    script('neighbour', '#!/bin/sh\necho also changed\n');
    expect(await verifyOwnTemplates(home)).toMatchObject({ scanned: 1, drifted: 1, suppressed: 0, errors: [] });
    expect(await verifyOwnTemplates(home)).toMatchObject({ scanned: 1, drifted: 1, suppressed: 1, errors: [] });
    const found = JSON.parse(fs.readFileSync(path.join(home, '.instar', 'degradations.json'), 'utf8')) as Array<{ feature: string }>;
    expect(found.map((e) => e.feature)).toEqual(['template-drift-detected']);
  });
  it('finds nothing in the shipped script', async () => {
    script('mine', fs.readFileSync(path.resolve(import.meta.dirname, '../../src/templates/scripts/telegram-reply.sh'), 'utf8'));
    expect(await verifyOwnTemplates(home)).toMatchObject({ scanned: 1, drifted: 0, errors: [] });
  });
});

describe('an update of an existing agent', () => {
  const jobsPath = () => path.join(home, '.instar', 'jobs.json');
  function update(value: string): { value: string; upgraded: string[] } {
    fs.writeFileSync(jobsPath(), JSON.stringify([{ ...shipped(), schedule: '7 2 * * *', enabled: false, execute: { type: 'script', value } }]));
    return again();
  }
  function again(): { value: string; upgraded: string[] } {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const migrator = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4040, hasTelegram: false, projectName: 'mine' });
    (migrator as unknown as { migrateLegacyDefaultJobs(r: typeof result): void }).migrateLegacyDefaultJobs(result);
    expect(result.errors).toEqual([]);
    const job = (JSON.parse(fs.readFileSync(jobsPath(), 'utf8')) as Array<Job & { schedule: string; enabled: boolean }>).find((j) => j.slug === SLUG)!;
    expect([job.schedule, job.enabled]).toEqual(['7 2 * * *', false]);
    return { value: job.execute.value, upgraded: result.upgraded };
  }
  it('replaces the old shipped command and changes nothing the second time', () => {
    expect(shipped().execute.value).not.toBe(OLD);
    expect(update(OLD).value).toBe(shipped().execute.value);
    const before = fs.readFileSync(jobsPath(), 'utf8');
    // The other shipped jobs were missing and came in with the same write.
    expect(JSON.parse(before)).toHaveLength(getDefaultJobs(4040).length);
    expect(again().upgraded).toEqual([]);
    expect(fs.readFileSync(jobsPath(), 'utf8')).toBe(before);
  });
  it('leaves an edited command alone', () => {
    expect(update(`${OLD} # mine`).value).toBe(`${OLD} # mine`);
  });
});
