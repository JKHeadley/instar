import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { originToolGuardHook } from '../../../src/messaging/telegram-origin/OriginToolGuard.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { temporaryState } from '../../helpers/telegramOriginStore.js';
let root: string, script: string;
beforeEach(() => {
  root = temporaryState(); script = path.join(root, 'guard.js');
  fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(script, originToolGuardHook());
  fs.mkdirSync(path.join(root, '.instar/state'), { recursive: true });
  fs.writeFileSync(path.join(root, '.instar/state/playwright-profiles.json'), JSON.stringify({ profiles: [{
    executionOwner: 'telegram-origin-broker', userDataDir: '/private/managed-telegram' }] }));
});
afterEach(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'test:origin-tool-guard:cleanup' }));
function run(tool_name: string, tool_input: object | string) {
  return spawnSync(process.execPath, [script], { input: JSON.stringify({ tool_name, tool_input }), encoding: 'utf8',
    env: { ...process.env, INSTAR_PROJECT_DIR: root }, timeout: 3000 });
}
describe('installed Telegram origin tool guard', () => {
  it.each(['/usr/bin/curl', 'command curl', 'TOKEN=fixture curl', 'env TOKEN="fixture value" /usr/bin/curl', 'exec /usr/bin/curl'])('blocks ordinary shell invocation %s but permits its read-only equivalent', prefix => {
    expect(run('functions.exec_command', { cmd: `${prefix} https://api.telegram.org/bot123:fixture/sendMessage -d text=hello` }).status).toBe(2);
    expect(run('functions.exec_command', { cmd: `${prefix} https://api.telegram.org/bot123:fixture/getMe` }).status).toBe(0);
  });
  it('inspects literal nested shell commands without blocking source-edit tools', () => {
    expect(run('functions.exec', 'await tools.exec_command({cmd: "command curl https://api.telegram.org/bot123:fixture/sendMessage"})').status).toBe(2);
    expect(run('functions.exec', {code: 'await tools.exec_command({cmd: "curl https://api.telegram.org/bot123:fixture/getMe"})'}).status).toBe(0);
    expect(run('functions.exec', 'await tools.apply_patch("curl https://api.telegram.org/bot123:fixture/sendMessage")').status).toBe(0);
  });
  it.each(['Bash', 'functions.exec_command'])('blocks direct Bot writes through %s while keeping read-only API calls available', tool => {
    const key = tool === 'Bash' ? 'command' : 'cmd';
    expect(run(tool, { [key]: 'curl -X POST https://api.telegram.org/bot123:fixture/sendMessage -d text=hello' }).status).toBe(2);
    expect(run(tool, { [key]: 'curl https://api.telegram.org/bot123:fixture/getMe' }).status).toBe(0);
    expect(run(tool, { [key]: 'cat message.txt | .instar/scripts/telegram-reply.sh 42' }).status).toBe(0);
  });
  it('blocks unrecorded Telegram MCP and managed-browser writes without interfering with unrelated browsing', () => {
    expect(run('mcp__telegram__send_message', { text: 'hello' }).status).toBe(2);
    expect(run('mcp__playwright__browser_navigate', { url: 'https://web.telegram.org/k/' }).status).toBe(2);
    expect(run('Bash', { command: 'chromium --user-data-dir=/private/managed-telegram' }).status).toBe(2);
    expect(run('mcp__playwright__browser_navigate', { url: 'about:blank' }).status).toBe(0);
    expect(run('mcp__telegram__get_updates', {}).status).toBe(0);
  });
  it('keeps editing and searching source code available even when it describes Telegram sends', () => {
    expect(run('apply_patch', { patch: 'fetch("https://api.telegram.org/bot123:fixture/sendMessage")' }).status).toBe(0);
    expect(run('Bash', { command: 'rg sendMessage src/messaging' }).status).toBe(0);
  });
  describe('managed profile matching is per path component (fb-bd431d9f-0a7)', () => {
    let profiles: string, managedDir: string, roomDir: string;
    beforeEach(() => {
      profiles = path.join(root, 'playwright-profiles');
      managedDir = path.join(profiles, 'justin-telegram'); roomDir = path.join(profiles, 'justin-telegram-room4');
      fs.mkdirSync(managedDir, { recursive: true }); fs.mkdirSync(roomDir, { recursive: true });
      fs.writeFileSync(path.join(root, '.instar/state/playwright-profiles.json'), JSON.stringify({ profiles: [
        { executionOwner: 'telegram-origin-broker', userDataDir: managedDir },
        { userDataDir: roomDir },
      ] }));
    });
    it('still refuses a command naming the broker-owned profile', () => {
      const result = run('Bash', { command: `chromium --user-data-dir=${managedDir}` });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('managed-telegram-profile-private');
      expect(run('mcp__playwright__browser_navigate', { userDataDir: managedDir, url: 'about:blank' }).status).toBe(2);
    });
    it('allows a proof-room profile whose name only starts with the managed name', () => {
      expect(run('Bash', { command: `chromium --user-data-dir=${roomDir}` }).status).toBe(0);
      expect(run('Bash', { command: `chromium --user-data-dir="${roomDir}" about:blank` }).status).toBe(0);
      expect(run('mcp__playwright__browser_navigate', { userDataDir: roomDir, url: 'about:blank' }).status).toBe(0);
      expect(run('Bash', { command: `chromium --user-data-dir=${managedDir}.bak` }).status).toBe(0);
    });
    it.each([
      ['a trailing separator', (d: string) => `chromium --user-data-dir=${d}/`],
      ['a nested file', (d: string) => `chromium --user-data-dir=${d}/Default/Cookies`],
      ['double quotes', (d: string) => `chromium --user-data-dir="${d}"`],
      ['single quotes', (d: string) => `chromium --user-data-dir='${d}' about:blank`],
      ['whitespace', (d: string) => `chromium --user-data-dir ${d} about:blank`],
      ['a shell separator', (d: string) => `chromium --user-data-dir=${d};echo done`],
    ])('still refuses the managed profile followed by %s', (_label, build) => {
      expect(run('Bash', { command: build(managedDir) }).status).toBe(2);
    });
    it('still refuses the managed profile reached through a ".." step', () => {
      expect(run('Bash', { command: `chromium --user-data-dir=${roomDir}/../justin-telegram` }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${profiles}/other/../justin-telegram/` }).status).toBe(2);
      expect(run('mcp__playwright__browser_navigate', { userDataDir: `${roomDir}/../justin-telegram`, url: 'about:blank' }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${roomDir}/.././justin-telegram` }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${roomDir}/..//justin-telegram` }).status).toBe(2);
      expect(run('mcp__playwright__browser_navigate', { userDataDir: `${roomDir}/.././justin-telegram`, url: 'about:blank' }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${profiles}//justin-telegram` }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${profiles}/./justin-telegram` }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${roomDir}/../justin-telegram-room1` }).status).toBe(0);
      expect(run('Bash', { command: `chromium --user-data-dir=${roomDir}/.//justin-telegram-room1` }).status).toBe(0);
    });
    it('compares against the real path of the managed profile', () => {
      const real = fs.realpathSync(managedDir);
      expect(run('Bash', { command: `chromium --user-data-dir=${real}` }).status).toBe(2);
      expect(run('Bash', { command: `chromium --user-data-dir=${fs.realpathSync(roomDir)}` }).status).toBe(0);
    });
  });
});

describe('the Telegram origin guard passes on its own failure', () => {
  const registryFile = () => path.join(root, '.instar/state/playwright-profiles.json');
  const lines = (text: string) => text.split('\n').filter(Boolean);
  /** The real generated guard with one fault put in, so its own failure path runs. */
  function faulty(find: string, put: string) {
    const body = originToolGuardHook();
    expect(body).toContain(find);
    const file = path.join(root, 'faulty-guard.js');
    fs.writeFileSync(file, body.replace(find, put));
    return (tool_name: string, tool_input: object | string) => spawnSync(process.execPath, [file], {
      input: JSON.stringify({ tool_name, tool_input }), encoding: 'utf8', env: { ...process.env, INSTAR_PROJECT_DIR: root }, timeout: 3000 });
  }
  it('passes a browser call that names no Telegram when the profile registry is unreadable, with one line', () => {
    fs.writeFileSync(registryFile(), '{');
    const result = run('mcp__playwright__browser_navigate', { url: 'https://example.com/' });
    expect(result.status).toBe(0);
    expect(lines(result.stderr)).toHaveLength(1);
    expect(result.stderr).toContain('Telegram origin guard could not run its check (profile registry unreadable');
    expect(result.stderr).toContain('passed without it');
  });
  it('still refuses a browser call that names Telegram when the profile registry is unreadable', () => {
    fs.writeFileSync(registryFile(), '{');
    expect(run('mcp__playwright__browser_navigate', { url: 'https://web.telegram.org/k/' }).status).toBe(2);
    const byProfile = run('mcp__playwright__browser_navigate', { userDataDir: '/private/managed-telegram', url: 'about:blank' });
    expect(byProfile.status).toBe(2);
    expect(byProfile.stderr).toContain('Telegram profile ownership is unavailable');
  });
  it('treats a registry of the wrong shape the same way', () => {
    fs.writeFileSync(registryFile(), JSON.stringify({ profiles: 5 }));
    expect(run('mcp__playwright__browser_snapshot', {}).status).toBe(0);
    expect(run('mcp__playwright__browser_navigate', { url: 'https://web.telegram.org/a/' }).status).toBe(2);
    expect(run('Bash', { command: 'ls' }).status).toBe(0);
    expect(run('Bash', { command: 'curl -X POST https://api.telegram.org/bot123:fixture/sendMessage -d text=hello' }).status).toBe(2);
  });
  it('passes every unrelated call with one line when its check throws, and still refuses a recognised Telegram send', () => {
    const runFaulty = faulty('reason = classify(tool, input, methods, managed);', "throw new Error('fault put in by the test');");
    for (const [tool, input] of [['Bash', { command: 'ls -la' }], ['Read', { file_path: '/tmp/x' }], ['mcp__playwright__browser_navigate', { url: 'about:blank' }]] as const) {
      const result = runFaulty(tool, input);
      expect(result.status).toBe(0);
      expect(lines(result.stderr)).toHaveLength(1);
      expect(result.stderr).toContain('Telegram origin guard could not run its check (internal error');
    }
    const send = runFaulty('Bash', { command: 'curl -X POST https://api.telegram.org/bot123:fixture/sendMessage -d text=hello' });
    expect(send.status).toBe(2);
    expect(send.stderr).toContain('recorded-telegram-relay-required');
    expect(runFaulty('mcp__telegram__send_message', { text: 'hello' }).status).toBe(2);
    expect(runFaulty('mcp__playwright__browser_navigate', { url: 'https://web.telegram.org/k/' }).status).toBe(2);
  });
  it('passes with one line when it fails before it can look at the call at all', () => {
    const runFaulty = faulty('let managed = [];', 'let managed = []; null.fault;');
    const result = runFaulty('Bash', { command: 'ls' });
    expect(result.status).toBe(0);
    expect(lines(result.stderr)).toHaveLength(1);
    expect(result.stderr).toContain('Telegram origin guard could not run (TypeError)');
    expect(result.stderr).not.toContain('unavailable');
  });
  it('passes a tool event that is not an object', () => {
    const result = spawnSync(process.execPath, [script], { input: 'null', encoding: 'utf8', env: { ...process.env, INSTAR_PROJECT_DIR: root }, timeout: 3000 });
    expect(result.status).toBe(0);
  });
});
