// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * The reflection-trigger activity digest is RUN here, not string-matched.
 *
 * Two silent failures motivated this: a machine without `jq` produced an empty
 * digest, and the getDefaultJobs() copy lost its backslashes inside a JS template
 * literal, so its jq program did not compile even where jq was installed. Both read
 * as "nothing happened". These tests execute both shipped copies with no jq on PATH.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { getDefaultJobs } from '../../src/commands/init.js';
import { installBuiltinJobs } from '../../src/scheduler/InstallBuiltinJobs.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const TEMPLATE = path.resolve(__dirname, '../../src/scaffold/templates/jobs/instar/reflection-trigger.md');
type Job = { slug: string; execute: { value: string } };
const canonical = (getDefaultJobs(4042) as Job[]).find(j => j.slug === 'reflection-trigger')!.execute.value;
const digest = (body: string) =>
  body.slice(body.indexOf('# Read '), body.indexOf('echo "=== YOUR TASK'));

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'reflection-digest-test.cleanup' });
});

function run(body: string, log: string | null, tools = ['tail', 'python3', 'head', 'ls'], previous?: string, hour = '00'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reflection-digest-'));
  dirs.push(dir);
  for (const tool of tools) {
    const real = tool === 'python3'
      ? execFileSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim()
      : execFileSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim();
    fs.symlinkSync(real, path.join(dir, tool));
  }
  const logs = path.join(dir, '.instar', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  if (previous) fs.writeFileSync(path.join(logs, 'activity-2026-01-31.jsonl'), previous);
  const file = path.join(logs, 'activity-2026-02-01.jsonl');
  if (log !== null) {
    fs.writeFileSync(file, log);
    fs.utimesSync(file, 2_000_000_000, 2_000_000_000);
  }
  const script = digest(body).replace('datetime.now(timezone.utc)', `datetime(2026, 2, 1, ${Number(hour)}, 5, tzinfo=timezone.utc)`);
  return spawnSync('/bin/bash', ['-c', script], {
    cwd: dir, env: { PATH: dir, TZ: 'America/Los_Angeles' }, encoding: 'utf8',
  }).stdout;
}

describe.each([
  ['getDefaultJobs() (canonical)', canonical],
  ['shipped markdown template', fs.readFileSync(TEMPLATE, 'utf8')],
])('reflection-trigger activity digest — %s', (_name, body) => {
  it('extracts activity with no jq on PATH, and survives malformed lines', () => {
    const out = run(body, [
      '{"timestamp":"2026-02-01T00:01:00Z","type":"session_complete","summary":"did é it"}',
      'not json', '[1]', '"str"',
      '{"timestamp":"2026-02-01T00:02:00Z","type":"job_triggered","summary":"noise"}',
      '{"timestamp":"2026-02-01T00:03:00Z","type":"job_x","metadata":{"slug":"my-slug"}}',
    ].join('\n') + '\n');
    expect(out).toContain('2026-02-01T00:01:00Z [session_complete] did é it');
    expect(out).toContain('2026-02-01T00:03:00Z [job_x] my-slug');
    expect(out).not.toContain('2026-02-01T00:02:00Z [job_triggered]');
    expect(out).toContain('1 job_triggered');
    expect(out).not.toContain('WARNING');
  });

  it('includes yesterday inside the window once, before today, and excludes older work', () => {
    const yesterday = [
      '{"timestamp":"2026-01-31T20:04:59Z","type":"too-old"}',
      '{"timestamp":"2026-01-31T20:05:00Z","type":"before-midnight"}',
    ].join('\n');
    const out = run(body, '{"timestamp":"2026-02-01T00:03:00Z","type":"today"}', undefined, yesterday);
    expect(out).toContain('[before-midnight]');
    expect(out.indexOf('[before-midnight]')).toBeLessThan(out.indexOf('[today]'));
    expect(out).toContain('1 before-midnight');
    expect(out).not.toContain('too-old');
  });

  it('keeps one combined 500-line sample and the 100 significant event limit', () => {
    const yesterday = '{"timestamp":"2026-01-31T23:59:00Z","type":"previous"}\n'.repeat(500);
    const out = run(body, '{"timestamp":"2026-02-01T00:00:00Z","type":"today"}\n'.repeat(23), undefined, yesterday);
    expect(out).toContain('477 previous');
    expect(out).toContain('23 today');
    expect(out.match(/\[previous\]/g)).toHaveLength(77);
  });

  it('reads a single UTC day only once', () => {
    const out = run(body, '{"timestamp":"2026-02-01T11:30:00Z","type":"today"}', undefined, undefined, '12');
    expect(out.match(/\[today\]/g)).toHaveLength(1);
    expect(out).toContain('1 today');
  });

  it('warns instead of looking quiet when no event can be read', () => {
    expect(run(body, 'garbage\n')).toContain('WARNING');
    expect(run(body, null)).toContain('WARNING');
  });

  it('warns when the extractor itself is missing', () => {
    expect(run(body, '{"type":"x"}\n', ['tail'])).toContain('WARNING');
  });
});

it('both copies ship the same digest', () => {
  const template = fs.readFileSync(TEMPLATE, 'utf8');
  expect(digest(canonical)).toBe(digest(template));
});

it('updates only the shipped legacy reflection prompt for this port, exactly once', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reflection-update-'));
  dirs.push(root);
  const file = path.join(root, 'jobs.json');
  const old = canonical.slice(0, canonical.indexOf('# Read ')) + `# Read recent activity logs to understand what happened in last 4 hours
RECENT_LOGS=$(ls -t .instar/logs/activity-*.jsonl 2>/dev/null | head -1)
if [ -z "$RECENT_LOGS" ]; then
  RECENT_LOGS=".instar/logs/activity-$(date +%Y-%m-%d).jsonl"
fi

# Extract recent session activity and key events (filter out noise, keep significant events)
echo "=== RECENT ACTIVITY (Last 4 Hours) ==="
tail -500 "$RECENT_LOGS" 2>/dev/null | python3 -c '
import sys, json, collections
noise, events = ("job_triggered", "job_gate_skip", "job_skipped"), []
for line in sys.stdin.buffer:
    try: events.append(dict(json.loads(line.decode("utf-8", "replace"))))
    except (ValueError, TypeError): pass
` +
    canonical.slice(canonical.indexOf('for e in [e for e in events')).replace('if not parsed:', 'if not events:')
      .replace(/echo "1\. Add the insight[^\n]*/, () => 'echo "1. Update .instar/MEMORY.md with the insight (append to the file)"');
  const migrator = new PostUpdateMigrator({ projectDir: root, stateDir: root, port: 4042, hasTelegram: false, projectName: 'test' });
  // The template literal in the jq version consumed the backslashes before parentheses.
  const jq = old.slice(0, old.indexOf('tail -500')) + `tail -500 "$RECENT_LOGS" 2>/dev/null | jq -r 'select(.type | IN("job_triggered","job_gate_skip","job_skipped") | not) | "(.timestamp) [(.type)] (.summary // .metadata.slug // "")"' | tail -100
echo "--- volume summary (noise types excluded above) ---"
tail -500 "$RECENT_LOGS" 2>/dev/null | jq -r '.type' 2>/dev/null | sort | uniq -c | sort -rn
` + old.slice(old.indexOf('\necho ""\necho "=== YOUR TASK'));
  for (const value of [old, jq, jq + ' # custom', old + ' # custom', old.replace('4042', '9876')]) {
    const job = { slug: 'reflection-trigger', schedule: '5 0 * * *', enabled: false, execute: { type: 'prompt', value } };
    fs.writeFileSync(file, JSON.stringify([job]));
    for (let i = 0; i < 2; i++) {
      const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
      migrator['migrateLegacyDefaultJobs'](result);
      expect(result.errors).toEqual([]);
      expect(JSON.parse(fs.readFileSync(file, 'utf8'))[0]).toEqual({
        ...job, execute: { type: 'prompt', value: value === old || value === jq ? canonical : value },
      });
    }
  }
  expect(old).not.toBe(canonical);
});

it.each([
  ['insight-harvest', /Add patterns worth preserving[^\n]*/, 'Also update MEMORY.md with any patterns worth preserving long-term.'],
  ['reflection-trigger', /echo "1\. Add the insight[^\n]*/, 'echo "1. Update .instar/MEMORY.md with the insight (append to the file)"'],
])('%s names the part of MEMORY.md an export keeps, on fresh and on installed agents', (slug, line, before) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-place-'));
  dirs.push(root);
  const now = (getDefaultJobs(4042) as Job[]).find(j => j.slug === slug)!.execute.value;
  const install = () => installBuiltinJobs({ agentStateDir: root, packageRoot: path.resolve(__dirname, '../..'), port: 4042 });
  expect(install().errors).toEqual([]);
  const installed = path.join(root, 'jobs', 'instar', `${slug}.md`);
  const shipped = fs.readFileSync(installed, 'utf8');
  for (const text of [now, shipped]) {
    const place = text.match(line)?.[0] ?? '';
    expect(place).toMatch(/at the end of \.instar\/MEMORY\.md, below the line that begins with Auto-generated from SemanticMemory/);
    expect(place).toContain('Never write above that line');
  }

  fs.writeFileSync(installed, shipped.replace(line, () => before));
  expect(install().errors).toEqual([]);
  expect(fs.readFileSync(installed, 'utf8')).toBe(shipped);

  const file = path.join(root, 'jobs.json');
  const old = now.replace(line, () => before);
  const migrator = new PostUpdateMigrator({ projectDir: root, stateDir: root, port: 4042, hasTelegram: false, projectName: 'test' });
  for (const [value, wanted] of [[old, now], [old + ' # custom', old + ' # custom']]) {
    fs.writeFileSync(file, JSON.stringify([{ slug, enabled: false, execute: { type: 'prompt', value } }]));
    for (let i = 0; i < 2; i++) {
      const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
      migrator['migrateLegacyDefaultJobs'](result);
      expect(result.errors).toEqual([]);
      expect(JSON.parse(fs.readFileSync(file, 'utf8'))[0]).toEqual({ slug, enabled: false, execute: { type: 'prompt', value: wanted } });
    }
  }
});
