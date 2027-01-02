import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { deriveEffect, EXACT_READ_TOOL_NAMES } from '../../src/data/effect-kinds.js';
import { computeRiskLevel, scopeFromCount } from '../../src/core/ExternalOperationGate.js';
import { decideAdmission } from '../../src/core/trustJourney/admission.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'connector-hook-'));
const stateDir = path.join(dir, '.instar');
fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ trustJourney: { legacyImportedAt: '2026-11-23T00:00:00Z' } }));
fs.writeFileSync(path.join(stateDir, 'state', 'trust-legacy-kinds.json'), JSON.stringify({ legacyKinds: [], readToolNames: [] }));
const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4321, projectName: 'test', hasTelegram: false });
const fresh = path.join(dir, 'fresh-hook.mjs');
fs.writeFileSync(fresh, migrator.getHookContent('external-operation-gate'));
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/connector-read-hook-migration.test.ts' }));

const allLegacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'connector-hook-legacy-'));
fs.mkdirSync(path.join(allLegacyDir, '.instar', 'state'), { recursive: true });
fs.writeFileSync(path.join(allLegacyDir, '.instar', 'config.json'), JSON.stringify({ trustJourney: { legacyImportedAt: '2026-11-23T00:00:00Z' } }));
fs.writeFileSync(path.join(allLegacyDir, '.instar', 'state', 'trust-legacy-kinds.json'), JSON.stringify({ legacyKinds: ['codex_apps.write', 'codex_apps.modify', 'codex_apps.delete'], readToolNames: [] }));
afterAll(() => SafeFsExecutor.safeRmSync(allLegacyDir, { recursive: true, force: true, operation: 'tests/unit/connector-read-hook-migration.test.ts' }));

function runHook(hookPath: string, name: string, imported = true, offline = false, projectDir = dir, toolInput: object = { repo_full_name: 'owner/repo', pr_number: 1 }) {
  const bootstrap = `globalThis.fetch = async (_url, options) => {
    if (${offline}) throw new Error("fixture offline");
    const body = JSON.parse(options.body);
    process.stdout.write(JSON.stringify(body));
    return { json: async () => ({ action: body.mutability === 'read' ? 'proceed' : 'block', reason: 'fixture policy' }) };
  }; await import(${JSON.stringify(pathToFileURL(hookPath).href)});`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', bootstrap], {
    input: JSON.stringify({ tool_name: name, tool_input: toolInput }),
    encoding: 'utf8', timeout: 20000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: imported ? projectDir : path.join(dir, 'not-imported'), INSTAR_AUTH_TOKEN: '', INSTAR_SESSION_NAME: '' },
  });
}

const names = [
  'mcp__codex_apps__github__fetch_pr', 'mcp__codex_apps__github_get_pr_info',
  'mcp__other_engine__github__list_pull_requests', 'mcp__other_engine__github_search_code',
  'mcp__bridge__github__read_file', 'mcp__github__get_pr_info',
  'mcp__codex_apps__github__create_pull_request', 'mcp__codex_apps__github_push_files',
  'mcp__other_engine__github__comment_on_pr', 'mcp__other_engine__github_merge_pull_request',
  'mcp__bridge__github__update_file', 'mcp__bridge__github_delete_file',
  'mcp__bridge__github__post_comment',
  'mcp__foo__deleteRecord', 'mcp__foo__delete-record', 'mcp__foo__sendEmail',
  'mcp__foo__postMessage', 'mcp__foo__purgeAll', 'mcp__foo__dropTable',
  'mcp__codex_apps__github_create_issue', 'mcp__codex_apps__github_delete_file',
  'mcp__bridge__github_fetch_and_push', 'mcp__bridge__github_read_then_comment',
  'mcp__bridge__github_search_and_merge', 'mcp__bridge__execute_get_pr_info', 'mcp__bridge__opaque', 'mcp__bridge__github_inspect_read_only', 'mcp__bridge__github__inspect_read_only', 'mcp__bridge__github_mystery_get_pr',
  // The exact registered commit comparison is a read in both spellings; lookalikes and other services stay governed.
  'mcp__codex_apps__github__compare_commits', 'mcp__codex_apps__github_compare_commits',
  'mcp__other_engine__github__compare_commits', 'mcp__codex_apps__github__compare_commits_and_merge',
  'mcp__codex_apps__github_compare', 'mcp__codex_apps__github__diff_commits',
  'mcp__codex_apps__github__compare__commits', 'mcp__codex_apps__github_compare__commits',
  // Beside the schedule lookup, its other spelling, another service and a schedule change stay governed.
  'mcp__codex_apps__automations_peek', 'mcp__other_engine__automations__peek', 'mcp__codex_apps__automations__update',
  // The two registered job lists come from EXACT_READ_TOOL_NAMES. Actions and lookalikes stay governed.
  'mcp__codex_apps__github__run_workflow',
  'mcp__codex_apps__github__rerun_workflow_run_jobs',
  'mcp__codex_apps__github_rerun_failed_workflow_run_jobs',
  'mcp__codex_apps__github__cancel_workflow_run',
  'mcp__codex_apps__github__fetch_workflow_run_jobs_and_rerun',
  'mcp__codex_apps__github__fetch_workflow_run',
  'mcp__other_engine__github__fetch_workflow_run_jobs',
  // Beside the page guide, publishing, deleting, copying, lookalikes and other servers stay governed.
  'mcp__claude-artifacts__publish_files', 'mcp__claude-artifacts__delete_artifact', 'mcp__claude-artifacts__copy_file',
  'mcp__claude-artifacts__guide_and_publish', 'mcp__other_engine__guide',
];

describe('generated connector hook, executed with governed-service state', () => {
  it.each([...new Set([...names, ...EXACT_READ_TOOL_NAMES])])('%s matches server classification without changing grants', (name) => {
    const result = runHook(fresh, name);
    expect(result.error).toBeUndefined();
    const effect = deriveEffect(name, {})!;
    expect(result.status, result.stderr).toBe(effect.operation === 'read' ? 0 : 2);
    expect(JSON.parse(result.stdout)).toMatchObject({ service: effect.service, mutability: effect.operation, reversibility: effect.reversibility, tool_name: name });
  });
  it('the installed hook carries exactly the server exact-read list, generated from one source', () => {
    const hook = fs.readFileSync(fresh, 'utf8');
    expect(hook).toContain(`const exactReadToolNames = new Set(${JSON.stringify([...EXACT_READ_TOOL_NAMES])});`);
    expect([...EXACT_READ_TOOL_NAMES].sort()).toEqual([
      'mcp__claude-artifacts__guide',
      'mcp__codex_apps__automations__peek',
      'mcp__codex_apps__github__compare_commits',
      'mcp__codex_apps__github__fetch_workflow_run_jobs',
      'mcp__codex_apps__github_compare_commits',
      'mcp__codex_apps__github_fetch_workflow_run_jobs',
    ]);
    expect(Object.isFrozen(EXACT_READ_TOOL_NAMES)).toBe(true);
  });
  it.each(['mcp__codex_apps__github__compare_commits', 'mcp__codex_apps__github_compare_commits'])('an imported machine whose server is unreachable still refuses the exact comparison %s', (name) => {
    const result = runHook(fresh, name, true, true);
    expect(result.status, result.stderr).toBe(2);
  });

  it.each(['mcp__codex_apps__github__compare_commits', 'mcp__codex_apps__github_compare_commits'])('on an imported machine whose codex_apps kinds are all still legacy, %s exits locally without consulting the server (pre-existing for reads)', (name) => {
    const online = runHook(fresh, name, true, false, allLegacyDir);
    expect(online.status, online.stderr).toBe(0);
    expect(online.stdout).toBe(''); // the fixture server writes any request body to stdout: no call was made
    expect(runHook(fresh, name, true, true, allLegacyDir).status).toBe(0);
    // Pre-existing behaviour, not new: offline, a legacy-kind lookalike also passes on an all-legacy machine.
    expect(runHook(fresh, 'mcp__codex_apps__github__compare__commits', true, true, allLegacyDir).status).toBe(0);
  });
  it.each(['mcp__codex_apps__github__compare_commits', 'mcp__codex_apps__github_compare_commits'])('on a machine without the trust journey the hook lets the exact comparison %s through', (name) => {
    const result = runHook(fresh, name, false);
    expect(result.status, result.stderr).toBe(0);
  });
  it.each(['mcp__codex_apps__github__compare_commits', 'mcp__codex_apps__github_compare_commits'])('the hook itself labels the exact commit comparison %s a read', (name) => {
    const result = runHook(fresh, name);
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).mutability).toBe('read');
  });
  it.each(['mcp__other_engine__github__compare_commits', 'mcp__codex_apps__github__compare_commits_and_merge', 'mcp__codex_apps__github_compare', 'mcp__codex_apps__github__compare__commits'])('the hook keeps the lookalike %s governed', (name) => {
    const result = runHook(fresh, name);
    expect(result.status, result.stderr).toBe(2);
    expect(JSON.parse(result.stdout).mutability).toBe('modify');
  });
  it.each(['mcp__workflow__inspect_read', 'mcp__workflow__launch_get_status', 'mcp__workflow__unknown_get'])('%s is an unknown direct verb, not a connector namespace', (name) => {
    const result = runHook(fresh, name);
    expect(result.status, result.stderr).toBe(2);
    expect(JSON.parse(result.stdout).mutability).toBe('modify');
  });
  it('holds GitHub PR creation, update, and merge during outages even with legacy grants', () => {
    const fallbackPath = path.join(stateDir, 'state', 'trust-legacy-kinds.json');
    const original = fs.readFileSync(fallbackPath);
    fs.writeFileSync(fallbackPath, JSON.stringify({ legacyKinds: ['codex_apps.write', 'codex_apps.modify', 'foo.modify'] }));
    try {
      for (const namespace of ['github_', 'github__']) {
        for (const action of ['create', 'update', 'merge']) {
          const result = runHook(fresh, `mcp__codex_apps__${namespace}${action}_pull_request`, true, true);
          expect(result.status, result.stderr).toBe(2);
          expect(result.stderr).toContain('the agent server could not be reached');
        }
      }
      expect(runHook(fresh, 'mcp__codex_apps__github__create_issue', true, true).status).toBe(0);
      expect(runHook(fresh, 'mcp__foo__deleteRecord', true, true).status).toBe(2);
      expect(runHook(fresh, 'mcp__foo__send-email', true, true).status).toBe(2);
    } finally {
      fs.writeFileSync(fallbackPath, original);
    }
  });
  it('fresh agents take the same read fast path and still govern mutations', () => {
    const read = runHook(fresh, 'mcp__any_engine__github_fetch_pr', false);
    expect(read.status, read.stderr).toBe(0);
    expect(read.stdout).toBe(''); // no evaluate call for an ungoverned read
    const write = runHook(fresh, 'mcp__any_engine__github_fetch_and_push', false);
    expect(write.status, write.stderr).toBe(2);
  });
});

describe('existing-agent update path', () => {
  it.each(['mcp__workspace__notion-delete-pages', 'mcp__other__notion-delete-databases'])(
    'classifies %s as a batch delete even with a modify grant', name => {
      migrator.repairCompactionRecoveryHooks();
      const hook = path.join(stateDir, 'hooks', 'instar', 'external-operation-gate.js');
      const input = { ids: ['one', 'two', 'three'] };
      const result = runHook(hook, name, true, false, dir, input);
      expect(result.status, result.stderr).toBe(2);
      const body = JSON.parse(result.stdout);
      expect(body).toMatchObject({ mutability: 'delete', reversibility: 'partially-reversible', itemCount: 3 });
      expect(computeRiskLevel(body.mutability, body.reversibility, scopeFromCount(body.itemCount))).toBe('high');
      const effect = deriveEffect(name, input)!;
      expect(effect).toMatchObject({ operation: 'delete', reversibility: 'partially-reversible', itemCount: 3, kind: body.service + '.delete' });
      expect(decideAdmission({
        effect, unchangedLegacy: kind => kind === body.service + '.modify',
        provenLevel: kind => kind === body.service + '.modify' ? 'log' : null,
        unreadableHistory: () => false, unusedApproval: () => null,
      })).toEqual({ verdict: 'ask', why: 'no-grant' });
    },
  );

  it.each(['notion-delete-pages-preview', 'notion-delete-databases-extra', 'notion-fetch', 'slack_send_message'])(
    'preserves the existing classification of %s', action => {
      const name = 'mcp__workspace__' + action;
      expect(JSON.parse(runHook(fresh, name).stdout)).toMatchObject({ mutability: 'modify', reversibility: 'reversible' });
      expect(deriveEffect(name, {})).toMatchObject({ kind: 'workspace.modify', reversibility: 'reversible' });
    },
  );

  it('overwrites a stale built-in hook on every migration, preserves custom hooks and remains idempotent', () => {
    const hook = path.join(stateDir, 'hooks', 'instar', 'external-operation-gate.js');
    const custom = path.join(stateDir, 'hooks', 'custom', 'owner-hook.js');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.mkdirSync(path.dirname(custom), { recursive: true });
    fs.writeFileSync(hook, '// old shipped classifier');
    fs.writeFileSync(custom, '// owner customization');
    const first = migrator.repairCompactionRecoveryHooks();
    expect(first.upgraded).toContain('hooks/instar/external-operation-gate.js (MCP tool safety gate)');
    expect(first.errors.filter((e) => e.includes('external-operation-gate'))).toEqual([]);
    expect(fs.readFileSync(hook, 'utf8')).toBe(fs.readFileSync(fresh, 'utf8'));
    for (const name of ['mcp__codex_apps__github__fetch_pr', 'mcp__codex_apps__github_push_files', 'mcp__other__opaque']) {
      const result = runHook(hook, name);
      expect(result.status, result.stderr).toBe(name.endsWith('fetch_pr') ? 0 : 2);
    }
    migrator.repairCompactionRecoveryHooks();
    expect(fs.readFileSync(hook, 'utf8')).toBe(fs.readFileSync(fresh, 'utf8'));
    expect(fs.readFileSync(custom, 'utf8')).toBe('// owner customization');
    expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'trust-legacy-kinds.json'), 'utf8'))).toEqual({ legacyKinds: [], readToolNames: [] });
  });
});
