import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { genesisHoldVerdict, GENESIS_HOLD_FILE, UNDONE_FILE, type VerifiedRecreateApproval } from '../../src/core/GraphGenesisHold.js';

const ME = 'm_creator', MEMBERS = ['m_creator', 'm_b', 'm_c', 'm_d', 'm_e'];
const approval = (over: Partial<VerifiedRecreateApproval> = {}): VerifiedRecreateApproval => ({ manifestHash: 'h1', creatorMachineId: ME, memberIds: [...MEMBERS].reverse(), verified: true, ...over });

describe('graph-owner-groups-recreate genesis hold (fail-closed predicate)', () => {
  let stateDir: string;
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'genesis-hold-')); fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true }); });
  const holdFile = () => fs.writeFileSync(path.join(stateDir, GENESIS_HOLD_FILE), '{}');
  const verdict = (config: Record<string, unknown> | undefined, a: VerifiedRecreateApproval | null = null, lease = true) =>
    genesisHoldVerdict({ stateDir, machineId: ME, readGraphConfig: () => config, holdsCurrentLease: () => lease, approval: a });

  it('after an undo on this machine, an approved genesis is refused even under a matching marker; ordinary visits are unaffected', () => {
    fs.mkdirSync(path.join(stateDir, 'state', 'graph-owner-recreate'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, UNDONE_FILE), '{"v":1}');
    expect(verdict({ genesisApprovalManifestHash: 'h1', genesisMembers: MEMBERS }, approval())).toEqual({ held: true, admitted: false, reason: 'graph-genesis-undone' });
    expect(verdict({})).toEqual({ held: false });
  });
  it('an undo record refuses only its own run: a later run with a new id is admitted', () => {
    fs.mkdirSync(path.join(stateDir, 'state', 'graph-owner-recreate'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, UNDONE_FILE), JSON.stringify({ v: 1, runId: 'run-old' }));
    const marker = { genesisApprovalManifestHash: 'h1', genesisMembers: MEMBERS };
    expect(verdict(marker, approval({ runId: 'run-old' }))).toMatchObject({ admitted: false, reason: 'graph-genesis-undone' });
    expect(verdict(marker, approval({ runId: 'run-new' }))).toEqual({ held: true, admitted: true });
  });
  it('neither file nor marker: not held', () => {
    expect(verdict({})).toEqual({ held: false });
  });
  it('file only: every call refused, an approved one too', () => {
    holdFile();
    expect(verdict({})).toEqual({ held: true, admitted: false, reason: 'graph-genesis-held' });
    expect(verdict({ genesisMembers: MEMBERS }, approval())).toMatchObject({ admitted: false });
  });
  it('marker plus a matching verified approval: admitted, with or without the file', () => {
    const config = { genesisApprovalManifestHash: 'h1', genesisMembers: MEMBERS };
    expect(verdict(config, approval())).toEqual({ held: true, admitted: true });
    holdFile();
    expect(verdict(config, approval())).toEqual({ held: true, admitted: true });
  });
  it.each([
    ['no approval (an ordinary dashboard visit)', null, true],
    ['an unverified approval', approval({ verified: false }), true],
    ['a different manifest', approval({ manifestHash: 'h2' }), true],
    ['another creator', approval({ creatorMachineId: 'm_b' }), true],
    ['different members', approval({ memberIds: ['m_creator', 'm_b'] }), true],
    ['the lease lost', approval(), false],
  ])('marker with %s: refused', (_label, a, lease) => {
    expect(verdict({ genesisApprovalManifestHash: 'h1', genesisMembers: MEMBERS }, a as VerifiedRecreateApproval | null, lease as boolean)).toMatchObject({ held: true, admitted: false, reason: 'graph-genesis-held' });
  });
  it('config unreadable: refused', () => {
    expect(genesisHoldVerdict({ stateDir, machineId: ME, readGraphConfig: () => { throw new Error('unreadable'); }, holdsCurrentLease: () => true, approval: approval() }))
      .toEqual({ held: true, admitted: false, reason: 'graph-genesis-hold-config-unreadable' });
  });
  it('marker with genesisMembers missing: refused', () => {
    expect(verdict({ genesisApprovalManifestHash: 'h1' }, approval())).toMatchObject({ admitted: false });
  });
});
