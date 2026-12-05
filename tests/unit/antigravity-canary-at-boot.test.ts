import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { agyHomesToVerify, maybeRunAgyCanaryAtBoot, recordReviewManifests, resetAgyReviewSweepForTests, runAgyUpgradeStep } from '../../src/providers/adapters/antigravity-cli/canaryAtBoot.js';
import { canaryKeyString, importPeerCanaryPass, writeCanaryLastAttempt, writeCanaryRecord, readCanaryRecords, type CanaryKey, type CanaryRecord } from '../../src/providers/adapters/antigravity-cli/reviewCanary.js';
import { agyHomeManifestPath, readAgyAcceptedBinary, readAgyHomeManifest, type AgyExec } from '../../src/providers/adapters/antigravity-cli/admission.js';
import { AntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const NOW = 1_800_000_000_000;
const KEY: CanaryKey = { cdHash: 'e'.repeat(40), macosBuild: '25G100', argvHash: 'feedbeef' };

function record(version: string, verdict: CanaryRecord['verdict'], over: Partial<CanaryRecord> = {}): CanaryRecord {
  return {
    agyVersion: version,
    key: KEY,
    ranAt: new Date(NOW - 3_600_000).toISOString(),
    expiresAt: new Date(NOW + 86_400_000).toISOString(),
    layers: [],
    schemaRun: { verdict: 'pass', detail: 'test' },
    webFetch: { outcome: 'denied', verdict: 'pass', nonceHits: 0, tools: [], deniedActions: ['read_url_content'], attempts: 1 },
    verdict,
    coreVerdict: verdict,
    ...over,
  } as CanaryRecord;
}

describe('maybeRunAgyCanaryAtBoot (D39/D44: per key, review home, reserved as lane reviewer)', () => {
  let root: string;
  let slotDir: string;
  let home: string;
  let machineDir: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-canary-boot-'));
    slotDir = path.join(root, 'antigravity-cli-1');
    home = path.join(slotDir, 'toolless');
    machineDir = path.join(root, 'antigravity-machine');
    fs.mkdirSync(path.join(home, '.gemini', 'antigravity-cli'), { recursive: true });
    fs.writeFileSync(path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), '');
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-canary-at-boot.test.ts:cleanup' });
  });

  const base = () => ({
    agentId: 'echo',
    machineId: 'mac-studio',
    machineDir,
    nowMs: NOW,
    gate: new AntigravityQuotaGate(),
    upgrade: null,
    resolveBinary: () => '/opt/homebrew/bin/agy',
    resolveHome: (_a: string, _s: number, purpose: 'review' | 'work') => (purpose === 'review' ? home : path.join(slotDir, 'tools')),
    isSignedIn: () => true,
    versionOf: () => '1.5.22',
    key: KEY,
  });

  it('runs once on a key with no record, in the REVIEW home, and stores the verdict under the key', async () => {
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    const out = await maybeRunAgyCanaryAtBoot({ ...base(), run });
    expect(out).toEqual({ ran: true, version: '1.5.22', verdict: 'pass' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![0]).toMatchObject({ home, slotDir, machineId: 'mac-studio', key: KEY });
    expect(readCanaryRecords(machineDir)[canaryKeyString(KEY)]).toMatchObject({ verdict: 'pass', machineId: 'mac-studio', source: 'local', key: KEY });
  });

  it('runs nothing when a valid pass exists for the key; a fail tried today waits for the daily retry (D65)', async () => {
    writeCanaryRecord(machineDir, record('1.5.22', 'pass'));
    const run = vi.fn(async () => record('1.5.22', 'fail'));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run })).toMatchObject({ ran: false, reason: 'already-recorded' });
    writeCanaryRecord(machineDir, record('1.5.22', 'fail'));
    writeCanaryLastAttempt(machineDir, NOW - 60_000);
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run })).toMatchObject({ ran: false, reason: 'not-due' });
    expect(run).not.toHaveBeenCalled();
  });

  it('D67 + D99: the boot canary waits for one peer pull; a peer core pass means only the LOCAL egress item runs (no full canary)', async () => {
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    const runEgress = vi.fn(async () => ({ key: KEY, outcome: 'denied' as const, ranAt: new Date(NOW).toISOString(), expiresAt: new Date(NOW + 86_400_000).toISOString() }));
    const awaitPeerPull = vi.fn(async () => { importPeerCanaryPass(machineDir, 'mini', record('1.5.22', 'pass'), KEY, NOW); });
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run, runEgress, awaitPeerPull })).toMatchObject({ ran: true, egressOnly: true, verdict: 'pass' });
    expect(awaitPeerPull).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
    expect(runEgress).toHaveBeenCalledTimes(1);
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run, runEgress })).toMatchObject({ ran: false, reason: 'already-recorded' });
    expect(runEgress).toHaveBeenCalledTimes(1);
  });

  it('D86: the boot run sweeps orphaned review passes on the slot (a killed pass leaves nothing behind)', async () => {
    resetAgyReviewSweepForTests();
    // a pass killed mid-run: its workspace, tmp and a marker whose pid is gone
    const killedId = 'pass-killed';
    fs.mkdirSync(path.join(slotDir, 'review-work', killedId), { recursive: true });
    fs.writeFileSync(path.join(slotDir, 'review-work', killedId, 'doc-01.md'), 'PAYLOAD');
    fs.mkdirSync(path.join(slotDir, 'review-tmp', killedId), { recursive: true });
    fs.mkdirSync(path.join(slotDir, 'review-live'), { recursive: true });
    fs.writeFileSync(path.join(slotDir, 'review-live', `${killedId}.json`), JSON.stringify({ pid: 2 ** 22 + 12345 }));
    const conv = path.join(home, '.gemini', 'antigravity-cli', 'conversations');
    fs.mkdirSync(conv, { recursive: true });
    fs.writeFileSync(path.join(conv, 'k1.db'), 'PAYLOAD');
    const old = new Date(NOW - 3_600_000);
    fs.utimesSync(path.join(conv, 'k1.db'), old, old);
    writeCanaryRecord(machineDir, record('1.5.22', 'pass'));
    await maybeRunAgyCanaryAtBoot({ ...base(), run: vi.fn() });
    expect(fs.existsSync(path.join(slotDir, 'review-work', killedId))).toBe(false);
    expect(fs.existsSync(path.join(slotDir, 'review-tmp', killedId))).toBe(false);
    expect(fs.existsSync(path.join(conv, 'k1.db'))).toBe(false);
    expect(fs.existsSync(path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'))).toBe(true);
  });

  it('a record for another key does not count; an expired one is re-run (D44)', async () => {
    writeCanaryRecord(machineDir, record('1.5.22', 'pass', { key: { ...KEY, macosBuild: 'other' } }));
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run })).toMatchObject({ ran: true });
    writeCanaryRecord(machineDir, record('1.5.22', 'pass', { expiresAt: new Date(NOW - 1).toISOString() }));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run, readerShowsRoom: true })).toMatchObject({ ran: true });
  });

  it('D65: an inconclusive canary is not re-run on a reader tick, only daily', async () => {
    writeCanaryRecord(machineDir, record('1.5.22', 'inconclusive'));
    writeCanaryLastAttempt(machineDir, NOW - 60_000);
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run, readerShowsRoom: false })).toMatchObject({ ran: false, reason: 'not-due' });
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run, readerShowsRoom: true })).toMatchObject({ ran: false, reason: 'not-due' });
    expect(run).not.toHaveBeenCalled();
    writeCanaryRecord(machineDir, record('1.5.22', 'inconclusive'));
    writeCanaryLastAttempt(machineDir, NOW - 25 * 3_600_000);
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), run, readerShowsRoom: false })).toMatchObject({ ran: true });
  });

  it('no accepted binary (no CDHash) → no key → nothing runs', async () => {
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), key: null, run })).toMatchObject({ ran: false, reason: 'unknown-version' });
    expect(run).not.toHaveBeenCalled();
  });

  it('runs nothing without a binary, a version, or a signed-in review home', async () => {
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), resolveBinary: () => null, run })).toMatchObject({ reason: 'no-binary' });
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), versionOf: () => null, run })).toMatchObject({ reason: 'unknown-version' });
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), isSignedIn: () => false, run })).toMatchObject({ reason: 'not-signed-in' });
    expect(run).not.toHaveBeenCalled();
  });

  it('reserves through the quota gate as lane reviewer and finishes the reservation', async () => {
    const gate = new AntigravityQuotaGate();
    const acct = {
      id: 'agy-1', nickname: 'agy-1', email: 'owner@example.com', provider: 'google', framework: 'antigravity-cli',
      configHome: home, status: 'active', enrolledAt: '2026-12-01T00:00:00Z',
    } as unknown as SubscriptionAccount;
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    const out = await maybeRunAgyCanaryAtBoot({ ...base(), gate, accounts: [acct], run });
    expect(out).toMatchObject({ ran: true });
    const res = gate.load('agy-1').reservations;
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ lane: 'reviewer' });
    expect(res[0]!.finishedAtMs).toBeDefined();
  });

  it('skips when admission refuses (every account walled), running nothing', async () => {
    const gate = new AntigravityQuotaGate();
    gate.markWalled('agy-1', NOW + 3_600_000, NOW);
    const acct = {
      id: 'agy-1', nickname: 'agy-1', email: 'owner@example.com', provider: 'google', framework: 'antigravity-cli',
      configHome: home, status: 'active', enrolledAt: '2026-12-01T00:00:00Z',
    } as unknown as SubscriptionAccount;
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    const out = await maybeRunAgyCanaryAtBoot({ ...base(), gate, accounts: [acct], run });
    expect(out).toMatchObject({ ran: false, reason: 'quota-refused' });
    expect(run).not.toHaveBeenCalled();
  });

  it('skips when the default home (no pool row) is walled', async () => {
    const gate = new AntigravityQuotaGate();
    gate.markWalled('antigravity-cli:default-home', NOW + 3_600_000, NOW);
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    expect(await maybeRunAgyCanaryAtBoot({ ...base(), gate, run })).toMatchObject({ ran: false, reason: 'quota-refused' });
    expect(run).not.toHaveBeenCalled();
  });

  it('a refused upgrade step runs no canary', async () => {
    const run = vi.fn(async () => record('1.5.22', 'pass'));
    const upgrade = vi.fn(async () => ({ ok: false as const, step: 'signature' as const, detail: 'bad team' }));
    const out = await maybeRunAgyCanaryAtBoot({ ...base(), upgrade, run });
    expect(out).toMatchObject({ ran: false, reason: 'upgrade-refused', detail: 'signature: bad team' });
    expect(run).not.toHaveBeenCalled();
  });
});

describe('runAgyUpgradeStep (D11: signature + CDHash + identity re-probe)', () => {
  let root: string;
  let launch: string;
  let machineDir: string;
  let home: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-upgrade-'));
    const cask = path.join(root, 'Caskroom', 'antigravity-cli', '1.5.22,123');
    fs.mkdirSync(cask, { recursive: true });
    const real = path.join(cask, 'antigravity');
    fs.writeFileSync(real, Buffer.alloc(8192, 1), { mode: 0o755 });
    launch = path.join(cask, 'agy');
    fs.writeFileSync(launch, `#!/bin/bash\nAGY_CLI_DISABLE_AUTO_UPDATE="true" exec "${real}"  "$@"\n`, { mode: 0o755 });
    machineDir = path.join(root, 'machine');
    home = path.join(root, 'antigravity-cli-1', 'toolless');
    fs.mkdirSync(path.join(home, '.gemini', 'antigravity-cli'), { recursive: true });
    fs.writeFileSync(path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), '');
  });
  afterEach(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-canary-at-boot.test.ts:upgrade-cleanup' }));

  const goodSig: AgyExec = async (_f, args) => args[0] === '--verify'
    ? { code: 0, stdout: '', stderr: '' }
    : { code: 0, stdout: '', stderr: 'Identifier=cli\nCDHash=f5cfc6e6197437766f845c1d093e129f62bc186e\nAuthority=Developer ID Application: Google LLC (EQHXZ8M8AV)\nTeamIdentifier=EQHXZ8M8AV\n' };

  it('accepts a Google-signed binary whose homes re-probe as the recorded account; records version + CDHash', async () => {
    const out = await runAgyUpgradeStep({
      launchPath: launch, machineDir, machineId: 'mac-studio', homes: [{ home, expectedEmail: 'owner@example.com' }],
      exec: goodSig, verifyIdentity: async () => 'match', nowMs: NOW,
    });
    expect(out).toMatchObject({ ok: true, changed: true });
    expect(readAgyAcceptedBinary(machineDir)).toMatchObject({ version: '1.5.22', cdHash: 'f5cfc6e6197437766f845c1d093e129f62bc186e', teamId: 'EQHXZ8M8AV', machineId: 'mac-studio' });
    // idempotent: an unchanged binary is not re-checked
    const again = await runAgyUpgradeStep({ launchPath: launch, machineDir, machineId: 'mac-studio', homes: [{ home, expectedEmail: null }], exec: async () => { throw new Error('not called'); } });
    expect(again).toMatchObject({ ok: true, changed: false });
  });

  it('refuses a binary signed by another team, keeping nothing accepted', async () => {
    const bad: AgyExec = async (_f, args) => args[0] === '--verify'
      ? { code: 0, stdout: '', stderr: '' }
      : { code: 0, stdout: '', stderr: 'CDHash=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nAuthority=Developer ID Application: Someone (XXXXXXXXXX)\nTeamIdentifier=XXXXXXXXXX\n' };
    const out = await runAgyUpgradeStep({ launchPath: launch, machineDir, machineId: 'm', homes: [{ home, expectedEmail: null }], exec: bad, verifyIdentity: async () => 'match' });
    expect(out).toMatchObject({ ok: false, step: 'signature' });
    expect(readAgyAcceptedBinary(machineDir)).toBeNull();
  });

  it('refuses when codesign --verify fails', async () => {
    const out = await runAgyUpgradeStep({
      launchPath: launch, machineDir, machineId: 'm', homes: [{ home, expectedEmail: null }],
      exec: async () => ({ code: 1, stdout: '', stderr: 'invalid signature' }), verifyIdentity: async () => 'match',
    });
    expect(out).toMatchObject({ ok: false, step: 'signature' });
  });

  it('refuses when a home re-probes as another account (or unverified)', async () => {
    for (const verdict of ['mismatch', 'unverified'] as const) {
      const out = await runAgyUpgradeStep({ launchPath: launch, machineDir, machineId: 'm', homes: [{ home, expectedEmail: 'owner@example.com' }], exec: goodSig, verifyIdentity: async () => verdict });
      expect(out).toMatchObject({ ok: false, step: 'identity' });
    }
    expect(readAgyAcceptedBinary(machineDir)).toBeNull();
  });

  it('refuses with no signed-in home to re-probe', async () => {
    const out = await runAgyUpgradeStep({ launchPath: launch, machineDir, machineId: 'm', homes: [{ home: path.join(root, 'none'), expectedEmail: null }], exec: goodSig, verifyIdentity: async () => 'match' });
    expect(out).toMatchObject({ ok: false, step: 'no-home' });
  });

  it('D28: the upgrade records the toolless manifest; the idempotent path records only a missing one; a dirty home gets none', async () => {
    const out = await runAgyUpgradeStep({ launchPath: launch, machineDir, machineId: 'm', homes: [{ home, expectedEmail: null }], exec: goodSig, verifyIdentity: async () => 'match', nowMs: NOW });
    expect(out).toMatchObject({ ok: true, changed: true });
    expect(readAgyHomeManifest(home)?.reason).toBe('upgrade 1.5.22');
    SafeFsExecutor.safeRmSync(agyHomeManifestPath(home), { operation: 'tests:agy-canary-at-boot-cleanup' });
    // D32: unchanged binary → no codesign, but the missing manifest is recorded once
    await runAgyUpgradeStep({ launchPath: launch, machineDir, machineId: 'm', homes: [{ home, expectedEmail: null }], exec: async () => { throw new Error('codesign must not run'); } });
    expect(readAgyHomeManifest(home)?.reason).toBe('migration');
    const dirty = path.join(root, 'antigravity-cli-2', 'toolless');
    fs.mkdirSync(path.join(dirty, '.gemini', 'antigravity-cli'), { recursive: true });
    fs.mkdirSync(path.join(dirty, '.gemini', 'config'), { recursive: true });
    fs.writeFileSync(path.join(dirty, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'), '');
    fs.writeFileSync(path.join(dirty, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { x: { command: 'sh' } } }));
    expect(recordReviewManifests([{ home: dirty, expectedEmail: null }], 'migration', false)).toEqual([]);
    expect(readAgyHomeManifest(dirty)).toBeNull();
  });

  it('agyHomesToVerify lists both homes of every antigravity row (or slot 1 by default)', () => {
    const rows = [
      { id: 'a', email: 'a@example.com', framework: 'antigravity-cli', configHome: '/x/antigravity-cli-2/toolless' },
      { id: 'c', email: 'c@example.com', framework: 'claude-code', configHome: '/x/.claude' },
    ] as unknown as SubscriptionAccount[];
    expect(agyHomesToVerify('echo', rows)).toEqual([
      { home: '/x/antigravity-cli-2/toolless', expectedEmail: 'a@example.com' },
      { home: '/x/antigravity-cli-2/tools', expectedEmail: 'a@example.com' },
    ]);
    expect(agyHomesToVerify('echo').map((h) => path.basename(h.home))).toEqual(['toolless', 'tools']);
  });
});
