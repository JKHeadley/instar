import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PostUpdateMigrator, SCRIPT_JOBS_CLAUDEMD_MARKER, JOB_RESULT_SUPERVISION_CLAUDEMD_MARKER } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

type Result = { upgraded: string[]; skipped: string[]; errors: string[] };
const dirs: string[] = [];

function migrate(projectDir: string): Result {
  const result: Result = { upgraded: [], skipped: [], errors: [] };
  const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'echo' });
  (migrator as unknown as { migrateClaudeMd(value: Result): void }).migrateClaudeMd(result);
  return result;
}

describe('Scheduled jobs run as scripts — agent awareness', () => {
  afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-scriptJobs.test.ts' }); });

  it('generateClaudeMd carries the section with the read surfaces', () => {
    const fresh = generateClaudeMd('instar', 'Echo', 4042, true);
    expect(fresh).toContain('GET /evolution/actions/work-list');
    expect(fresh).toContain(SCRIPT_JOBS_CLAUDEMD_MARKER);
    expect(fresh).toContain('http://localhost:4042/jobs/triage');
    expect(fresh).toContain('http://localhost:4042/jobs/cost?sinceDays=7');
    expect(fresh).toContain('`runner`, `lockTrust`, `tokens`, `triage`');
    expect(fresh).toContain('When health-check runs as a script');
    expect(fresh).toContain('Correction-class-review-backstop remains a session because its endpoint can call an LLM');
    expect(fresh).toContain('the new daily script-job-supervisor is inactive');
    expect(fresh.split(SCRIPT_JOBS_CLAUDEMD_MARKER)).toHaveLength(2);
    expect(fresh).toContain(JOB_RESULT_SUPERVISION_CLAUDEMD_MARKER);
    expect(fresh).toContain('A bare OK or skipped line cannot be closed as safe without independent evidence');
    expect(fresh).toContain('A separate idle effect proof can grade a routine Jev verdict correct');
  });

  it('migrateClaudeMd adds it once (content-sniffed, idempotent)', () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-jobs-awareness-'));
    dirs.push(projectDir);
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Existing agent\n');
    const first = migrate(projectDir);
    expect(first.upgraded).toContain('CLAUDE.md: added Scheduled jobs run as scripts section');
    const migrated = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf8');
    expect(migrated).toContain('GET /evolution/actions/work-list');
    expect(migrated).toContain('http://localhost:4042/jobs/triage');
    const second = migrate(projectDir);
    expect(second.upgraded).not.toContain('CLAUDE.md: added Scheduled jobs run as scripts section');
    expect(second.skipped).toContain('CLAUDE.md: Scheduled jobs run as scripts section already present');
    const after = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf8');
    expect(after.split(SCRIPT_JOBS_CLAUDEMD_MARKER)).toHaveLength(2);
    expect(after.split(JOB_RESULT_SUPERVISION_CLAUDEMD_MARKER)).toHaveLength(2);
  });

  it('corrects the older outage-sampling wording on an existing agent', () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-supervision-awareness-'));
    dirs.push(projectDir);
    const old = '- **After their audit gate opens**, the triage jobs (health-check, commitment-checkin-reminder, the three feedback-factory jobs) can use Jev to check whether a non-routine result needs a real session. An uncertain answer requests a bounded investigator session; only during a Jev outage does Luna or Haiku sample routine results. Until benchmark and outcome-audit coverage is verified, those jobs stay on their existing session path and the model-backed daily review is inactive. Active scripts still get a daily must-fail canary.';
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), `# Existing agent\n${SCRIPT_JOBS_CLAUDEMD_MARKER}\n${old}\n`);
    const first = migrate(projectDir);
    expect(first.upgraded).toContain('CLAUDE.md: corrected script result supervision wording');
    const after = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf8');
    expect(after).toContain('Only during a Jev outage may benchmarked Haiku or Luna replace Jev');
    expect(after).not.toContain('sample routine results');
    expect(migrate(projectDir).upgraded).not.toContain('CLAUDE.md: corrected script result supervision wording');
  });

  it('adds idle proof guidance once to an existing supervision section', () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-idle-proof-awareness-'));
    dirs.push(projectDir);
    const old = generateClaudeMd('instar', 'Echo', 4042, true)
      .replace(/For the llm-decision-grading job, a server receipt confirms[^\n]+\n\n/, '');
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), old);
    expect(migrate(projectDir).upgraded).toContain('CLAUDE.md: added grading-job idle proof guidance');
    const after = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf8');
    expect(after).toContain('A separate idle effect proof can grade a routine Jev verdict correct');
    expect(migrate(projectDir).upgraded).not.toContain('CLAUDE.md: added grading-job idle proof guidance');
  });

  it('tells an existing agent once how a script job of its own reports a skip', () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-own-skip-awareness-'));
    dirs.push(projectDir);
    const fresh = generateClaudeMd('instar', 'Echo', 4042, true);
    expect(fresh).toContain('`JOB_RESULT skipped <reason>`');
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), fresh.replace(/- \*\*A script job of your own\*\*[^\n]+\n/, ''));
    expect(migrate(projectDir).upgraded).toContain('CLAUDE.md: added how a script job of your own reports a skip');
    const after = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf8');
    expect(after.split('- **A script job of your own**')).toHaveLength(2);
    expect(migrate(projectDir).upgraded).not.toContain('CLAUDE.md: added how a script job of your own reports a skip');
  });

  it('upgrades only the unchanged legacy job and replaces only its original dated gate', () => {
    const previous = {
      "slug": "evolution-overdue-check",
      "enabled": false,
      "schedule": "13 7 * * *",
      "gate": "curl -sf -H \"Authorization: Bearer $INSTAR_AUTH_TOKEN\" -H \"X-Instar-AgentId: $INSTAR_AGENT_ID\" http://localhost:${INSTAR_PORT:-42601}/evolution/actions/overdue 2>/dev/null | python3 -c \"import sys,json; d=json.load(sys.stdin); exit(0 if len(d.get('overdue',[])) > 0 else 1)\"",
      "execute": {
        "type": "prompt",
        "value": "AUTH=\"${INSTAR_AUTH_TOKEN:-$(python3 -c \"import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')\" 2>/dev/null)}\"\nAGENT_ID=\"${INSTAR_AGENT_ID:-$(python3 -c \"import json; print(json.load(open('.instar/config.json')).get('projectName',''))\" 2>/dev/null)}\"\nPORT=\"${INSTAR_PORT:-42601}\"\n\nReport only. Do not complete, cancel or edit any action, and do not message the user: this job keeps ONE dashboard row current, and the agent works the actions themselves in its normal sessions.\n\nCheck for overdue actions: curl -s -H \"Authorization: Bearer $AUTH\" -H \"X-Instar-AgentId: $AGENT_ID\" http://localhost:$PORT/evolution/actions/overdue\n\nAlso count pending actions (curl -s -H \"Authorization: Bearer $AUTH\" -H \"X-Instar-AgentId: $AGENT_ID\" \"http://localhost:$PORT/evolution/actions?status=pending\") that have been pending more than 48 hours without a due date — these are forgotten commitments.\n\nAttention row (one per condition, never per run): if anything is overdue, raise or refresh the single item with id \"evolution-overdue\". Write the body in exactly this shape and nothing else: \"<count> overdue, <stale> pending over 48h\". The source is this job's name, never \"agent\": a scheduled job's row stays on the dashboard and is held back from the user's Attention topic.\ncurl -s -X POST -H \"Authorization: Bearer $AUTH\" -H \"X-Instar-AgentId: $AGENT_ID\" http://localhost:$PORT/attention -H 'Content-Type: application/json' -d '{\"id\":\"evolution-overdue\",\"conditionKey\":\"evolution-overdue\",\"title\":\"Evolution actions are overdue\",\"body\":\"<count> overdue, <stale> pending over 48h\",\"priority\":\"medium\",\"source\":\"evolution-overdue-check\"}'\nWhen the overdue list is EMPTY, close that row instead: curl -s -X POST -H \"Authorization: Bearer $AUTH\" -H \"X-Instar-AgentId: $AGENT_ID\" http://localhost:$PORT/attention/clear -H 'Content-Type: application/json' -d '{\"conditionKey\":\"evolution-overdue\",\"resolution\":\"no evolution actions are overdue\"}'\n\nIf no overdue or stale items, exit silently (after the clear above)."
      }
    };
    for (const edit of ['none', 'gate', 'body', 'fork']) {
      const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'action-work-upgrade-'));
      dirs.push(projectDir);
      const stateDir = path.join(projectDir, '.instar');
      fs.mkdirSync(path.join(stateDir, 'jobs/user'), { recursive: true });
      const file = path.join(stateDir, 'jobs.json');
      const job = structuredClone(previous);
      if (edit === 'gate') job.gate = 'custom gate';
      if (edit === 'body') job.execute.value = 'custom work';
      if (edit === 'fork') fs.writeFileSync(path.join(stateDir, 'jobs/user', job.slug + '.md'), 'custom fork');
      fs.writeFileSync(file, JSON.stringify([job]));
      const migrator = new PostUpdateMigrator({ projectDir, stateDir, port: 42601, hasTelegram: false, projectName: 'example' });
      for (let pass = 0; pass < 2; pass++) {
        const result: Result = { upgraded: [], skipped: [], errors: [] };
        (migrator as unknown as { migrateLegacyDefaultJobs(value: Result): void }).migrateLegacyDefaultJobs(result);
        expect(result.errors).toEqual([]);
        const installed = JSON.parse(fs.readFileSync(file, 'utf8')).find((j: { slug: string }) => j.slug === job.slug);
        if (edit === 'body' || edit === 'fork') expect(installed).toEqual(job);
        else {
          expect(installed).toMatchObject({ enabled: false, schedule: job.schedule });
          if (edit === 'gate') expect(installed.gate).toBe('custom gate');
          else {
            expect(installed.gate).toContain('-X POST');
            expect(installed.gate).toContain('/evolution/actions/work-list');
            expect(installed.gate).toContain("d.get('count',0) > 0");
          }
          expect(installed.execute.value).toContain('/evolution/actions/work-list');
          expect(installed.execute.value).not.toContain('/attention');
        }
      }
    }
  });
});
