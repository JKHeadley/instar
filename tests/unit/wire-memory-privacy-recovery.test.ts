/**
 * Wiring with real executables at the versions from the Indra report: the configured
 * binary below the floor, a working one elsewhere, and a real config file.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { wireMemoryPrivacy } from '../../src/users/wireMemoryPrivacy.js';
import { memorySandboxWorks } from '../../src/core/memorySandboxProbe.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { SessionManager } from '../../src/core/SessionManager.js';

vi.mock('../../src/core/memorySandboxProbe.js', async (orig) => ({
  ...(await orig<typeof import('../../src/core/memorySandboxProbe.js')>()),
  memorySandboxWorks: vi.fn(async () => true),
}));

describe('wireMemoryPrivacy recovery', () => {
  let dir: string;
  let setClaudeBinary: ReturnType<typeof vi.fn>;
  let captured: { blocker?: () => string | null; fix?: () => string | null; sandboxReady: (framework?: string) => boolean };
  const binary = (name: string, version: string) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, `#!/bin/sh\necho "${version} (Claude Code)"\n`, { mode: 0o755 });
    return file;
  };
  const wire = (claudePath: string | undefined, candidates: string[]) => wireMemoryPrivacy({
    projectDir: dir, stateDir: path.join(dir, '.instar'), projectName: 'indra', instarRoot: dir,
    framework: () => 'claude-code', memoryPrivacy: () => ({ enabled: true, ownerUserId: 'justin' }), messaging: () => [],
    claudePath, claudeCandidates: candidates, linkFor: (p) => `https://t.example${p}`,
    sessionManager: {
      setMemoryPrivacy: (w: typeof captured) => { captured = w; }, setClaudeBinary,
    } as unknown as SessionManager,
  });
  const config = () => JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8'));
  const tokenIn = (t: string) => /fix\/([A-Za-z0-9_-]{43})/.exec(t)?.[1] ?? '';

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-memory-'));
    fs.mkdirSync(path.join(dir, '.instar'));
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ projectName: 'indra', sessions: { claudePath: '/old', maxSessions: 3 } }));
    setClaudeBinary = vi.fn();
    vi.mocked(memorySandboxWorks).mockResolvedValue(true);
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/wire-memory-privacy-recovery.test.ts' }));

  it('names a binary below the floor as the cause, not the platform', async () => {
    const w = wire(binary('old', '2.1.300'), [binary('new', '2.1.318')]);
    await w.ready;
    expect(captured.sandboxReady()).toBe(false);
    expect(captured.blocker?.()).toBe('claude-too-old');
    expect(captured.fix?.()).toContain('2.1.300');
  });

  it('is ready with no blocker when the binary meets the floor', async () => {
    const w = wire(binary('ok', '2.1.316'), []);
    await w.ready;
    expect(captured.sandboxReady()).toBe(true);
    expect(captured.blocker?.()).toBeNull();
  });

  it('invalidates measured readiness when the assessed executable is replaced at the same path', async () => {
    const executable = binary('ok', '2.1.316');
    const w = wire(executable, []);
    await w.ready;
    expect(w.sandboxReady()).toBe(true);
    fs.writeFileSync(executable, '#!/bin/sh\necho "2.1.1 (different unverified executable)"\n', { mode: 0o755 });
    expect(w.sandboxReady()).toBe(false);
    expect(captured.sandboxReady('claude-code')).toBe(false);
  });

  it('a binary that will not run is reported as that', async () => {
    const w = wire(path.join(dir, 'gone'), []);
    await w.ready;
    expect(captured.blocker?.()).toBe('claude-missing');
  });

  it('a real sandbox failure stays a sandbox failure, with no Claude repair on offer', async () => {
    vi.mocked(memorySandboxWorks).mockResolvedValue(false);
    const w = wire(binary('ok', '2.1.318'), [binary('new', '2.1.318')]);
    await w.ready;
    expect(captured.blocker?.()).toBe('sandbox');
    const token = tokenIn(w.recovery.ownerMessage());
    expect(token).toHaveLength(43);
    expect(w.recovery.canRepair(token)).toBe(false);
  }, 30_000);

  it('never offers a candidate below the floor', async () => {
    const w = wire(binary('old', '2.1.300'), [binary('alsoold', '2.1.315')]);
    await w.ready;
    expect(w.recovery.canRepair(tokenIn(w.recovery.ownerMessage()))).toBe(false);
  });

  it('the link repairs: config, live sessions and readiness all move, and other config stays', async () => {
    const good = binary('new', '2.1.318');
    const w = wire(binary('old', '2.1.300'), [good]);
    await w.ready;
    expect(await w.recovery.redeem(tokenIn(w.recovery.ownerMessage()))).toBe('fixed');
    expect(config().sessions).toEqual({ claudePath: good, maxSessions: 3 });
    expect(config().memoryPrivacy).toBeUndefined();
    expect(setClaudeBinary).toHaveBeenCalledWith(good);
    expect(captured.sandboxReady()).toBe(true);
    expect(captured.blocker?.()).toBeNull();
  });

  it('a config that will not parse leaves the server up and the agent still refusing', async () => {
    const w = wire(binary('old', '2.1.300'), [binary('new', '2.1.318')]);
    await w.ready;
    const message = w.recovery.ownerMessage();
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), '{ not json');
    expect(await w.recovery.redeem(tokenIn(message))).toBe('not-fixed');
    expect(setClaudeBinary).not.toHaveBeenCalled();
    expect(captured.sandboxReady()).toBe(false);
  });

  it('with no address for the link, the owner gets the manual step and no localhost link', async () => {
    const w = wireMemoryPrivacy({
      projectDir: dir, stateDir: path.join(dir, '.instar'), projectName: 'indra', instarRoot: dir,
      framework: () => 'claude-code', memoryPrivacy: () => ({ enabled: true, ownerUserId: 'justin' }), messaging: () => [],
      claudePath: binary('old', '2.1.300'), claudeCandidates: [binary('new', '2.1.318')],
      sessionManager: { setMemoryPrivacy: () => {}, setClaudeBinary } as unknown as SessionManager,
    });
    await w.ready;
    const text = w.recovery.ownerMessage();
    expect(text).toContain('sessions.claudePath');
    expect(text).not.toContain('localhost');
  });

  it('measures the candidate again at repair time, and changes nothing if it went bad', async () => {
    const good = binary('new', '2.1.318');
    const w = wire(binary('old', '2.1.300'), [good]);
    await w.ready;
    const message = w.recovery.ownerMessage();
    fs.writeFileSync(good, '#!/bin/sh\necho "2.1.1 (Claude Code)"\n', { mode: 0o755 });
    expect(await w.recovery.redeem(tokenIn(message))).toBe('not-fixed');
    expect(config().sessions.claudePath).toBe('/old');
    expect(setClaudeBinary).not.toHaveBeenCalled();
    expect(w.recovery.canRepair(tokenIn(w.recovery.ownerMessage()))).toBe(false);
  });

  const wireFramework = (framework: () => string, extra: Partial<Parameters<typeof wireMemoryPrivacy>[0]> = {}) => wireMemoryPrivacy({
    projectDir: dir, stateDir: path.join(dir, '.instar'), projectName: 'indra', instarRoot: dir,
    framework, memoryPrivacy: () => ({ enabled: true, ownerUserId: 'justin' }), messaging: () => [],
    sessionManager: { setMemoryPrivacy: (w: typeof captured) => { captured = w; }, setClaudeBinary } as unknown as SessionManager,
    ...extra,
  });

  it('does not certify Codex from a version-only Claude shim and a generic sandbox probe', async () => {
    const codexProbe = vi.fn(async () => false);
    const w = wireFramework(() => 'codex-cli', {
      claudePath: binary('claude-shim', '2.1.318'), codexPath: path.join(dir, 'codex'),
      probe: async () => true, codexProbe,
    });
    await w.ready;
    expect(codexProbe).toHaveBeenCalledTimes(1);
    expect(w.sandboxReady()).toBe(false);
    expect(captured.sandboxReady('codex-cli')).toBe(false);
    expect(captured.blocker?.()).toBe('codex-sandbox');
    expect(captured.fix?.()).not.toMatch(/update Claude|sessions\.claudePath/i);
  });

  it('certifies Codex only from its own confinement probe, without requiring Claude', async () => {
    const codexProbe = vi.fn(async () => true);
    const genericProbe = vi.fn(async () => false);
    const w = wireFramework(() => 'codex-cli', {
      claudePath: path.join(dir, 'missing-claude'), codexPath: path.join(dir, 'codex'),
      probe: genericProbe, codexProbe,
    });
    await w.ready;
    expect(codexProbe).toHaveBeenCalledTimes(1);
    expect(genericProbe).not.toHaveBeenCalled();
    expect(w.sandboxReady()).toBe(true);
    expect(captured.sandboxReady('codex-cli')).toBe(true);
    expect(captured.sandboxReady('claude-code')).toBe(false);
    expect(captured.blocker?.()).toBeNull();
  });

  it('withdraws cached Codex readiness immediately when standalone custody eligibility changes', async () => {
    let eligible=true;
    const w=wireFramework(()=> 'codex-cli',{
      codexPath:path.join(dir,'codex'),codexProbe:async()=>true,codexCustodyReady:()=>eligible,
    });
    await w.ready;
    expect(w.sandboxReady('codex-cli')).toBe(true);
    eligible=false;
    expect(w.sandboxReady('codex-cli')).toBe(false);
    expect(captured.sandboxReady('codex-cli')).toBe(false);
    expect(captured.blocker?.()).toBe('codex-custody');
  });
  it('does not run a native Codex probe for a pooled or unknown custody topology', async () => {
    const codexProbe=vi.fn(async()=>true);
    const w=wireFramework(()=> 'codex-cli',{
      codexPath:path.join(dir,'codex'),codexProbe,codexCustodyReady:()=>false,
    });
    await w.ready;
    expect(codexProbe).not.toHaveBeenCalled();expect(w.sandboxReady('codex-cli')).toBe(false);
    expect(captured.blocker?.()).toBe('codex-custody');
  });

  it('never reuses Claude proof when the effective framework changes to Codex', async () => {
    let framework = 'claude-code';
    const w = wireFramework(() => framework, { probe: async () => true });
    await w.ready;
    expect(w.sandboxReady()).toBe(true);
    expect(captured.sandboxReady('codex-cli')).toBe(false);
    framework = 'codex-cli';
    expect(w.sandboxReady()).toBe(false);
    expect(captured.sandboxReady()).toBe(false);
  });

  it('never reuses Codex proof for a Claude session or an unsupported framework', async () => {
    let framework = 'codex-cli';
    const w = wireFramework(() => framework, { codexPath: path.join(dir, 'codex'), codexProbe: async () => true });
    await w.ready;
    expect(w.sandboxReady()).toBe(true);
    framework = 'claude-code';
    expect(w.sandboxReady()).toBe(false);
    expect(captured.sandboxReady('gemini-cli')).toBe(false);
  });

  it('does not publish a Codex proof if the effective framework changes during the probe', async () => {
    let framework = 'codex-cli';
    const w = wireFramework(() => framework, {
      codexPath: path.join(dir, 'codex'),
      codexProbe: async () => { framework = 'claude-code'; return true; },
    });
    await w.ready;
    expect(w.sandboxReady()).toBe(false);
    expect(captured.sandboxReady('codex-cli')).toBe(false);
  });

  it('keeps a failed Codex probe explicit instead of falling back to Claude proof', async () => {
    const w = wireFramework(() => 'codex-cli', {
      claudePath: binary('claude-shim', '2.1.318'), codexPath: path.join(dir, 'codex'),
      probe: async () => true, codexProbe: async () => { throw new Error('probe failed'); },
    });
    await w.ready;
    expect(w.sandboxReady()).toBe(false);
    expect(captured.blocker?.()).toBe('codex-sandbox');
  });

  it('does not certify an unsupported framework from either probe seam', async () => {
    const claudeProbe = vi.fn(async () => true);
    const codexProbe = vi.fn(async () => true);
    const w = wireFramework(() => 'gemini-cli', {
      claudePath: binary('claude-shim', '2.1.318'), codexPath: path.join(dir, 'codex'),
      probe: claudeProbe, codexProbe,
    });
    await w.ready;
    expect(w.sandboxReady()).toBe(false);
    expect(captured.blocker?.()).toBe('framework-unsupported');
    expect(claudeProbe).not.toHaveBeenCalled();
    expect(codexProbe).not.toHaveBeenCalled();
  });
});
