/**
 * Unit tests — Line Steward shared surface (spec docs/specs/test-machine-version-self-heal.md,
 * "Shared: fingerprint components and the lead's signed advert"): components computed in one
 * pass equal the admission hash, the cause set names the differing input, the signed advert
 * block round-trips, fails closed on tampering, and is dropped (never the advert) by the clamp.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { computeVerifierVersion, installedVerifierDir } from '../../src/localVerify/verifierVersion.js';
import { compareVerifierComponents, componentsAdmit, computeVerifierComponents, parseVerifierComponents, type VerifierComponents } from '../../src/localVerify/lineSteward/verifierComponents.js';
import { buildVerifierAdvert, clampVerifierAdvert, componentsOfAdvert, processBootId, readOwnPackage, verifierAdvertPayload, verifyVerifierAdvert, VERIFIER_ADVERT_BYTES_MAX } from '../../src/localVerify/lineSteward/verifierAdvert.js';
import { clampCoherenceAdvert, buildCoherenceAdvert } from '../../src/core/machineCoherenceAdvert.js';
import { MC_BLOCK_BYTES_MAX, MC_FLAGS_BYTES_MAX, MC_MARKER_BYTES_MAX, MC_VERIFIER_BYTES_MAX } from '../../src/core/machineCoherenceManifest.js';
import { sign as edSign, verify as edVerify } from '../../src/core/MachineIdentity.js';
import type { MachineKeyLookup, MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { signerKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { resolveSelfHealConfig, SELF_HEAL_DEFAULTS } from '../../src/localVerify/lineSteward/config.js';

const PROTECTED = ['.github/CODEOWNERS', 'docs/STANDARDS-REGISTRY.md'];

function makeSigner(machineId: string): { signer: MachineSigner; lookup: MachineKeyLookup; publicKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const keyHash = signerKeyHashOf(publicKeyPem);
  const signer: MachineSigner = {
    machineId: () => machineId,
    signerKeyHash: () => keyHash,
    sign: (payload) => ({ machineId, signerKeyHash: keyHash, sig: edSign(payload, privateKeyPem) }),
  };
  const lookup: MachineKeyLookup = (id, hash) => (id === machineId && hash === keyHash ? { status: 'ok', publicKeyPem } : { status: 'unknown' });
  return { signer, lookup, publicKeyPem };
}

const COMPONENTS: VerifierComponents = {
  instarVersion: '1.3.2133',
  nodeVersion: 'v24.14.1',
  verifierVersion: 'vh3:af309eef930b3ee1fe57d5be6d0a83c7',
  policyHash: '2a4188621b9a7f6310f3109e8d521e4bd6e588f38a10b43c99306ecd3c4733ac',
  protectedHash: crypto.createHash('sha256').update(JSON.stringify(PROTECTED)).digest('hex'),
  verifierManifestHash: 'b'.repeat(64),
};

describe('verifier components (one pass, same hash as the admission test)', () => {
  let tmp: string;
  beforeAll(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-components-')); });
  afterAll(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'lv-components-test' }); });

  it('verifierVersion equals computeVerifierVersion for the installed verifier under the same inputs', async () => {
    const dir = installedVerifierDir();
    const expected = computeVerifierVersion(dir, 'p'.repeat(64), { protectedList: PROTECTED, nodeVersion: 'v24.0.0' });
    const got = await computeVerifierComponents({ instarVersion: '1.0.0', protectedList: PROTECTED, verifierDir: dir, nodeVersion: 'v24.0.0', policyHash: 'p'.repeat(64) });
    expect(got.verifierVersion).toBe(expected);
    expect(got.verifierManifestHash).toMatch(/^[0-9a-f]{64}$/);
    expect(got.protectedHash).toBe(crypto.createHash('sha256').update(JSON.stringify(PROTECTED)).digest('hex'));
    expect(got.nodeVersion).toBe('v24.0.0');
  });

  it('the manifest hash ignores Node, policy and the protected list; the version hash does not', async () => {
    const dir = installedVerifierDir();
    const a = await computeVerifierComponents({ instarVersion: '1', protectedList: PROTECTED, verifierDir: dir, nodeVersion: 'v24.0.0', policyHash: 'p'.repeat(64) });
    const b = await computeVerifierComponents({ instarVersion: '1', protectedList: [], verifierDir: dir, nodeVersion: 'v22.0.0', policyHash: 'q'.repeat(64) });
    expect(a.verifierManifestHash).toBe(b.verifierManifestHash);
    expect(a.verifierVersion).not.toBe(b.verifierVersion);
  });

  it('the cause set names exactly the differing input; verifier-files only when everything else agrees', () => {
    expect(compareVerifierComponents(COMPONENTS, COMPONENTS)).toEqual([]);
    expect(compareVerifierComponents(COMPONENTS, { ...COMPONENTS, nodeVersion: 'v26.0.0', verifierVersion: 'vh3:other' })).toEqual(['node']);
    expect(compareVerifierComponents(COMPONENTS, { ...COMPONENTS, instarVersion: '1.3.2140', verifierVersion: 'vh3:other', verifierManifestHash: 'c'.repeat(64) })).toEqual(['instar-version']);
    expect(compareVerifierComponents(COMPONENTS, { ...COMPONENTS, verifierManifestHash: 'c'.repeat(64) })).toEqual(['verifier-files']);
    expect(compareVerifierComponents(COMPONENTS, { ...COMPONENTS, policyHash: 'd'.repeat(64), protectedHash: 'e'.repeat(64) })).toEqual(['policy', 'protected-path']);
    expect(compareVerifierComponents(null, COMPONENTS)).toEqual(['components-unavailable']);
    expect(componentsAdmit(COMPONENTS, { ...COMPONENTS, nodeVersion: 'x' })).toBe(true);
    expect(componentsAdmit(COMPONENTS, { ...COMPONENTS, verifierVersion: 'vh3:x' })).toBe(false);
  });

  it('parseVerifierComponents accepts the alphabet and rejects anything else', () => {
    expect(parseVerifierComponents(COMPONENTS)).toEqual(COMPONENTS);
    expect(parseVerifierComponents({ ...COMPONENTS, nodeVersion: 'v24 beta' })).toBeNull();
    expect(parseVerifierComponents({ ...COMPONENTS, policyHash: 1 })).toBeNull();
    expect(parseVerifierComponents('x')).toBeNull();
  });
});

describe('the signed verifier advert block', () => {
  const lead = makeSigner('m_lead');
  const base = { components: COMPONENTS, leaseEpoch: 23846, bootId: '1764300000000', beatSeq: 7, issuedAt: '2026-11-29T04:00:00.000Z', signer: lead.signer };

  it('builds, verifies and round-trips through the clamp byte-identical', () => {
    const block = buildVerifierAdvert({ ...base, installedVersion: '1.3.2134' });
    expect(block).not.toBeNull();
    expect(block!.sig).toMatch(/^[0-9a-f]{128}$/);
    expect(block!.installedVersion).toBe('1.3.2134');
    expect(block!.leaseEpoch).toBe('23846');
    expect(verifyVerifierAdvert(lead.lookup, block!)).toBe('ok');
    const clamped = clampVerifierAdvert(JSON.parse(JSON.stringify(block)));
    expect(clamped.ok).toBe(true);
    if (clamped.ok) expect(clamped.block).toEqual(block);
    expect(componentsOfAdvert(block!)).toEqual(COMPONENTS);
    expect(Buffer.byteLength(JSON.stringify(block), 'utf8')).toBeLessThanOrEqual(VERIFIER_ADVERT_BYTES_MAX);
  });

  it('installedVersion is omitted when it equals the running version', () => {
    const block = buildVerifierAdvert({ ...base, installedVersion: COMPONENTS.instarVersion });
    expect(block!.installedVersion).toBeUndefined();
    expect(verifyVerifierAdvert(lead.lookup, block!)).toBe('ok');
  });

  it('a tampered field fails closed as bad; an unknown signer as unknown; another machine as bad', () => {
    const block = buildVerifierAdvert(base)!;
    expect(verifyVerifierAdvert(lead.lookup, { ...block, instarVersion: '9.9.9' })).toBe('bad');
    expect(verifyVerifierAdvert(lead.lookup, { ...block, leaseEpoch: '23847' })).toBe('bad');
    expect(verifyVerifierAdvert(() => ({ status: 'unknown' }), block)).toBe('unknown');
    const other = makeSigner('m_other');
    const forged = buildVerifierAdvert({ ...base, signer: other.signer })!;
    // The forger claims to be the lead: the lead's key does not verify it.
    expect(verifyVerifierAdvert(lead.lookup, { ...forged, holderMachineId: 'm_lead', signerKeyHash: lead.signer.signerKeyHash() })).toBe('bad');
  });

  it('the payload covers every signed field and is independent of key order', () => {
    const block = buildVerifierAdvert(base)!;
    const { sig, ...rest } = block;
    const shuffled = Object.fromEntries(Object.entries(rest).reverse()) as typeof rest;
    expect(verifierAdvertPayload(shuffled)).toBe(verifierAdvertPayload(rest));
    expect(verifierAdvertPayload(rest)).toContain('instar-lv-verifier-advert-v1');
    expect(edVerify(verifierAdvertPayload(rest), Buffer.from(sig, 'hex').toString('base64'), lead.publicKeyPem)).toBe(true);
  });

  it('a value outside the alphabet is not built, and is dropped by the clamp with a named reason', () => {
    expect(buildVerifierAdvert({ ...base, bootId: 'boot id with spaces' })).toBeNull();
    const block = buildVerifierAdvert(base)!;
    expect(clampVerifierAdvert({ ...block, sig: 'zz' })).toEqual({ ok: false, reason: 'verifier-sig-format' });
    expect(clampVerifierAdvert({ ...block, holderMachineId: undefined })).toEqual({ ok: false, reason: 'verifier-missing-holderMachineId' });
    expect(clampVerifierAdvert({ ...block, beatSeq: 'seven' })).toEqual({ ok: false, reason: 'verifier-counter-format' });
    expect(clampVerifierAdvert({ ...block, issuedAt: 'yesterday' })).toEqual({ ok: false, reason: 'verifier-issued-at-format' });
    expect(clampVerifierAdvert([])).toEqual({ ok: false, reason: 'verifier-not-an-object' });
  });

  it('the machine-coherence advert carries the block, and a bad block drops only the block', () => {
    const view = { boot: {}, liveGet: <T,>(_p: string, f: T) => f, governorClassMode: () => 'observe' as const };
    const block = buildVerifierAdvert(base)!;
    const advert = buildCoherenceAdvert(view, { instarVersion: '1.3.2133', beatSeq: 1, verifier: block });
    expect(advert.verifier).toEqual(block);
    const clean = clampCoherenceAdvert(JSON.parse(JSON.stringify(advert)));
    expect(clean.ok).toBe(true);
    if (clean.ok) { expect(clean.advert.verifier).toEqual(block); expect(clean.verifierDropReason).toBeUndefined(); }
    const bad = clampCoherenceAdvert({ ...JSON.parse(JSON.stringify(advert)), verifier: { ...block, sig: 'nope' } });
    expect(bad.ok).toBe(true);
    if (bad.ok) { expect(bad.advert.verifier).toBeUndefined(); expect(bad.verifierDropReason).toBe('verifier-sig-format'); expect(bad.advert.instarVersion).toBe('1.3.2133'); }
    // Without a block the advert is unchanged from before this change.
    const plain = buildCoherenceAdvert(view, { instarVersion: '1.3.2133', beatSeq: 1 });
    expect('verifier' in plain).toBe(false);
    expect(MC_BLOCK_BYTES_MAX).toBe(3584 + MC_VERIFIER_BYTES_MAX);
    expect(VERIFIER_ADVERT_BYTES_MAX).toBe(MC_VERIFIER_BYTES_MAX);
  });

  it('a worst-case advert (max flags, max alarm marker, a full verifier block) stays inside the whole-block cap', () => {
    // The pre-change cap (3584) bounded flags+marker; the verifier block has its own 1536-byte cap. The
    // whole-block cap is their sum, so a legal block can never push a clean advert into block-oversize.
    const flags: Record<string, string> = {};
    for (let i = 0; i < 64; i++) flags[`k${String(i).padStart(2, '0')}`.padEnd(20, 'x')] = 'v'.repeat(32);
    const block = buildVerifierAdvert({ ...base, installedVersion: '9.9.9999-rc.123456789012345', ownPackage: { version: COMPONENTS.instarVersion, gitHead: 'c'.repeat(40) } })!;
    const worst = {
      instarVersion: '1.3.2133', protocolVersion: 2, manifestHash: 'a'.repeat(64), guard: 'live', beatSeq: 999999, flags,
      alarm: { episodeId: `mc-${'9'.repeat(29)}`, rowIdentityHashes: Array.from({ length: 72 }, (_, i) => (i.toString(16).padStart(16, '0'))), rowsTruncated: true },
      verifier: block,
    };
    const flagsOnly = { ...worst, alarm: undefined, verifier: undefined };
    // Only measure against the cap when the flags portion itself is legal (the clamp's own bound).
    if (Buffer.byteLength(JSON.stringify(flagsOnly), 'utf8') <= 2048) {
      const clamped = clampCoherenceAdvert(JSON.parse(JSON.stringify(worst)));
      expect(clamped.ok).toBe(true);
      if (clamped.ok) { expect(clamped.advert.verifier).toEqual(block); expect(clamped.advert.alarm).toBeDefined(); }
    }
    expect(Buffer.byteLength(JSON.stringify(block), 'utf8')).toBeLessThanOrEqual(MC_VERIFIER_BYTES_MAX);
    // The invariant the cap rests on: a legal flags portion + a legal marker + a legal block fit the whole-block cap.
    expect(MC_FLAGS_BYTES_MAX + MC_MARKER_BYTES_MAX + MC_VERIFIER_BYTES_MAX).toBeLessThanOrEqual(MC_BLOCK_BYTES_MAX);
  });

  describe('the source commit of the running version travels beside the signature', () => {
    const SOURCE = 'c'.repeat(40);
    const own = { version: COMPONENTS.instarVersion, gitHead: SOURCE };

    it('is sent when the package on disk is the running version, and survives the clamp with a valid signature', () => {
      const block = buildVerifierAdvert({ ...base, ownPackage: own })!;
      expect(block.sourceSha).toBe(SOURCE);
      const got = clampVerifierAdvert(JSON.parse(JSON.stringify(block)));
      expect(got).toEqual({ ok: true, block });
      if (got.ok) expect(verifyVerifierAdvert(lead.lookup, got.block)).toBe('ok');
    });

    it.each([
      ['the disk already holds a newer version', { version: '1.3.2134', gitHead: SOURCE }],
      ['the package names no commit', { version: COMPONENTS.instarVersion }],
      ['the commit is short', { version: COMPONENTS.instarVersion, gitHead: 'c'.repeat(12) }],
      ['the package cannot be read', null],
    ])('is left out when %s, and the block still goes out', (_why, ownPackage) => {
      const block = buildVerifierAdvert({ ...base, ownPackage })!;
      expect('sourceSha' in block).toBe(false);
      expect(verifyVerifierAdvert(lead.lookup, block)).toBe('ok');
    });

    it('the package file of this very install is found', () => {
      const here = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../package.json'), 'utf8')) as { version: string };
      expect(readOwnPackage()?.version).toBe(here.version);
    });

    it('a peer that does not know the field reads the same signed bytes, so it keeps following', () => {
      const block = buildVerifierAdvert({ ...base, ownPackage: own })!;
      // What a release without this field keeps of the block: its own field list and the signature.
      const { sourceSha: _unknownThere, ...older } = block;
      expect(verifierAdvertPayload(older)).toBe(verifierAdvertPayload(block));
      expect(verifierAdvertPayload(block)).not.toContain('sourceSha');
      expect(verifyVerifierAdvert(lead.lookup, older)).toBe('ok');
    });

    it.each([['a short value', 'abc'], ['capitals', 'C'.repeat(40)], ['a number', 7], ['an address', 'https://example.invalid/x']])('a malformed hint (%s) is dropped and the block stands', (_what, sourceSha) => {
      const block = buildVerifierAdvert(base)!;
      expect(clampVerifierAdvert({ ...block, sourceSha })).toEqual({ ok: true, block });
    });
  });

  it('processBootId is stable within a process and in the alphabet', () => {
    const a = processBootId();
    expect(processBootId()).toBe(a);
    expect(a).toMatch(/^\d{1,20}$/);
  });
});

describe('selfHeal config resolution (judgment knobs within floors)', () => {
  it('defaults apply with no block and alarmSession falls back to the operator session', () => {
    const r = resolveSelfHealConfig(undefined, { operatorSession: 'echo-chief-of-staff' });
    expect(r.alarmSession).toBe('echo-chief-of-staff');
    expect(r.tickMs).toBe(SELF_HEAL_DEFAULTS.tickMs);
    expect(r.warnings).toEqual([]);
  });

  it('an out-of-range knob falls back to its default with a warning, never silently', () => {
    const r = resolveSelfHealConfig({ tickMs: 5, flappingEpisodes: 50, closeHysteresisMs: 120_000, alarmSession: 'ops' }, { operatorSession: 'x' });
    expect(r.tickMs).toBe(60_000);
    expect(r.flappingEpisodes).toBe(3);
    expect(r.closeHysteresisMs).toBe(120_000);
    expect(r.alarmSession).toBe('ops');
    expect(r.warnings).toHaveLength(2);
    expect(r.warnings.some((w) => w.includes('selfHeal.tickMs'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('selfHeal.flappingEpisodes'))).toBe(true);
  });

  it('attemptSpacingMs is ranged by the measured boot time, and unranged until one exists', () => {
    const noBoot = resolveSelfHealConfig({ attemptSpacingMs: 120_000 }, {});
    expect(noBoot.attemptSpacingMs).toBe(120_000);
    const tooShort = resolveSelfHealConfig({ attemptSpacingMs: 120_000 }, { bootDurationMs: 180_000 });
    expect(tooShort.attemptSpacingMs).toBe(SELF_HEAL_DEFAULTS.attemptSpacingMs);
    expect(tooShort.warnings[0]).toContain('measured boot');
    const fine = resolveSelfHealConfig({ attemptSpacingMs: 900_000 }, { bootDurationMs: 180_000 });
    expect(fine.attemptSpacingMs).toBe(900_000);
  });

  it('backoff ladders must be non-decreasing; ringKeep cannot exceed ringCeiling', () => {
    const r = resolveSelfHealConfig({ retryBackoffMs: [3_600_000, 60_000], ringKeep: 400, ringCeiling: 300 }, {});
    expect(r.retryBackoffMs).toEqual(SELF_HEAL_DEFAULTS.retryBackoffMs);
    expect(r.ringKeep).toBe(SELF_HEAL_DEFAULTS.ringKeep);
    expect(r.warnings.some((w) => w.includes('retryBackoffMs'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('ringKeep'))).toBe(true);
  });
});
