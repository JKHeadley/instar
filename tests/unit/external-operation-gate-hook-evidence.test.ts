// safe-fs-allow: test file — tmp dirs via mkdtemp/rm only.
/**
 * The generated External Operation Gate hook shows one informational evidence line
 * (docs/specs/access-evidence-observe.md §4) in each branch ONLY when the server's answer
 * carries `accessEvidence.freshCount > 0`. With no `accessEvidence` (or a zero count) every
 * branch prints exactly what it printed before the feature: the strings are pinned here.
 * The hook is rendered from PostUpdateMigrator and executed with a stubbed fetch.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/unit/external-operation-gate-hook-evidence.test.ts';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-hook-evidence-'));
const stateDir = path.join(dir, '.instar');
fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 4321 }));
fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# Echo\nI am Echo.');
const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4321, projectName: 'test', hasTelegram: false });
const hookPath = path.join(dir, 'gate-hook.mjs');
fs.writeFileSync(hookPath, migrator.getHookContent('external-operation-gate'));
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP }));

const DELETE_TOOL = 'mcp__acme__deleteRecord'; // delete, partially reversible: no grounding branch
const SEND_TOOL = 'mcp__acme__sendEmail'; // write, irreversible: the identity-grounding branch

function run(toolName: string, decision: Record<string, unknown>) {
  const bootstrap = `globalThis.fetch = async () => ({ json: async () => (${JSON.stringify(decision)}) });
    await import(${JSON.stringify(pathToFileURL(hookPath).href)});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', bootstrap], {
    input: JSON.stringify({ tool_name: toolName, tool_input: { id: 'r1' } }),
    encoding: 'utf8', timeout: 10_000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, INSTAR_AUTH_TOKEN: 't', INSTAR_SESSION_NAME: 'sess-1' },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const EVIDENCE = { service: 'acme', freshCount: 2, truncated: false, informational: true, records: [] };
const LINE = 'Recorded evidence for acme: 2 fresh; see GET /access-evidence?service=acme';

const BRANCHES: Array<{ name: string; tool: string; decision: Record<string, unknown>; channel: 'stdout' | 'stderr'; status: number }> = [
  { name: 'proceed', tool: DELETE_TOOL, decision: { action: 'proceed', reason: 'ok' }, channel: 'stdout', status: 0 },
  { name: 'show-plan', tool: DELETE_TOOL, decision: { action: 'show-plan', reason: 'plan', riskLevel: 'medium', plan: 'delete r1' }, channel: 'stdout', status: 0 },
  { name: 'suggest-alternative', tool: DELETE_TOOL, decision: { action: 'suggest-alternative', alternative: 'archive instead' }, channel: 'stdout', status: 0 },
  { name: 'identity-grounding', tool: SEND_TOOL, decision: { action: 'proceed', reason: 'ok' }, channel: 'stdout', status: 0 },
  { name: 'block', tool: DELETE_TOOL, decision: { action: 'block', reason: 'not permitted' }, channel: 'stderr', status: 2 },
  { name: 'ask', tool: DELETE_TOOL, decision: { action: 'ask', reason: 'waiting for the person' }, channel: 'stderr', status: 2 },
];

/** Today's exact output for each branch with no evidence. */
const BASELINE: Record<string, { stdout: string; stderr: string }> = {
  proceed: { stdout: '', stderr: '' },
  'show-plan': {
    stdout: JSON.stringify({ decision: 'approve', additionalContext: [
      '=== EXTERNAL OPERATION GATE: APPROVAL REQUIRED ===', 'Operation: deleteRecord on acme', 'Risk: medium', 'Plan: delete r1',
      'Show this plan to the user and get explicit approval before proceeding.', 'If the user has not approved this specific operation, DO NOT PROCEED.',
      '=== END GATE ===',
    ].join('\n') }),
    stderr: '',
  },
  'suggest-alternative': { stdout: JSON.stringify({ decision: 'approve', additionalContext: 'External Operation Gate suggests: archive instead' }), stderr: '' },
  block: { stdout: '', stderr: 'BLOCKED: External operation gate denied this action.\nReason: not permitted\nService: acme, Action: deleteRecord\n' },
  ask: { stdout: '', stderr: 'WAITING FOR APPROVAL: waiting for the person\nService: acme, Action: deleteRecord\n' },
};

describe('gate hook: the access-evidence line', () => {
  it.each(BRANCHES)('$name: no accessEvidence prints today\'s output exactly', ({ name, tool, decision, status }) => {
    const r = run(tool, decision);
    expect(r.status, r.stderr).toBe(status);
    expect(r.stdout + r.stderr).not.toContain('Recorded evidence');
    if (BASELINE[name]) {
      expect(r.stdout).toBe(BASELINE[name].stdout);
      expect(r.stderr).toBe(BASELINE[name].stderr);
    }
  });

  it.each(BRANCHES)('$name: a zero freshCount is byte-identical to no accessEvidence', ({ tool, decision }) => {
    const without = run(tool, decision);
    const zero = run(tool, { ...decision, accessEvidence: { ...EVIDENCE, freshCount: 0 } });
    expect(zero).toEqual(without);
  });

  it.each(BRANCHES)('$name: fresh records add exactly the one line, decision unchanged', ({ tool, decision, channel, status }) => {
    const without = run(tool, decision);
    const withEv = run(tool, { ...decision, accessEvidence: EVIDENCE });
    expect(withEv.status).toBe(status);
    const out = channel === 'stdout' ? withEv.stdout : withEv.stderr;
    expect(out).toContain(LINE);
    expect(out.split(LINE)).toHaveLength(2);
    if (channel === 'stderr') {
      expect(withEv.stderr).toBe(`${without.stderr}${LINE}\n`);
      expect(withEv.stdout).toBe(without.stdout);
    } else {
      const parsed = JSON.parse(withEv.stdout) as { decision: string; additionalContext: string };
      expect(parsed.decision).toBe('approve');
      if (without.stdout) {
        const before = JSON.parse(without.stdout) as { additionalContext: string };
        // The line is added; every line of today's context is kept in order.
        expect(parsed.additionalContext.split('\n').filter((l) => l !== LINE)).toEqual(before.additionalContext.split('\n'));
      } else {
        expect(parsed.additionalContext).toBe(LINE);
      }
    }
  });

  it('a hostile service name is clamped to the safe charset in the line', () => {
    const r = run(DELETE_TOOL, { action: 'proceed', accessEvidence: { ...EVIDENCE, service: 'ac<me>"; rm' } });
    const ctx = (JSON.parse(r.stdout) as { additionalContext: string }).additionalContext;
    expect(ctx).toBe('Recorded evidence for acmerm: 2 fresh; see GET /access-evidence?service=acmerm');
  });
});
