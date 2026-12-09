/**
 * Threadline machine-local pairing policy: the relay resume path must never mint an identity.
 *
 * Spec: docs/specs/threadline-machine-local-pairing-policy.md (Implementation notes: resume never
 * opens a second socket) and docs/specs/a2a-single-agent-identity (§1.1: never fabricate a dead
 * address). The policy tick passes every relay decision change on, including the first `allow`
 * on an ordinary machine, so the resume path runs on every boot. On a machine that joined a mesh
 * but has no agent identity yet, connecting would mint one; resume must refuse instead.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bootstrapThreadline } from '../../src/threadline/ThreadlineBootstrap.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { useHermeticHome } from '../setup/hermetic-home.js';

// HOME → temp: bootstrapThreadline() writes the user-scope ~/.claude.json.
useHermeticHome();

let root: string;
let stateDir: string;
let projectDir: string;
let prevCodexHome: string | undefined;

/** A state dir for a machine that joined a mesh: a registry naming another machine, no identity. */
function joinedMeshStateDir(): string {
  const dir = path.join(root, 'state');
  fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify({ machineId: 'm-self', name: 'self' }));
  fs.mkdirSync(path.join(dir, 'machines'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'machines', 'registry.json'), JSON.stringify({
    version: 1, machines: { 'm-self': { name: 'self', role: 'standby' }, 'm-other': { name: 'other', role: 'awake' } },
  }));
  return dir;
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-resume-guard-'));
  stateDir = joinedMeshStateDir();
  projectDir = path.join(root, 'project');
  fs.mkdirSync(projectDir, { recursive: true });
  prevCodexHome = process.env['CODEX_HOME'];
  process.env['CODEX_HOME'] = path.join(root, 'codex-home');
});

afterEach(() => {
  if (prevCodexHome === undefined) delete process.env['CODEX_HOME'];
  else process.env['CODEX_HOME'] = prevCodexHome;
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/threadline-resume-relay-identity-guard.test.ts' });
});

describe('resumeRelayAfterPolicy on a machine with no agent identity', () => {
  it('refuses with identity-not-provisioned and writes no identity file', async () => {
    const boot = await bootstrapThreadline({
      agentName: 'resume-guard-agent', stateDir, projectDir, port: 4040,
      relayEnabled: true,
      relayUrl: 'ws://127.0.0.1:1/v1/connect', // never reached: nothing may dial
      relayOwner: () => true,
    });
    try {
      expect(boot.identityNotProvisioned()).toBe(true);
      expect(await boot.resumeRelayAfterPolicy()).toBe('identity-not-provisioned');
      expect(fs.existsSync(path.join(stateDir, 'identity.json'))).toBe(false);
      expect(fs.existsSync(path.join(stateDir, 'threadline', 'identity.json'))).toBe(false);
    } finally {
      await boot.shutdown();
    }
  });
});
