/**
 * Unit test — External Operation Gate PreToolUse hook logic.
 *
 * Runs the hook text PostUpdateMigrator really installs, in this process, with a
 * stand-in process and server, and reads what the hook tells the server about an
 * MCP tool: service, mutability, reversibility, item count, description.
 * Connector namespaces and unknown verbs: connector-read-hook-migration.test.ts.
 */

import { describe, it, expect } from 'vitest';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';

const NO_PROJECT = '/nonexistent-gate-hook-project';
const HOOK = new PostUpdateMigrator({
  projectDir: NO_PROJECT, stateDir: `${NO_PROJECT}/.instar`, port: 4321, projectName: 'test', hasTelegram: false,
}).getHookContent('external-operation-gate').replace(/^#!.*\n/, '');

/** Runs the hook on one tool call; the stand-in server refuses everything it is asked. */
async function runHook(toolName: string, toolInput: Record<string, unknown> = {}) {
  const exitCodes: number[] = [];
  const asked: Array<Record<string, unknown>> = [];
  const listeners: Record<string, (chunk?: string) => unknown> = {};
  const standInProcess = {
    env: { CLAUDE_PROJECT_DIR: NO_PROJECT },
    stdin: { on: (event: string, listener: (chunk?: string) => unknown) => { listeners[event] = listener; } },
    stdout: { write: () => true },
    stderr: { write: () => true },
    // A real exit ends the hook at once. The throw does that here; the first code is the one that counts.
    exit: (code: number) => { exitCodes.push(code); throw new Error('hook exited'); },
  };
  const standInFetch = async (_url: string, options: { body: string }) => {
    asked.push(JSON.parse(options.body));
    return { status: 200, json: async () => ({ action: 'block', reason: 'made-up refusal' }) };
  };
  new Function('process', 'fetch', HOOK)(standInProcess, standInFetch);
  listeners.data(JSON.stringify({ session_id: 'conversation-1', tool_name: toolName, tool_input: toolInput }));
  await Promise.resolve(listeners.end()).catch(() => { /* the stand-in exit */ });
  expect(asked.length).toBeLessThanOrEqual(1);
  return { exitCode: exitCodes[0], asked: asked[0] };
}

describe('MCP tool classification by the gate hook', () => {
  it.each([
    'Bash', 'Edit', 'Read', // not an MCP tool
    'mcp__gmail', // no action
    'mcp__gmail__get_email', 'mcp__gmail__list_emails', 'mcp__gmail__search_inbox',
    'mcp__gmail__fetch_threads', 'mcp__calendar__check_availability',
  ])('lets %s through without asking the server', async (toolName) => {
    expect(await runHook(toolName)).toEqual({ exitCode: 0, asked: undefined });
  });

  it.each([
    ['mcp__gmail__send_email', 'write', 'irreversible'],
    ['mcp__slack__post_message', 'write', 'irreversible'],
    ['mcp__blog__publish_post', 'write', 'irreversible'],
    ['mcp__gmail__create_draft', 'write', 'reversible'],
    ['mcp__drive__add_file', 'write', 'reversible'],
    ['mcp__social__compose_note', 'write', 'reversible'],
    ['mcp__gmail__update_label', 'modify', 'reversible'],
    ['mcp__gmail__modify_thread', 'modify', 'reversible'],
    ['mcp__calendar__edit_event', 'modify', 'reversible'],
    ['mcp__drive__rename_file', 'modify', 'reversible'],
    ['mcp__settings__toggle_feature', 'modify', 'reversible'],
    ['mcp__gmail__delete_email', 'delete', 'partially-reversible'],
    ['mcp__gmail__remove_label', 'delete', 'partially-reversible'],
    ['mcp__gmail__trash_thread', 'delete', 'partially-reversible'],
    ['mcp__drive__purge_files', 'delete', 'irreversible'],
    ['mcp__drive__destroy_permanently', 'delete', 'irreversible'],
    ['mcp__db__drop_table', 'delete', 'irreversible'],
    ['mcp__cache__clear_all', 'delete', 'reversible'],
  ])('reports %s as %s, %s', async (toolName, mutability, reversibility) => {
    const { exitCode, asked } = await runHook(toolName);
    expect(asked).toMatchObject({ mutability, reversibility, tool_name: toolName });
    expect(exitCode).toBe(2); // the server's refusal is carried out
  });

  it('tells the server which conversation asks', async () => {
    expect((await runHook('mcp__codex_apps__automations__update', { jawbone_id: 'r1', is_enabled: false })).asked).toMatchObject({ nativeSessionId: 'conversation-1' });
  });

  it('names the service and describes the whole action in plain words', async () => {
    const { asked } = await runHook('mcp__calendar__create_recurring_event');
    expect(asked).toMatchObject({ service: 'calendar', description: 'create recurring event on calendar' });
  });

  it.each<[string, Record<string, unknown>, number]>([
    ['1 for inputs without a list', { to: 'sample@example.com', subject: 'Hello' }, 1],
    ['the length of a list', { messageIds: ['id1', 'id2', 'id3', 'id4', 'id5'] }, 5],
    ['the length of the longest list', { threadIds: ['t1', 't2', 't3'], labels: ['label1', 'label2'] }, 3],
  ])('counts items: %s', async (_name, toolInput, itemCount) => {
    expect((await runHook('mcp__gmail__modify_thread', toolInput)).asked).toMatchObject({ itemCount });
  });
});
