import { describe, expect, it } from 'vitest';
import { deriveEffect, requiresOwnerProofForSameLevelGrant, verbRules } from '../../src/data/effect-kinds.js';
import { decideAdmission } from '../../src/core/trustJourney/admission.js';

const reads = ['fetch_pr', 'get_pr_info', 'list_pull_requests', 'search_code', 'read_file'];
const mutations = ['create_pull_request', 'push_files', 'comment_on_pr', 'merge_pull_request', 'update_file', 'delete_file'];

function admission(tool: string) {
  return decideAdmission({ effect: deriveEffect(tool, {}), unchangedLegacy: () => false, provenLevel: () => null,
    unreadableHistory: () => false, unusedApproval: () => null });
}

describe('engine-neutral connector effects', () => {
  for (const service of ['codex_apps', 'claude_tools', 'custom_gateway']) {
    for (const separator of ['__', '_']) {
      it.each(reads)(service + ' github' + separator + '%s is a read without a trust grant', (action) => {
        const name = `mcp__${service}__github${separator}${action}`;
        expect(deriveEffect(name, {})?.operation).toBe('read');
        expect(admission(name)).toEqual({ verdict: 'not-gated', why: 'read' });
      });
      it.each(mutations)(service + ' github' + separator + '%s remains governed', (action) => {
        const name = `mcp__${service}__github${separator}${action}`;
        const isCodexGitHub = service === 'codex_apps';
        const operation = isCodexGitHub && action === 'create_pull_request' ? 'write' : 'modify';
        const reason = isCodexGitHub && action === 'merge_pull_request' ? 'always-ask-item' : 'no-grant';
        expect(deriveEffect(name, {})).toMatchObject({ operation, kind: `${service}.${operation}` });
        expect(admission(name)).toEqual({ verdict: 'ask', why: reason });
      });
    }
  }
  it.each(['github_get_and_delete', 'github_fetch_and_push', 'github_read_then_comment', 'github_search_and_merge',
    'github_create_and_get', 'execute_get_pr_info', 'github_run_read_file', 'github_unknown_tool', 'github_fetcher', 'github_inspect_read_only', 'github__inspect_read_only', 'github_mystery_get_pr', 'github__mystery_get_pr', 'inspect_read', 'launch_get_status', 'unknown_get', 'opaque'])('%s stays governed', (action) => {
    expect(verbRules(action).operation).not.toBe('read');
    expect(admission(`mcp__gateway__${action}`).verdict).toBe('ask');
  });
  it.each(['mcp__codex_apps__github__compare_commits', 'mcp__codex_apps__github_compare_commits'])('the registered commit comparison %s is a read that makes no owner card', (name) => {
    const input = { base: '3a030f72acecb64f639e3189b3f70171210be0a6f', head: 'main', repo_full_name: 'JKHeadley/instar' };
    expect(deriveEffect(name, input)).toMatchObject({ service: 'codex_apps', operation: 'read', kind: 'codex_apps.read' });
    expect(decideAdmission({ effect: deriveEffect(name, input), unchangedLegacy: () => false, provenLevel: () => null,
      unreadableHistory: () => false, unusedApproval: () => null })).toEqual({ verdict: 'not-gated', why: 'read' });
  });
  it.each(['mcp__other_engine__github__compare_commits', 'mcp__codex_apps__github__compare_commits_and_merge',
    'mcp__codex_apps__github_compare', 'mcp__codex_apps__github__diff_commits', 'mcp__codex_apps__compare_commits',
    'mcp__codex_apps__github__compare__commits', 'mcp__codex_apps__github_compare__commits'])('the lookalike %s still takes the ordinary gate path', (name) => {
    expect(deriveEffect(name, {})?.operation).not.toBe('read');
    expect(admission(name).verdict).toBe('ask');
  });
  it.each(['mcp__codex_apps__github__fetch_workflow_run_jobs', 'mcp__codex_apps__github_fetch_workflow_run_jobs'])('listing workflow jobs with %s needs no grant', (name) => {
    expect(deriveEffect(name, { repo_full_name: 'owner/repo', run_id: 1 })).toMatchObject({ service: 'codex_apps', operation: 'read', kind: 'codex_apps.read' });
    expect(admission(name)).toEqual({ verdict: 'not-gated', why: 'read' });
  });
  it.each([
    'mcp__codex_apps__github__run_workflow',
    'mcp__codex_apps__github__rerun_workflow_run_jobs',
    'mcp__codex_apps__github_rerun_failed_workflow_run_jobs',
    'mcp__codex_apps__github__cancel_workflow_run',
    'mcp__codex_apps__github__fetch_workflow_run_jobs_and_rerun',
    'mcp__codex_apps__github__fetch_workflow_run',
    'mcp__other_engine__github__fetch_workflow_run_jobs',
  ])('%s beside the job list still asks', (name) => {
    expect(deriveEffect(name, {})?.operation).not.toBe('read');
    expect(admission(name).verdict).toBe('ask');
  });
  it('reading the page guide needs no grant', () => {
    expect(deriveEffect('mcp__claude-artifacts__guide', { topic: 'pages' })?.operation).toBe('read');
    expect(admission('mcp__claude-artifacts__guide')).toEqual({ verdict: 'not-gated', why: 'read' });
  });
  it.each([
    'mcp__claude-artifacts__publish_files',
    'mcp__claude-artifacts__delete_artifact',
    'mcp__claude-artifacts__copy_file',
    'mcp__claude-artifacts__guide_and_publish',
    'mcp__other_engine__guide',
  ])('%s beside the page guide still asks', (name) => {
    expect(deriveEffect(name, {})?.operation).not.toBe('read');
    expect(admission(name).verdict).toBe('ask');
  });
  it('the exact read enrolls no grant route: same-level proof for codex_apps reads is unchanged', () => {
    for (const level of ['log', 'autonomous']) expect(requiresOwnerProofForSameLevelGrant('codex_apps', 'read', level)).toBe(false);
    // Existing proof behaviour beside it is unchanged.
    expect(requiresOwnerProofForSameLevelGrant('codex_apps', 'write', 'autonomous')).toBe(true);
    expect(requiresOwnerProofForSameLevelGrant('threadline', 'read', 'autonomous')).toBe(true);
  });
  it('a real GitHub mutation beside the comparison stays governed', () => {
    expect(admission('mcp__codex_apps__github__update_pull_request')).toEqual({ verdict: 'ask', why: 'no-grant' });
    expect(admission('mcp__codex_apps__github__merge_pull_request')).toEqual({ verdict: 'ask', why: 'always-ask-item' });
  });
  it('keeps existing direct read, write, delete, and sign-in kinds', () => {
    expect(deriveEffect('mcp__github__get_pr_info', {})?.operation).toBe('read');
    expect(deriveEffect('mcp__mail__send_email', {})?.operation).toBe('write');
    expect(deriveEffect('mcp__mail__delete_thread', {})?.operation).toBe('delete');
    expect(deriveEffect('mcp__playwright__browser_type', { element: 'Password', text: 'x' })?.operation).toBe('sign-in');
  });
});
