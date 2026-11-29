// safe-fs-allow: test file — tmpdir cleanup only.
/**
 * telegram-topic-context.sh — SESSION CLOCK query injection (Step 2 wiring integrity).
 *
 * The generated UserPromptSubmit hook must, after resolving PORT + AUTH_TOKEN +
 * TOPIC_ID, call emit-session-clock.sh in query mode so the clock surfaces on the
 * user's own turns too. Critically, the generated bash must be SYNTACTICALLY VALID
 * (a `\$` escaping slip in the TS template would brick the hook) — asserted via
 * `bash -n`. Spec: docs/specs/ROBUST-SESSION-TIME-AWARENESS-SPEC.md (Component 2).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let tmp: string;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ttc-clock-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/telegram-topic-context-session-clock.test.ts:cleanup' }); });

function genHook(): string {
  const m = new PostUpdateMigrator({ projectDir: tmp, stateDir: path.join(tmp, '.instar'), port: 4042, hasTelegram: true, projectName: 't' });
  return (m as unknown as { getTelegramTopicContextHook(): string }).getTelegramTopicContextHook();
}

describe('telegram-topic-context.sh — session-clock query injection', () => {
  it('the generated hook calls emit-session-clock.sh in query mode with PORT + AUTH + TOPIC + AGENT', () => {
    const hook = genHook();
    expect(hook).toContain('emit-session-clock.sh');
    expect(hook).toContain('query');
    // the call passes the resolved vars (literal in the generated bash)
    expect(hook).toMatch(/emit-session-clock\.sh"\s+query\s+"\$TOPIC_ID"\s+"\$PORT"\s+"\$AUTH_TOKEN"\s+"\$AGENT_ID"/);
    expect(hook).toContain('X-Instar-AgentId: ${AGENT_ID}');
    // still emits the absolute CURRENT TIME block (unchanged)
    expect(hook).toContain('CURRENT TIME');
  });

  it('reports a wrapped user turn for its own live fold and blocks a stale handoff', () => {
    const hookPath = path.join(tmp, 'ttc.sh');
    const state = path.join(tmp, '.instar');
    const markers = path.join(state, 'state', 'context-layers', '_fold-markers');
    const marker = path.join(markers, 'live.json');
    const receipt = path.join(tmp, 'receipt');
    fs.mkdirSync(markers, { recursive: true });
    fs.writeFileSync(hookPath, genHook());
    fs.writeFileSync(path.join(state, 'config.json'), JSON.stringify({ port: 4042 }));
    fs.writeFileSync(marker, JSON.stringify({ foldId: 'F', topicKey: '42', foregroundProof: '0'.repeat(48) }));
    fs.writeFileSync(path.join(tmp, 'curl'), '#!/bin/bash\ncat > "$TEST_FOLD_RECEIPT"\n', { mode: 0o755 });
    const run = (prompt: string) => spawnSync('bash', [hookPath], {
      encoding: 'utf8',
      input: JSON.stringify({ prompt, session_id: 'native' }),
      env: {
        ...process.env, PATH: tmp + ':' + process.env.PATH, CLAUDE_PROJECT_DIR: tmp,
        INSTAR_AGENT_HOME: tmp, INSTAR_FRAMEWORK: 'claude-code', INSTAR_SESSION_ID: 'live',
        INSTAR_AUTH_TOKEN: 'fixture', TEST_FOLD_RECEIPT: receipt,
      },
    });
    const handoff = '[internal: context-budget handoff request, fold F, request F-r1; fixture]';
    expect(run(handoff).stdout).toBe('');
    expect(run('[telegram:99] other topic').stdout).toBe('');
    expect(fs.existsSync(receipt)).toBe(false);
    expect(run('\n\n<pasted_content id="1">\n[telegram:42] next turn\n</pasted_content id="1">\n').status).toBe(0);
    expect(JSON.parse(fs.readFileSync(receipt, 'utf8'))).toEqual({ event: 'ForegroundFoldPrompt', session_id: 'native', foregroundProof: '0'.repeat(48) });
    SafeFsExecutor.safeRmSync(marker, { operation: 'test: clear fold marker' });
    expect(JSON.parse(run('\n\n<pasted_content id="e190">\n' + handoff + '\n</pasted_content id="e190">\n').stdout)).toMatchObject({ decision: 'block' });
  });

  it('the generated hook is syntactically valid bash (guards against a template-escaping slip)', () => {
    const hookPath = path.join(tmp, 'ttc.sh');
    fs.writeFileSync(hookPath, genHook());
    const check = spawnSync('bash', ['-n', hookPath], { encoding: 'utf-8' });
    expect(check.stderr || '').toBe('');
    expect(check.status).toBe(0);
  });
});
