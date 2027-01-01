/**
 * reaper-open-work-revival-cmt2813 "Agent text" + wiring pins: the old
 * emergency-stop / revival-queue lines are rewritten in CLAUDE.md, AGENTS.md
 * and GEMINI.md by a content-sniffed migrator step that runs after the shadow
 * mirror and keeps both sniff phrases (so the older append-if-missing steps
 * never re-append the old paragraphs); idempotent over two runs. Plus source
 * pins for the D3 server wiring.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RESUME_QUEUE_TOPIC_STOP_REWRITES } from '../../src/core/resumeQueueTopicStopText.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const src = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', 'src', rel), 'utf-8');

let projectDir: string;
beforeEach(() => {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-revival-text-'));
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/reaper-open-work-revival-agent-text.test.ts' });
});

function migrator(): PostUpdateMigrator {
  return new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
}
function runStep(m: PostUpdateMigrator): MigrationResult {
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateResumeQueueTopicStopText(r: MigrationResult): void }).migrateResumeQueueTopicStopText(r);
  return r;
}
function runClaudeMdSteps(m: PostUpdateMigrator): MigrationResult {
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(r);
  return r;
}

describe('agent text rewrite (reaper-open-work-revival-cmt2813)', () => {
  const oldBody = RESUME_QUEUE_TOPIC_STOP_REWRITES.map(([o]) => o).join('\n\n');

  it('every new text keeps the sniff phrases its old text carried, and no new text still says a stop pauses the whole queue', () => {
    for (const [o, n] of RESUME_QUEUE_TOPIC_STOP_REWRITES) {
      if (o.includes('autoResumeStalePause')) expect(n).toContain('autoResumeStalePause');
      if (o.includes('autoHealStaleHostLock')) expect(n).toContain('autoHealStaleHostLock');
      expect(n).not.toContain(o);
      expect(n).not.toMatch(/Emergency stops (pause|PAUSE) the queue|halt operations immediately/);
    }
  });

  it('rewrites CLAUDE.md, AGENTS.md and GEMINI.md copies holding the old text, and is idempotent over two runs', () => {
    for (const name of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) {
      fs.writeFileSync(path.join(projectDir, name), `# ${name}\n\n${oldBody}\n`);
    }
    const first = runStep(migrator());
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toHaveLength(3);
    const after = Object.fromEntries(['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'].map((n) => [n, fs.readFileSync(path.join(projectDir, n), 'utf-8')]));
    for (const text of Object.values(after)) {
      for (const [o, n] of RESUME_QUEUE_TOPIC_STOP_REWRITES) {
        expect(text).not.toContain(o);
        expect(text).toContain(n);
      }
    }
    const second = runStep(migrator());
    expect(second.upgraded).toEqual([]);
    for (const [n, text] of Object.entries(after)) {
      expect(fs.readFileSync(path.join(projectDir, n), 'utf-8')).toBe(text);
    }
  });

  it('the older sniff steps do not re-append the old paragraphs after the rewrite (two full runs)', () => {
    // A real agent's file holds one version of each paragraph, so seed one old
    // version per distinct new text (two old versions map to the same new one).
    const seen = new Set<string>();
    const oneEach = RESUME_QUEUE_TOPIC_STOP_REWRITES.filter(([, n]) => (seen.has(n) ? false : (seen.add(n), true))).map(([o]) => o).join('\n\n');
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), `# CLAUDE.md\n\n/sessions/resume-queue\n\n${oneEach}\n`);
    for (let i = 0; i < 2; i++) {
      runClaudeMdSteps(migrator());
      runStep(migrator());
    }
    const text = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8');
    for (const [o] of RESUME_QUEUE_TOPIC_STOP_REWRITES) expect(text).not.toContain(o);
    expect(text.match(/autonomous-run-outlives-session\)\.\*\*/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it('a file with none of the old strings is left untouched', () => {
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n\nnothing to see\n');
    const r = runStep(migrator());
    expect(r.upgraded).toEqual([]);
    expect(fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8')).toBe('# CLAUDE.md\n\nnothing to see\n');
  });

  it('the step runs after the shadow mirror in migrate()', () => {
    const s = src('core/PostUpdateMigrator.ts');
    const mirror = s.indexOf('this.migrateFrameworkShadowCapabilities(result);');
    const step = s.indexOf('this.migrateResumeQueueTopicStopText(result);');
    const claudeMd = s.indexOf('this.migrateClaudeMd(result);');
    expect(mirror).toBeGreaterThan(claudeMd);
    expect(step).toBeGreaterThan(mirror);
  });

  it('templates, the migrator and the capability index no longer say "stop everything" means stop-all', () => {
    for (const rel of ['scaffold/templates.ts', 'core/PostUpdateMigrator.ts', 'server/CapabilityIndex.ts']) {
      expect(src(rel), rel).not.toContain('"stop everything" → POST /autonomous/stop-all.');
    }
    expect(src('scaffold/templates.ts')).not.toContain('Emergency stops pause the queue');
    expect(src('server/CapabilityIndex.ts')).toContain('caught by the sentinel first and ends only that conversation');
  });

  it('the awareness entry exists and covers both points', () => {
    const entry = src('data/awareness/resume-queue-topic-stop.md');
    expect(entry).toMatch(/^---\ntitle: /);
    expect(entry).toContain('ends only the conversation it was sent in');
    expect(entry).toContain('retries by itself');
    expect(entry).toContain('Before anyone deletes the lock by hand');
  });
});

describe('D3 server wiring pins', () => {
  const server = () => src('commands/server.ts');

  it('the shared operator-stop check is assigned before the queue-enabled check and reads the stop-all time', () => {
    const s = server();
    const assign = s.indexOf('_sharedOperatorStopSince = sharedOperatorStopSince;');
    const enabled = s.indexOf('if (rqCfg.enabled ?? true) {');
    expect(assign).toBeGreaterThan(0);
    expect(assign).toBeLessThan(enabled);
    expect(s).toMatch(/return Math\.max\(perTopic, globalOperatorStopAt, stopAllOperatorStopAt, flagAt\)/);
    // An unreadable start time counts as 0, so any recorded stop holds.
    expect(s).toMatch(/flagAt\) > since;|processStopAt\(topicId\) > \(Date\.parse\(sinceIso\) \|\| 0\);/);
  });

  it('the reconciler\'s future-run stop check reads the in-memory stop-all time', () => {
    expect(server()).toContain('(operatorStopsByTopic.get(topicId) ?? 0) > 0 || globalOperatorStopAt > 0 || stopAllOperatorStopAt > 0');
  });

  it('a disabled queue is still offered reaps (the disabled trace), and the reap reconcile runs at boot only', () => {
    const s = server();
    expect(s).not.toContain('if (resumeQueue && !resumeQueue.isDisabled()) {');
    expect(s).toMatch(/if \(queueStarted\) \{\n\s+const reconcileTimer = setTimeout/);
  });

  it('the drainer is always built and the late steps are closed at shutdown', () => {
    const s = server();
    expect(s).not.toMatch(/if \(!queueStarted\) \{\n\s+console\.log\([^\n]*\n\s+\} else \{/);
    expect(s).toContain("lateInit: {\n              run: () => resumeQueueLateInit?.run(),");
    expect(s).toContain('if (queueStarted) await resumeQueueLateInit.runAll();');
    const shutdown = s.indexOf('const shutdown = async () => {');
    expect(s.indexOf('resumeQueueLateInit?.close();', shutdown)).toBeGreaterThan(shutdown);
  });

  it('AgentServer reads the reconciler through a getter and passes the stop-all recorder', () => {
    const a = src('server/AgentServer.ts');
    expect(a).toContain('get autonomousLivenessReconciler() {');
    expect(a).toContain('stopAllRecorder: options.stopAllRecorder ?? null,');
    expect(server()).toContain('getAutonomousLivenessReconciler: () => autonomousLivenessReconciler');
    expect(server()).toContain('stopAllRecorder: recordStopAll');
  });

  it('the Chief of Staff hold uses the queue\'s own rule (queued/starting, fresh read while disabled)', () => {
    expect(server()).toContain('resumeQueue?.chiefOfStaffHolds(t) ?? false');
  });

  it('ResumeQueue keeps calling fs through the default import (tests spy on it) and uses SafeFsExecutor for unlinks', () => {
    const q = src('monitoring/ResumeQueue.ts');
    expect(q).toContain("import fs from 'node:fs';");
    expect(q).not.toMatch(/fs\.unlinkSync\(/);
    expect(q).toContain("SafeFsExecutor.safeUnlinkSync(this.lockPath, { operation: 'ResumeQueue.stop lock release' });");
  });
});
