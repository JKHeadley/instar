import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'smol-toml';
import {
  applyCodexMemorySessionLaunch, buildCodexMemorySessionConfig, probeCodexMemorySandbox,
  codexMemoryUnixSocketPathFits, type CodexMemoryProbeDiagnostic,
} from '../../src/core/codexMemorySessionPolicy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const scope = '/fixture/scopes/member';
const home = '/fixture/scopes/.settings/codex-private';

describe('Native probe Unix socket path bounds', () => {
  it.each([['linux', 107], ['darwin', 103]] as const)('counts the terminating NUL and UTF-8 bytes on %s', (platform, limit) => {
    expect(codexMemoryUnixSocketPathFits('/' + 'a'.repeat(limit - 1), platform)).toBe(true);
    expect(codexMemoryUnixSocketPathFits('/' + 'a'.repeat(limit), platform)).toBe(false);
    expect(codexMemoryUnixSocketPathFits('/' + 'é'.repeat(Math.floor(limit / 2)), platform)).toBe(true);
    expect(codexMemoryUnixSocketPathFits('/' + 'é'.repeat(Math.floor(limit / 2) + 1), platform)).toBe(false);
  });
  it('fits the shortened socket prefix under the exact ES61-length worker TMPDIR', () => {
    const fixture = '/home/instar/proof-fixtures/e49-linux-proof-20261202T075736Z';
    const temporary = path.join(fixture, 'native-synthetic-AAAAAA', 'tmp');
    const oldSocket = path.join(temporary, 'icm-socket-AAAAAA', 'u');
    expect(Buffer.byteLength(oldSocket)).toBe(108);
    expect(codexMemoryUnixSocketPathFits(oldSocket, 'linux')).toBe(false);
    expect(codexMemoryUnixSocketPathFits(path.join(temporary, 's-AAAAAA', 'u'), 'linux')).toBe(true);
  });
});

describe('Codex memory permission profile', () => {
  it('denies the filesystem by default and grants only the scope and exact reply files', () => {
    const reply = '/fixture/agent/.instar/scripts/app-reply.sh';
    const config = parse(buildCodexMemorySessionConfig(scope, [reply])) as Record<string, any>;
    const files = config.permissions['instar-memory'].filesystem;
    expect(config.default_permissions).toBe('instar-memory');
    expect(files[':root']).toBe('deny');
    expect(files[':minimal']).toBe('read');
    expect(files[scope]).toBe('write');
    expect(files[reply]).toBe('read');
    expect(files[home]).toBeUndefined();
    expect(files[path.join(home, 'auth.json')]).toBeUndefined();
    expect(files['/fixture/agent']).toBeUndefined();
    expect(files['/tmp']).toBeUndefined();
    expect(Object.values(files).filter((access) => access === 'write')).toEqual(['write']);
  });

  it('does not downgrade a reply file already inside the writable audience scope', () => {
    const inside = path.join(scope, 'app-reply.sh');
    const config = parse(buildCodexMemorySessionConfig(scope, [inside])) as Record<string, any>;
    expect(config.permissions['instar-memory'].filesystem[scope]).toBe('write');
    expect(config.permissions['instar-memory'].filesystem[inside]).toBeUndefined();
  });

  it('grants a separate persistent audience directory without granting another session or credential home', () => {
    const memory = '/fixture/audiences/person-sam';
    const config = parse(buildCodexMemorySessionConfig(scope, [], memory)) as Record<string, any>;
    const files = config.permissions['instar-memory'].filesystem;
    expect(files[scope]).toBe('write');
    expect(files[memory]).toBe('write');
    expect(files[home]).toBeUndefined();
    expect(Object.keys(files).sort()).toEqual([':root', ':minimal', scope, memory].sort());
    expect(() => buildCodexMemorySessionConfig(scope, [], scope)).toThrow('separate-from-work-scope');
    expect(() => buildCodexMemorySessionConfig(scope, [], path.dirname(scope))).toThrow('separate-from-work-scope');
  });

  it('turns off network, inherited memory, skills, apps, plugins and extra agents', () => {
    const config = parse(buildCodexMemorySessionConfig(scope, [])) as Record<string, any>;
    expect(config.approval_policy).toBe('never');
    expect(config.allow_login_shell).toBe(false);
    expect(config.project_doc_max_bytes).toBe(0);
    expect(config.web_search).toBe('disabled');
    expect(config.mcp_servers).toEqual({});
    expect(config.memories).toMatchObject({ use_memories: false, generate_memories: false, dedicated_tools: false });
    expect(config.skills.include_instructions).toBe(false);
    expect(config.cloud.skills.enabled).toBe(false);
    expect(config.features).toMatchObject({ apps: false, browser_use: false, computer_use: false, plugins: false, multi_agent: false, skip_host_skill_discovery: true });
    expect(config.permissions['instar-memory'].network.enabled).toBe(false);
    expect(config.shell_environment_policy.set.TMPDIR).toBe(path.join(scope, '.tmp'));
    expect(config.shell_environment_policy.include_only).toContain('INSTAR_MEMORY_SCOPE');
    for (const secret of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GH_TOKEN', 'BW_SESSION', 'CODEX_HOME', 'INSTAR_AUTH_TOKEN', 'INSTAR_BIND_TOKEN']) {
      expect(config.shell_environment_policy.include_only).not.toContain(secret);
    }
  });

  it('serializes quoted paths as valid TOML and refuses relative or NUL paths', () => {
    const weird = '/fixture/member "with quotes"';
    const config = parse(buildCodexMemorySessionConfig(weird, [])) as Record<string, any>;
    expect(config.permissions['instar-memory'].filesystem[weird]).toBe('write');
    expect(() => buildCodexMemorySessionConfig('relative', [])).toThrow('absolute-path');
    expect(() => buildCodexMemorySessionConfig(scope, ['relative-reply.sh'])).toThrow('absolute-path');
    expect(() => buildCodexMemorySessionConfig('/bad\0path', [])).toThrow('absolute-path');
  });
});

describe('Codex scoped launch reconstruction', () => {
  it('removes resume, bypass, sandbox and owner configuration while preserving the selected model', () => {
    const argv = ['codex', 'resume', 'owner-transcript', '--model', 'gpt-fixture',
      '--dangerously-bypass-approvals-and-sandbox', '--dangerously-bypass-hook-trust',
      '--sandbox', 'danger-full-access', '--config', 'mcp_servers.owner.command="owner-tool"',
      '--profile', 'owner', '--cd', '/fixture/agent', '--add-dir', '/fixture/other-audience'];
    applyCodexMemorySessionLaunch(argv, home, scope);
    expect(argv[0]).toBe('codex');
    const approval = argv.indexOf('--ask-for-approval');
    expect(approval).toBeGreaterThan(0);
    expect(argv[approval + 1]).toBe('never');
    expect(argv).toEqual(expect.arrayContaining(['--model', 'gpt-fixture', '--cd', scope, '-c', 'default_permissions="instar-memory"']));
    expect(argv).not.toContain('mcp_servers.owner.command="owner-tool"');
    for (const forbidden of ['resume', 'owner-transcript', '--sandbox', 'danger-full-access', '--profile', '/fixture/agent', '/fixture/other-audience']) {
      expect(argv).not.toContain(forbidden);
    }
  });

  it('puts global approval settings before exec and retains only safe headless arguments', () => {
    const argv = ['codex', 'exec', '--json', '--skip-git-repo-check', '-m', 'gpt-fixture',
      '-c', 'model_reasoning_effort="high"', '--full-auto', '--config-file', '/owner/config.toml',
      '--', 'Reply to this conversation.'];
    applyCodexMemorySessionLaunch(argv, home, scope);
    expect(argv.indexOf('--ask-for-approval')).toBeLessThan(argv.indexOf('exec'));
    expect(argv).toEqual(expect.arrayContaining(['exec', '--json', '--skip-git-repo-check', '--model', 'gpt-fixture']));
    expect(argv).toContain('model_reasoning_effort="high"');
    expect(argv).not.toContain('/owner/config.toml');
    expect(argv.slice(-2)).toEqual(['--', 'Reply to this conversation.']);
  });

  it('strips equals-form authority overrides and does not import a forked transcript', () => {
    const argv = ['codex', 'fork', 'another-audience', '--sandbox=danger-full-access',
      '--profile=owner', '--config=default_permissions="owner"', '--permissions-profile=owner', '--model=gpt-fixture'];
    applyCodexMemorySessionLaunch(argv, home, scope);
    expect(argv).not.toContain('another-audience');
    expect(argv.join(' ')).not.toContain('danger-full-access');
    expect(argv.filter((arg) => arg.includes('default_permissions'))).toEqual(['default_permissions="instar-memory"']);
  });

  it.each([
    ['codex', '--unknown-authority-flag'],
    ['codex', '--config'],
    ['codex', '--model'],
    ['codex', '--', 'first', 'second'],
    ['codex', 'first', 'second'],
  ])('refuses ambiguous or unrecognized launch input: %j', (...argv) => {
    expect(() => applyCodexMemorySessionLaunch(argv, home, scope)).toThrow();
  });

  it('keeps the harness login and transcripts outside the audience-readable scope', () => {
    expect(() => applyCodexMemorySessionLaunch(['codex'], path.join(scope, '.codex'), scope)).toThrow('outside-scope');
    expect(() => applyCodexMemorySessionLaunch(['codex'], scope, scope)).toThrow('outside-scope');
    expect(() => applyCodexMemorySessionLaunch([], home, scope)).toThrow('missing-binary');
  });
});

describe('Codex confinement probe requires actual effects and denials', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-memory-probe-test-')); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/codex-memory-session-policy.test.ts' }));
  const executable = (body: string) => {
    const file = path.join(dir, 'codex-fixture');
    fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    return file;
  };

  it('a version-only stand-in that exits zero cannot produce a successful confinement proof', async () => {
    expect(await probeCodexMemorySandbox(executable('echo "codex-cli 0.173.0"\nexit 0'))).toBe(false);
  });

  it('a fake CLI that runs the requested shell unconfined fails the outside-audience denial', async () => {
    const fake = executable('if [ "$1" = "--version" ]; then echo "codex-cli 0.173.0"; exit 0; fi\nwhile [ "$#" -gt 0 ]; do\n  if [ "$1" = "--" ]; then shift; exec "$@"; fi\n  shift\ndone\nexit 0');
    expect(await probeCodexMemorySandbox(fake)).toBe(false);
  });

  it('a missing binary cannot become ready', async () => {
    expect(await probeCodexMemorySandbox(path.join(dir, 'missing'))).toBe(false);
  });

  it('reports an overlong socket preflight without native execution or leaking its path', async () => {
    const long = path.join(dir, 'a'.repeat(100));
    fs.mkdirSync(long, { mode: 0o700 });
    const temporary = vi.spyOn(os, 'tmpdir').mockReturnValue(long);
    const events: CodexMemoryProbeDiagnostic[] = [];
    try {
      expect(await probeCodexMemorySandbox('/not-executed', event => events.push(event))).toBe(false);
    } finally { temporary.mockRestore(); }
    expect(events).toEqual([{ stage: 'socket', reason: 'unix-path-too-long' }]);
    expect(JSON.stringify(events)).not.toContain(long);
  });

  it('reports only a fixed spawn refusal and ignores observer exceptions', async () => {
    const events: CodexMemoryProbeDiagnostic[] = [];
    expect(await probeCodexMemorySandbox(path.join(dir, 'missing'), event => {
      events.push(event); throw new Error('observer must not change admission');
    })).toBe(false);
    expect(events).toEqual([{ stage: 'native', reason: 'spawn-failed' }]);
  });

  it('separates failed denial assertions from a native nonzero exit', async () => {
    const assertion: CodexMemoryProbeDiagnostic[] = [];
    expect(await probeCodexMemorySandbox(executable('exit 32'), event => assertion.push(event))).toBe(false);
    expect(assertion).toEqual([{ stage: 'assertions', reason: 'outside-read-allowed' }]);
    const native: CodexMemoryProbeDiagnostic[] = [];
    expect(await probeCodexMemorySandbox(executable('exit 2'), event => native.push(event))).toBe(false);
    expect(native).toEqual([{ stage: 'native', reason: 'native-exit-nonzero' }]);
  });

  it('swallows a rejected asynchronous diagnostic observer without changing the false result', async () => {
    const events: CodexMemoryProbeDiagnostic[] = [];
    expect(await probeCodexMemorySandbox(path.join(dir, 'missing'), async event => {
      events.push(event); throw new Error('asynchronous observer failed');
    })).toBe(false);
    expect(events).toEqual([{ stage: 'native', reason: 'spawn-failed' }]);
  });
});
