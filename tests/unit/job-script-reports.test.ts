import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDefaultJobs } from '../../src/commands/init.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const port = 4321;
const shipped = {
  'capability-audit': { name: 'Capability Audit', description: 'Refresh the capability map and detect drift. Compute-first: only spawns LLM if changes detected.', execute: { type: 'script', value: `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; REFRESH=$(curl -fsS -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capability-map/refresh 2>/dev/null) || exit 1; test -n "$REFRESH" || exit 1; DRIFT=$(curl -fsS -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capability-map/drift 2>/dev/null) || exit 1; printf '%s' "$DRIFT" | python3 -c 'import json, sys
d = json.load(sys.stdin)
added, removed, changed, unmapped = (d[k] for k in ("added", "removed", "changed", "unmapped"))
if added or removed or changed or unmapped:
    print("Capability drift detected: +{} -{} ~{} ?{}".format(len(added), len(removed), len(changed), len(unmapped)))
    for item in added: print("  + {}".format(item["id"]))
    for item in removed: print("  - {}".format(item["id"]))
    for item in changed: print("  ~ {} ({})".format(item["id"], item["field"]))
else:
    print("Capability audit: no drift detected.")'` } },
  'overseer-maintenance': { name: 'Maintenance Overseer', description: 'Reviews all maintenance jobs: project-map-refresh, coherence-audit, capability-audit, memory-hygiene, memory-export. Ensures housekeeping is effective.', execute: { type: 'prompt', value: `You are a Category Overseer for the MAINTENANCE category. Your job is to review all housekeeping/maintenance jobs and ensure they're keeping the system clean.\n\n1. Fetch the category report: curl -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/jobs/category-report/maintenance?sinceHours=48\n2. Analyze:\n   - Is memory-hygiene actually reducing stale entries, or finding nothing each run?\n   - Is project-map-refresh keeping the map accurate? How often does it find drift?\n   - Is coherence-audit finding real misalignments or just confirming everything is fine?\n   - Are any maintenance jobs redundant with each other? (e.g., overlapping checks)\n   - Are skill-type jobs (coherence-audit, memory-hygiene) running correctly?\n   - Workload trends: are jobs processing fewer items over time (diminishing returns)?\n3. Maintenance jobs should trend toward finding LESS work over time. If they consistently find issues, something upstream is broken.\n\nQuiet by Default: keep routine findings internal. Own bounded checks and self-healing and record the result. Bugs-hub posts must identify a remaining impact and one operator-only action; never send housekeeping or progress narration. Never label scheduled output as a reply. Write findings in [HANDOFF] tags. Recommend disabling or reducing frequency of jobs that consistently find nothing.` } },
};

const old = {
  'memory-export': `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; AGENT=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('agentName','Agent'))" 2>/dev/null); RESULT=$(curl -s -X POST -H "Authorization: Bearer $AUTH" -H "Content-Type: application/json" -d "{\\"filePath\\":\\".instar/MEMORY.md\\",\\"agentName\\":\\"$AGENT\\"}" http://localhost:\${INSTAR_PORT:-${port}}/semantic/export-memory 2>/dev/null); COUNT=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('entityCount',0))" 2>/dev/null || echo 0); EXCLUDED=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('excludedCount',0))" 2>/dev/null || echo 0); [ "$COUNT" -gt "0" ] && echo "Memory export: $COUNT entities written to MEMORY.md ($EXCLUDED excluded below threshold)." || echo "Memory export: no entities to export."`,
  'feedback-retry': `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; RESULT=$(curl -s -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/feedback/retry 2>/dev/null); COUNT=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('retried',0))" 2>/dev/null || echo 0); [ "$COUNT" -gt "0" ] && echo "Feedback retry: $COUNT item(s) forwarded." || echo "Feedback retry: nothing pending."`,
  'capability-audit': `AUTH="\${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"; REFRESH=$(curl -s -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capability-map/refresh 2>/dev/null); DRIFT=$(curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/capability-map/drift 2>/dev/null); ADDED=$(echo "$DRIFT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('added',[])))" 2>/dev/null || echo 0); REMOVED=$(echo "$DRIFT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('removed',[])))" 2>/dev/null || echo 0); CHANGED=$(echo "$DRIFT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('changed',[])))" 2>/dev/null || echo 0); UNMAPPED=$(echo "$DRIFT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('unmapped',[])))" 2>/dev/null || echo 0); if [ "$ADDED" -gt "0" ] || [ "$REMOVED" -gt "0" ] || [ "$CHANGED" -gt "0" ] || [ "$UNMAPPED" -gt "0" ]; then echo "Capability drift detected: +$ADDED -$REMOVED ~$CHANGED ?$UNMAPPED"; echo "$DRIFT" | python3 -c "import sys,json; d=json.load(sys.stdin); [print(f'  + {c[\"id\"]}') for c in d.get('added',[])]; [print(f'  - {r[\"id\"]}') for r in d.get('removed',[])]; [print(f'  ~ {c[\"id\"]} ({c[\"field\"]})') for c in d.get('changed',[])]" 2>/dev/null; else echo "Capability audit: no drift detected."; fi`,
  'project-map-refresh': `RESULT=$(curl -s -X POST http://localhost:\${INSTAR_PORT:-${port}}/project-map/refresh -H "Authorization: Bearer $(python3 -c "import json; print(json.load(open('.instar/config.json')).get('authToken',''))" 2>/dev/null)" 2>/dev/null); echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'Project map refreshed: {d.get(\"totalFiles\",0)} files, {d.get(\"directories\",0)} dirs')" 2>/dev/null || echo "Project map refresh: done"`,
};
type Job = { slug: string; execute: { type: string; value: string } };
function command(slug: string) {
  return (getDefaultJobs(port) as Job[]).find(job => job.slug === slug)!.execute.value;
}

// Model a shell whose echo interprets backslashes, and a server that refuses a call without the token.
function run(slug: string, response: unknown, cwd = os.tmpdir()) {
  const script = `curl() { case "$*" in *"Authorization: Bearer fixture"*) printf '%s' "$RESPONSE";; *) return 22;; esac; }
echo() { printf '%b\\n' "$*"; }
${command(slug)}`;
  return spawnSync('/bin/sh', ['-c', script], {
    encoding: 'utf8', timeout: 10000, cwd,
    env: { PATH: process.env.PATH, INSTAR_AUTH_TOKEN: 'fixture', RESPONSE: JSON.stringify(response) },
  });
}

function runCapability(refresh: string, refreshStatus = 0) {
  const script = `curl() {
  printf '%s\\n' "$*" >&3
  case "$*" in
    *capability-map/refresh*) printf '%s' "$REFRESH"; return "$REFRESH_STATUS" ;;
    *capability-map/drift*) printf '%s' '{"added":[],"removed":[],"changed":[],"unmapped":[]}' ;;
  esac
}
exec 3>&2
${command('capability-audit')}`;
  return spawnSync('/bin/sh', ['-c', script], {
    encoding: 'utf8', timeout: 10000, cwd: os.tmpdir(),
    env: { PATH: process.env.PATH, INSTAR_AUTH_TOKEN: 'fixture', REFRESH: refresh, REFRESH_STATUS: String(refreshStatus) },
  });
}

describe('scheduled job reports', () => {
  it('reports the actual export even when markdown contains escaped lines and quotes', () => {
    const result = run('memory-export', { entityCount: 34, excludedCount: 7, markdown: 'First\n"second"\\last' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('34 entities written to MEMORY.md (7 excluded below threshold)');
  });

  it('recognizes a genuinely empty export and distinguishes a failed export', () => {
    expect(run('memory-export', { entityCount: 0, excludedCount: 0, skipped: true }).stdout).toContain('no entities');
    expect(run('memory-export', { entityCount: 0, excludedCount: 0, fallback: true }).status).not.toBe(0);
  });

  it('reports both project map counts', () => {
    const result = run('project-map-refresh', { refreshed: true, totalFiles: 235, directories: 16 });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('235 files, 16 dirs');
  });

  it.each([0, 2, 3])('reports %i actual forwards out of three attempts', succeeded => {
    const result = run('feedback-retry', { ok: true, retried: 3, succeeded });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`forwarded ${succeeded} of 3 attempted items`);
  });

  it('does not claim the queue is empty when no retry was attempted', () => {
    expect(run('feedback-retry', { ok: true, retried: 0, succeeded: 0 }).stdout)
      .toContain('No feedback retries were attempted');
  });

  it('refreshes the capability map with one POST and reports only completion', () => {
    const result = runCapability('{"status":"completed"}');
    expect(result.status).toBe(0);
    expect(result.stderr.trim().split('\n')).toEqual([expect.stringMatching(/-f\w* -X POST .*Bearer fixture.*capability-map\/refresh$/)]);
    expect(result.stdout).toBe('Capability map refreshed.\n');
  });

  it('fails on an HTTP error or empty refresh response', () => {
    expect(runCapability('{"status":"completed"}', 22).status).not.toBe(0);
    expect(runCapability('').status).not.toBe(0);
  });

  it.each(['invalid', 'null', '{"status":"queued"}'])('rejects an unconfirmed refresh (%s)', body => {
    const result = runCapability(body);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
  });

  it('describes a six-hour refresh in the job and both maintenance prompts', () => {
    const jobs = getDefaultJobs(port) as Job[];
    expect(jobs.find(job => job.slug === 'capability-audit')).toMatchObject({
      name: 'Capability Map Refresh', description: 'Refresh the list of available abilities.', schedule: '0 */6 * * *',
    });
    const template = fs.readFileSync('src/scaffold/templates/jobs/instar/overseer-maintenance.md', 'utf8');
    for (const prompt of [template, command('overseer-maintenance')]) {
      expect(prompt).toContain('For capability-audit, check only whether the refresh completed.');
      expect(prompt).toContain('Is project-map-refresh keeping the map accurate? How often does it find drift?');
    }
  });

  it.each(['memory-export', 'project-map-refresh'])('%s signs in when the config only holds a placeholder for the token', slug => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'job-token-'));
    try {
      fs.mkdirSync(path.join(root, '.instar'));
      fs.writeFileSync(path.join(root, '.instar', 'config.json'), JSON.stringify({ authToken: { secret: true } }));
      const result = run(slug, { entityCount: 1, excludedCount: 0, totalFiles: 1, directories: 1 }, root);
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/1 (entities|files)/);
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/job-script-reports.test.ts' });
    }
  });

  it.each(Object.keys(old))('%s fails on an error response', slug => {
    expect(run(slug, { error: 'unavailable' }).status).not.toBe(0);
  });

  it.each([true, false])('migrates the maintenance prompt with a previous user copy (%s)', saved => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'maintenance-update-'));
    try {
      const stateDir = path.join(root, '.instar');
      fs.mkdirSync(stateDir);
      const slug = 'overseer-maintenance';
      const file = path.join(stateDir, 'jobs.json');
      const copy = path.join(stateDir, 'jobs', 'user', slug + '.md');
      const prior = { ...(getDefaultJobs(port) as Job[]).find(job => job.slug === slug)!, ...shipped[slug] };
      fs.writeFileSync(file, JSON.stringify([prior]));
      const migrator = new PostUpdateMigrator({ projectDir: root, stateDir, port, hasTelegram: false, projectName: 'test' });
      const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
      const steps = migrator as unknown as {
        migrateBuiltinJobs(r: typeof result): void;
        migrateLegacyDefaultJobs(r: typeof result): void;
        autoMigrateLegacyJobsJson(r: typeof result): void;
      };
      steps.migrateBuiltinJobs(result);
      if (saved) steps.autoMigrateLegacyJobsJson(result);
      const before = saved ? fs.readFileSync(copy) : undefined;
      result.upgraded.length = 0;
      steps.migrateLegacyDefaultJobs(result);
      steps.autoMigrateLegacyJobsJson(result);
      expect(result.errors).toEqual([]);
      expect(fs.existsSync(path.join(stateDir, 'jobs', '.migration-abandoned.json'))).toBe(false);
      expect(result.upgraded.some(line => line.includes('Invariants verified'))).toBe(true);
      const job = (JSON.parse(fs.readFileSync(file, 'utf8')) as Job[]).find(j => j.slug === slug)!;
      if (before) {
        expect(fs.readFileSync(copy)).toEqual(before);
        expect(job.execute).toEqual(prior.execute);
      } else {
        expect(job.execute.value).toContain('For capability-audit, check only whether the refresh completed.');
      }
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/job-script-reports.test.ts' });
    }
  });

  it('upgrades only exact shipped scripts for this port once, keeping schedules and switches', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'job-report-'));
    try {
      const file = path.join(root, 'jobs.json');
      const migrator = new PostUpdateMigrator({ projectDir: root, stateDir: root, port, hasTelegram: false, projectName: 'test' });
      const update = () => {
        const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
        (migrator as unknown as { migrateLegacyDefaultJobs(r: typeof result): void }).migrateLegacyDefaultJobs(result);
        expect(result.errors).toEqual([]);
        return JSON.parse(fs.readFileSync(file, 'utf8')) as Job[];
      };
      for (const [slug, prior] of Object.entries(shipped)) {
        const job = { slug, ...prior, enabled: false, schedule: '7 1 * * *' };
        const next = (getDefaultJobs(port) as Array<Job & { name: string; description: string }>).find(j => j.slug === slug)!;
        fs.writeFileSync(file, JSON.stringify([job]));
        expect(next.execute.value).not.toBe(prior.execute.value);
        expect(update()[0]).toMatchObject({ ...job, name: next.name, description: next.description, execute: next.execute });
        const before = fs.readFileSync(file, 'utf8');
        update();
        expect(fs.readFileSync(file, 'utf8')).toBe(before);
        const custom = { ...job, execute: { ...job.execute, value: job.execute.value + ' # mine' } };
        fs.writeFileSync(file, JSON.stringify([custom]));
        expect(update()[0]).toEqual(custom);
        const named = { ...job, enabled: true, name: 'My job', description: 'My notes' };
        fs.writeFileSync(file, JSON.stringify([named]));
        expect(update()[0]).toEqual({ ...named, execute: next.execute });
      }
      for (const [slug, value] of Object.entries(old)) {
        const job = { slug, schedule: '7 1 * * *', enabled: false, execute: { type: 'script', value } };
        fs.writeFileSync(file, JSON.stringify([job]));
        expect(command(slug)).not.toBe(value);
        expect(update()[0]).toMatchObject({ ...job, execute: { type: 'script', value: command(slug) } });
        const before = fs.readFileSync(file, 'utf8');
        update();
        expect(fs.readFileSync(file, 'utf8')).toBe(before);
        for (const custom of [value + ' # mine', value.replace('4321', '9876')]) {
          fs.writeFileSync(file, JSON.stringify([{ ...job, execute: { type: 'script', value: custom } }]));
          expect(update()[0].execute.value).toBe(custom);
        }
      }
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/job-script-reports.test.ts' });
    }
  });
});
