/**
 * accessEvidenceBoot — the server.ts boot step (docs/specs/access-evidence-observe.md §2).
 * server.ts calls it with plain values, so both sides of the gate and the failure path are
 * proved here: off builds and registers nothing; on registers the kind and builds a runtime
 * whose route deps carry the store and observer; a build failure warns and returns null.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { afterEach, describe, expect, it } from 'vitest';
import { accessEvidenceRouteDeps, bootAccessEvidence, registerAccessEvidenceKind } from '../../src/core/accessEvidenceBoot.js';

const dirs: string[] = [];
const runtimes: Array<{ stop: () => void }> = [];
afterEach(() => {
  for (const r of runtimes.splice(0)) r.stop();
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/access-evidence-boot.test.ts' });
});

function tmpConfig(enabled: boolean | undefined) {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-boot-'));
  dirs.push(projectDir);
  const stateDir = path.join(projectDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  return { projectDir, stateDir, developmentAgent: false, accessEvidence: enabled === undefined ? undefined : { enabled } };
}

function bootInput(config: ReturnType<typeof tmpConfig>, lines: string[], warns: string[]) {
  return {
    config, machineIds: [null, 'm_test'], coordinatorIdentity: null, hostname: 'h', hlcClock: null,
    listPoolAccountIds: () => ['acct-1'], intelligence: null, emitter: null, journal: null, peerStreams: null,
    log: (l: string) => lines.push(l), warn: (w: string) => warns.push(w),
  };
}

describe('accessEvidenceBoot', () => {
  it('off (fleet default): registers no kind and builds nothing', async () => {
    const registered: unknown[] = [];
    const config = tmpConfig(undefined);
    await registerAccessEvidenceKind({ register: (r) => registered.push(r) }, config);
    expect(registered).toHaveLength(0);
    const lines: string[] = []; const warns: string[] = [];
    expect(await bootAccessEvidence(bootInput(config, lines, warns))).toBeNull();
    expect(lines).toHaveLength(0);
    expect(accessEvidenceRouteDeps(null)).toBeNull();
  });

  it('explicit on: registers the action-evidence kind and builds a started runtime with route deps', async () => {
    const registered: Array<{ kind?: string }> = [];
    const config = tmpConfig(true);
    await registerAccessEvidenceKind({ register: (r) => registered.push(r as { kind?: string }) }, config);
    expect(registered.map((r) => r.kind)).toEqual(['action-evidence']);
    const lines: string[] = []; const warns: string[] = [];
    const rt = await bootAccessEvidence(bootInput(config, lines, warns));
    expect(rt).not.toBeNull();
    runtimes.push(rt!);
    expect(rt!.machineId).toBe('m_test');
    expect(warns).toEqual([]);
    expect(lines.some((l) => l.includes('Access evidence enabled'))).toBe(true);
    const deps = accessEvidenceRouteDeps(rt);
    expect(deps).toMatchObject({ store: rt!.store, observer: rt!.observer, machineId: 'm_test' });
    expect(deps!.owner()).toBe('*');
  });

  it('falls back to a host id when no machine id is known', async () => {
    const config = tmpConfig(true);
    const rt = await bootAccessEvidence({ ...bootInput(config, [], []), machineIds: [undefined, ''] });
    runtimes.push(rt!);
    expect(rt!.machineId).toBe('m_host_h');
  });

  it('a build failure warns and returns null instead of throwing into boot', async () => {
    const config = tmpConfig(true);
    Object.defineProperty(config, 'stateDir', { get: () => { throw new Error('state dir unreadable'); } });
    const warns: string[] = [];
    expect(await bootAccessEvidence(bootInput(config, [], warns))).toBeNull();
    expect(warns.some((w) => w.includes('not started this boot'))).toBe(true);
  });
});
