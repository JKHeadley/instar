/** Real public identities, instance lock and cross-process topology exclusion.
 * Synthetic Team/HTTP records are wiring evidence, never native/handset proof. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import express from 'express';
import request from 'supertest';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { loadMachineSigner, identityKeyLookup } from '../../src/core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { MobilePairingService, deviceAuthenticator } from '../../src/server/mobilePairingRoutes.js';
import { createTeamRouter } from '../../src/server/teamRoutes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { FencedLease } from '../../src/core/FencedLease.js';
import { LocalLeaseStore } from '../../src/core/LocalLeaseStore.js';
import { GitLeaseStore } from '../../src/core/GitLeaseStore.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { writeConfigAtomic } from '../../src/core/BootSelfKnowledge.js';
import { GraphCustodyBootstrapStore } from '../../src/core/GraphCustodyBootstrap.js';
import { ConversationGraphDefault } from '../../src/server/ConversationGraphDefault.js';
import { ConversationGraphReplicationRuntime } from '../../src/server/ConversationGraphReplicationRuntime.js';
import {
  CODEX_SINGLE_HOST_SEAL, CODEX_SINGLE_HOST_PIN, CODEX_SINGLE_HOST_TOPOLOGY_LOCK,
  CODEX_SINGLE_HOST_GRAPH_RESERVATION,
  sealCodexSingleHostCustody, readCodexSingleHostCustodySnapshot,
  readCodexSingleHostBootDisposition,
  withCodexSingleHostTopologyMutation, withCodexSingleHostTopologyMutationAsync,
  type CodexSingleHostTopologyToken,
} from '../../src/core/codexSingleHostCustody.js';

describe('sealed single-host custody authority', () => {
  let base: string, root: string, lock: SingleInstanceLock, identities: MachineIdentityManager;
  const config = () => ({ memoryPrivacy: { enabled: true, codexSingleHostCustody: { provision: true, requestId: 'fixture-request-one-shot-1234' } },
    multiMachine: { enabled: false, autoFailover: false, sessionPool: { enabled: false } }, updates: {autoApply:false} });
  const input = () => ({ stateDir: root, config: config(), instanceLock: lock });
  const children = new Set<ChildProcess>();
  beforeEach(async () => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'single-host-custody-')));
    root = path.join(base, '.instar'); fs.mkdirSync(root, { mode: 0o700 });
    fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(config()),{mode:0o600});
    identities = new MachineIdentityManager(root); await identities.generateIdentity({ name: 'Synthetic local', role: 'awake' });
    lock = new SingleInstanceLock({ stateDir: root, env: {} });
    expect(await lock.acquire()).toMatchObject({ acquired: true }); expect(lock.revalidate()).toBe(true);
  });
  afterEach(() => {
    for (const child of children) child.kill('SIGKILL'); children.clear();
    vi.restoreAllMocks(); lock?.release();
    SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'tests/unit/codex-single-host-custody.cleanup' });
  });
  const exists = (relative: string) => fs.existsSync(path.join(root, relative));
  const mutate = (operation: Parameters<typeof withCodexSingleHostTopologyMutation>[1], prospective: unknown = null) => {
    let wrote = false;
    expect(() => withCodexSingleHostTopologyMutation(root, operation, prospective, () => { wrote = true; })).toThrow();
    expect(wrote).toBe(false);
  };
  it('pins one immutable generation with a genuine local signer and held instance lock', () => {
    const admitted = sealCodexSingleHostCustody(input());
    expect(admitted.machineId).toBe(identities.loadIdentity().machineId);
    expect(admitted.generation).toMatch(/^[a-f0-9]{64}$/);
    expect(readCodexSingleHostCustodySnapshot(input())).toEqual(admitted);
    expect(loadMachineSigner(root)?.machineId()).toBe(admitted.machineId);
    expect(() => sealCodexSingleHostCustody(input())).toThrow();
    expect(readCodexSingleHostCustodySnapshot(input())).toEqual(admitted);
  });
  it('classifies only positively absent authority and absent owner request as untouched',()=>{
    expect(readCodexSingleHostBootDisposition(input())).toBe('refused');
    const ordinary={memoryPrivacy:{enabled:true},multiMachine:{enabled:false,autoFailover:false},updates:{autoApply:false}};
    fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(ordinary));
    expect(readCodexSingleHostBootDisposition({...input(),config:ordinary})).toBe('untouched');
    fs.writeFileSync(path.join(root,'config.json'),'{');
    expect(readCodexSingleHostBootDisposition({...input(),config:ordinary})).toBe('refused');
  });
  it.each(['pin-only','disk-policy-drift','held-topology-lock'] as const)('refuses actual Coordinator.start with %s before startup writes or remote activation',kind=>{
    sealCodexSingleHostCustody(input());
    if(kind==='pin-only')SafeFsExecutor.safeUnlinkSync(path.join(root,CODEX_SINGLE_HOST_SEAL),{operation:'tests/unit/codex-single-host-custody.pin-only'});
    if(kind==='disk-policy-drift'){
      const changed=config();changed.updates.autoApply=true;
      fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(changed));
    }
    if(kind==='held-topology-lock')fs.mkdirSync(path.join(root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK),{mode:0o700});
    expect(readCodexSingleHostBootDisposition(input())).toBe('refused');
    const coordinator=new MultiMachineCoordinator(new StateManager(root),{stateDir:root,multiMachine:config().multiMachine as never,
      singleHostCustodySnapshot:()=>readCodexSingleHostCustodySnapshot(input()),
      singleHostCustodyDisposition:()=>readCodexSingleHostBootDisposition(input())});
    const registry=fs.readFileSync(identities.registryPath);
    const write=vi.spyOn(fs,'writeFileSync'),rename=vi.spyOn(fs,'renameSync'),interval=vi.spyOn(globalThis,'setInterval');
    try{
      expect(()=>coordinator.start()).toThrow('single-host-custody-startup-unavailable');
      expect(coordinator.enabled).toBe(false);expect(write).not.toHaveBeenCalled();
      expect(rename).not.toHaveBeenCalled();expect(interval).not.toHaveBeenCalled();
      expect(fs.readFileSync(identities.registryPath)).toEqual(registry);
    }finally{write.mockRestore();rename.mockRestore();interval.mockRestore();}
  });
  it.each(['peer-identity','local-identity','pairing','pool','graph'] as const)('refuses %s before its callback under the seal', operation => {
    sealCodexSingleHostCustody(input()); mutate(operation);
  });
  it('permits only harmless local registry metadata and freezes lease, unknown fields and authority', () => {
    sealCodexSingleHostCustody(input());
    const prior = identities.loadRegistry(), id = identities.loadIdentity().machineId;
    const harmless = structuredClone(prior); harmless.machines[id]!.nickname = 'Local Fixture';
    expect(withCodexSingleHostTopologyMutation(root, 'registry', harmless, () => 'allowed')).toBe('allowed');
    const peer = structuredClone(prior); peer.machines['m_' + '1'.repeat(32)] = { ...peer.machines[id]! };
    mutate('registry', peer);
    for (const change of [
      { ...prior, extraAuthority: true },
      { ...prior, lease: { holder: id, epoch: 999 } },
      { ...prior, machines: { [id]: { ...prior.machines[id], role: 'standby' } } },
      { ...prior, machines: { [id]: { ...prior.machines[id], hiddenAuthority: true } } },
    ]) mutate('registry', change);
  });
  it('withdraws admission for config drift and refuses changing the provisioning request', () => {
    sealCodexSingleHostCustody(input());
    const drift = config(); drift.multiMachine.autoFailover = true;
    expect(readCodexSingleHostCustodySnapshot({ ...input(), config: drift })).toBeNull(); mutate('config', drift);
    const replacement = config(); replacement.memoryPrivacy.codexSingleHostCustody.requestId = 'different-request-123456';
    expect(readCodexSingleHostCustodySnapshot({ ...input(), config: replacement })).toBeNull(); mutate('config', replacement);
  });
  it.each(['updates','pool','request'] as const)('rechecks direct on-disk %s drift instead of trusting the startup object', change=>{
    sealCodexSingleHostCustody(input());const changed=config();
    if(change==='updates')changed.updates.autoApply=true;
    else if(change==='pool')changed.multiMachine.sessionPool.enabled=true;
    else changed.memoryPrivacy.codexSingleHostCustody.requestId='changed-on-disk-request-1234';
    fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(changed));
    expect(readCodexSingleHostCustodySnapshot(input())).toBeNull();
  });
  it('refuses missing or unreadable canonical config during provisioning and after setup',()=>{
    fs.writeFileSync(path.join(root,'config.json'),'{');
    expect(()=>sealCodexSingleHostCustody(input())).toThrow();
    fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(config()));sealCodexSingleHostCustody(input());
    SafeFsExecutor.safeUnlinkSync(path.join(root,'config.json'),{operation:'tests/unit/codex-single-host-custody.missing-config'});
    expect(readCodexSingleHostCustodySnapshot(input())).toBeNull();
  });
  it.each([true,undefined])('refuses unpinned automatic stable update policy %s at setup and on later config drift', autoApply => {
    const changed={...config(),updates:{autoApply}};
    expect(()=>sealCodexSingleHostCustody({...input(),config:changed})).toThrow();
    sealCodexSingleHostCustody(input());
    expect(readCodexSingleHostCustodySnapshot({...input(),config:changed})).toBeNull();mutate('config',changed);
  });
  it('fences actual live and atomic configuration writers before prohibited activation while allowing unrelated settings', () => {
    fs.writeFileSync(path.join(root,'config.json'),JSON.stringify(config()));
    sealCodexSingleHostCustody(input()); const live=new LiveConfig(root);
    expect(()=>live.set('multiMachine.enabled',true)).toThrow();
    expect(()=>writeConfigAtomic(path.join(root,'config.json'),value=>{
      (value.multiMachine as Record<string,unknown>).autoFailover=true;return {value:true};
    })).toThrow();
    expect(JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8')).multiMachine.enabled).toBe(false);
    live.set('description','Unrelated local setting');
    expect(JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8')).description).toBe('Unrelated local setting');
  });
  it('leaves ordinary inert graph construction/open untouched and refuses actual graph persistence while sealed', async () => {
    const admitted=sealCodexSingleHostCustody(input());
    new ConversationGraphDefault({agentId:'fixture-graph',stateDir:root} as never);
    expect(await ConversationGraphReplicationRuntime.open({stateDir:root} as never)).toBeNull();
    expect(exists(CODEX_SINGLE_HOST_GRAPH_RESERVATION)).toBe(false);
    const bootstrap=new GraphCustodyBootstrapStore(root,'fixture-graph');
    expect(()=>(bootstrap as unknown as {persist(name:string,value:unknown):void}).persist('publication',{v:1})).toThrow();
    expect(exists('conversation-graph')).toBe(false);
    expect(readCodexSingleHostCustodySnapshot(input())).toEqual(admitted);
  });
  it.each([CODEX_SINGLE_HOST_SEAL, CODEX_SINGLE_HOST_PIN])('cold missing authority %s refuses native and peer writes even with no sessions or queue', missing => {
    sealCodexSingleHostCustody(input());
    SafeFsExecutor.safeUnlinkSync(path.join(root, missing), { operation: 'tests/unit/codex-single-host-custody.interruption' });
    expect(readCodexSingleHostCustodySnapshot(input())).toBeNull();
    expect(() => sealCodexSingleHostCustody(input())).toThrow(); mutate('peer-identity');
    expect(exists('state/sessions')).toBe(false);
  });
  it('leaves a durable expected generation after interrupted seal publication and never retries provisioning', () => {
    const original = fs.openSync;
    vi.spyOn(fs, 'openSync').mockImplementation(((file: fs.PathLike, flags: number | string, ...rest: unknown[]) => {
      if (String(file) === path.join(root, CODEX_SINGLE_HOST_SEAL) && typeof flags === 'number' && flags & fs.constants.O_CREAT) throw new Error('interrupted publication');
      return (original as (...args: unknown[]) => number)(file, flags, ...rest);
    }) as typeof fs.openSync);
    expect(() => sealCodexSingleHostCustody(input())).toThrow();
    expect(exists(CODEX_SINGLE_HOST_PIN)).toBe(true); expect(exists(CODEX_SINGLE_HOST_SEAL)).toBe(false);
    vi.restoreAllMocks(); expect(readCodexSingleHostCustodySnapshot(input())).toBeNull();
    expect(() => sealCodexSingleHostCustody(input())).toThrow(); mutate('peer-identity');
  });
  it('requires the actual lifetime instance lock, not a request-shaped or released object', () => {
    expect(() => sealCodexSingleHostCustody({ ...input(), instanceLock: { revalidate: () => true } as never })).toThrow();
    lock.release(); expect(() => sealCodexSingleHostCustody(input())).toThrow();
    expect(exists(CODEX_SINGLE_HOST_PIN)).toBe(false);
  });
  it('delegates pre-existing legacy queue inventory without guessing scoped debt and rejects unknown or retained debt', () => {
    fs.writeFileSync(path.join(root, 'state', 'pending-inbound.fixture.sqlite'), 'inventory fixture; never opened here');
    expect(() => sealCodexSingleHostCustody(input())).toThrow();
    for (const inventory of [null, { stateDir: root, scopedInputs: 1, handoffIntents: 0 },
      { stateDir: root, scopedInputs: 0, handoffIntents: 1 }, { stateDir: base, scopedInputs: 0, handoffIntents: 0 }]) {
      expect(() => sealCodexSingleHostCustody({ ...input(), priorCustodyInventory: () => inventory })).toThrow();
    }
    const inspect = vi.fn(() => {
      expect(exists(CODEX_SINGLE_HOST_TOPOLOGY_LOCK)).toBe(true);
      return { stateDir: root, scopedInputs: 0, handoffIntents: 0 };
    });
    expect(sealCodexSingleHostCustody({ ...input(), priorCustodyInventory: inspect }).generation).toMatch(/^[a-f0-9]{64}$/);
    expect(inspect).toHaveBeenCalledOnce();
  });
  it('holds async exclusion through callback completion and permits only active same-root nested tokens', async () => {
    let finish!: () => void, captured!: CodexSingleHostTopologyToken;
    const wait = new Promise<void>(resolve => { finish = resolve; });
    const work = withCodexSingleHostTopologyMutationAsync(root, 'peer-identity', null, async token => {
      captured = token;
      expect(withCodexSingleHostTopologyMutation(root, 'registry', null, () => 'nested', token)).toBe('nested');
      await wait; expect(exists(CODEX_SINGLE_HOST_TOPOLOGY_LOCK)).toBe(true);
    });
    expect(() => withCodexSingleHostTopologyMutation(root, 'peer-identity', null, () => undefined)).toThrow();
    finish(); await work;
    expect(() => withCodexSingleHostTopologyMutation(root, 'registry', null, () => undefined, captured)).toThrow();
    expect(() => withCodexSingleHostTopologyMutation(root, 'registry', null, () => undefined, {} as never)).toThrow();
  });
  it('retains physical exclusion and invalidates authority when an outer callback abandons nested async work', async () => {
    let finish!: () => void, nested!: Promise<void>;
    const wait = new Promise<void>(resolve => { finish = resolve; });
    await expect(withCodexSingleHostTopologyMutationAsync(root, 'registry', null, async token => {
      nested = withCodexSingleHostTopologyMutationAsync(root, 'peer-identity', null, async () => { await wait; }, token);
    })).rejects.toThrow();
    expect(exists(CODEX_SINGLE_HOST_TOPOLOGY_LOCK)).toBe(true);
    expect(() => sealCodexSingleHostCustody(input())).toThrow();
    finish(); await nested;
    expect(exists(CODEX_SINGLE_HOST_TOPOLOGY_LOCK)).toBe(true);
    expect(() => withCodexSingleHostTopologyMutation(root, 'peer-identity', null, () => undefined)).toThrow();
  });
  it.each(['foreign','pending','malformed'] as const)('refuses canonical LocalLeaseStore %s authority even with a solo registry', kind => {
    const file = path.join(root, 'lease-local.json');
    if (kind === 'foreign') fs.writeFileSync(file, JSON.stringify({lease:{holder:'m_'+'3'.repeat(32),epoch:1}}));
    else if (kind === 'pending') fs.writeFileSync(file, JSON.stringify({lease:null,pendingEpisodeId:'unsettled-restart'}));
    else fs.writeFileSync(file, '{');
    expect(() => sealCodexSingleHostCustody(input())).toThrow(); expect(exists(CODEX_SINGLE_HOST_PIN)).toBe(false);
  });
  it('accepts only a verified same-local lease and withdraws when its pending episode appears', () => {
    const signer = loadMachineSigner(root)!, unsigned = { holder: signer.machineId(), epoch: 1, nonce: 1,
      acquiredAt: new Date(Date.now()-1000).toISOString(), expiresAt: new Date(Date.now()+60_000).toISOString() };
    const lease = { ...unsigned, signature: signer.sign(FencedLease.canonicalize(unsigned)).sig };
    fs.writeFileSync(path.join(root,'lease-local.json'),JSON.stringify({lease}));
    const admitted=sealCodexSingleHostCustody(input()); expect(readCodexSingleHostCustodySnapshot(input())).toEqual(admitted);
    fs.writeFileSync(path.join(root,'lease-local.json'),JSON.stringify({lease,pendingEpisodeId:'new-pending'}));
    expect(readCodexSingleHostCustodySnapshot(input())).toBeNull();
  });
  it('refuses actual local lease mutations before changing memory or durable lease state',()=>{
    const signer=loadMachineSigner(root)!, unsigned={holder:signer.machineId(),epoch:1,nonce:1,
      acquiredAt:new Date(Date.now()-1000).toISOString(),expiresAt:new Date(Date.now()+60_000).toISOString()};
    const lease={...unsigned,signature:signer.sign(FencedLease.canonicalize(unsigned)).sig};
    const file=path.join(root,'lease-local.json');fs.writeFileSync(file,JSON.stringify({lease}));
    sealCodexSingleHostCustody(input());const before=fs.readFileSync(file,'utf8');
    const store=new LocalLeaseStore({stateDir:root,filePath:file});expect(store.read().lease).toEqual(lease);
    for(const action of [()=>store.refresh({...lease,nonce:2}),()=>store.casWrite({...lease,epoch:2}),
      ()=>store.refreshWithPending(lease,'new-episode'),()=>store.forceLocalExpiry()]){
      expect(action).toThrow();expect(fs.readFileSync(file,'utf8')).toBe(before);expect(store.read().lease).toEqual(lease);
    }
  });
  it('holds exclusion through local lease file and parent fsync before publishing its cache',()=>{
    const events:string[]=[],actual=fs.fsyncSync;
    vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      events.push(fs.fstatSync(fd).isDirectory()?'directory':'file');return actual(fd);
    });
    const store=new LocalLeaseStore({stateDir:root,filePath:path.join(root,'lease-local.json')});
    const lease={holder:identities.loadIdentity().machineId,epoch:1,nonce:1,
      acquiredAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60_000).toISOString(),signature:'synthetic-store-commit'};
    expect(store.casWrite(lease).ok).toBe(true);
    const fileSync=events.indexOf('file');expect(fileSync).toBeGreaterThanOrEqual(0);
    expect(events.slice(fileSync+1)).toContain('directory');expect(store.read().lease).toEqual(lease);
  });
  it('retains exclusion and refuses provisioning after an uncertain local lease commit instead of swallowing it',()=>{
    const actual=fs.fsyncSync;
    vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      if(fs.fstatSync(fd).isFile())throw new Error('synthetic file fsync failure');return actual(fd);
    });
    const store=new LocalLeaseStore({stateDir:root,filePath:path.join(root,'lease-local.json')});
    expect(()=>store.casWrite({holder:identities.loadIdentity().machineId,epoch:1,nonce:1,
      acquiredAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60_000).toISOString(),signature:'uncommitted'})).toThrow();
    expect(store.read().lease).toBeNull();expect(exists(CODEX_SINGLE_HOST_TOPOLOGY_LOCK)).toBe(true);
    vi.restoreAllMocks();expect(()=>sealCodexSingleHostCustody(input())).toThrow();
    expect(exists(CODEX_SINGLE_HOST_PIN)).toBe(false);
  });
  it('refuses git lease pull/save/commit before any external or registry effect under seal',()=>{
    sealCodexSingleHostCustody(input());const pull=vi.fn(()=>true),save=vi.fn(),commit=vi.fn(()=>true);
    const store=new GitLeaseStore({stateDir:root,machineId:identities.loadIdentity().machineId,
      registryAbsPath:path.join(root,'machines','registry.json'),loadRegistry:()=>identities.loadRegistry(),
      saveRegistry:save,pullRebase:pull,commitAndPush:commit,localCommitIsFinal:()=>true});
    expect(()=>store.syncDown()).toThrow();expect(()=>store.refresh({epoch:1} as never)).toThrow();
    expect(()=>store.casWrite({epoch:1} as never)).toThrow();expect(()=>store.forceLocalExpiry()).toThrow();
    expect(pull).not.toHaveBeenCalled();expect(save).not.toHaveBeenCalled();expect(commit).not.toHaveBeenCalled();
  });

  function contender(kind: 'try' | 'hold' | 'graph'): ChildProcess {
    const bundle = path.join(base, 'actual-topology-module.mjs');
    if (!fs.existsSync(bundle)) buildSync({ entryPoints: [fileURLToPath(new URL('../../src/core/codexSingleHostCustody.ts', import.meta.url))],
      outfile: bundle, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'silent' });
    const worker = path.join(base, 'topology-contender.mjs');
    fs.writeFileSync(worker, `import fs from 'node:fs';import path from 'node:path';
const {withCodexSingleHostTopologyMutationAsync:run,reserveCodexSingleHostGraphActivation:graph}=await import(process.argv[2]);
try{if(process.argv[4]==='graph'){graph(process.argv[3]);}else await run(process.argv[3],'peer-identity',null,async()=>{process.send({kind:'entered'});
if(process.argv[4]==='hold')await new Promise(r=>process.once('message',r));
const p=path.join(process.argv[3],'machines','registry.json'),v=JSON.parse(fs.readFileSync(p,'utf8'));
v.machines['m_'+ '2'.repeat(32)]={...Object.values(v.machines)[0]};fs.writeFileSync(p,JSON.stringify(v));});
process.send({kind:'committed'});}catch{process.send({kind:'refused'});}finally{process.disconnect();}
`, { mode: 0o600 });
    const child = spawn(process.execPath, [worker, pathToFileURL(bundle).href, root, kind],
      { stdio: ['ignore','ignore','pipe','ipc'], env: { PATH: process.env.PATH ?? '/usr/bin:/bin' } });
    children.add(child); child.once('exit', () => children.delete(child)); return child;
  }
  function message(child: ChildProcess, wanted: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('bounded topology contender timeout')); }, 10_000);
      child.on('message', received => { if ((received as {kind?: string}).kind === wanted) { clearTimeout(timer); resolve(); } });
      child.once('error', error => { clearTimeout(timer); reject(error); });
    });
  }
  it('serializes provisioning before a real second-process enrollment, then keeps enrollment refused', async () => {
    await withCodexSingleHostTopologyMutationAsync(root, 'registry', null, async token => {
      const contenderProcess = contender('try'); expect(contenderProcess.pid).not.toBe(process.pid);
      await message(contenderProcess, 'refused');
      sealCodexSingleHostCustody(input(), token);
    });
    const after = contender('try'); await message(after, 'refused');
    expect(Object.keys(identities.loadRegistry().machines)).toHaveLength(1);
    expect(readCodexSingleHostCustodySnapshot(input())).not.toBeNull();
  });
  it('serializes a real second-process enrollment first and refuses later provisioning over retained peer authority', async () => {
    const first = contender('hold'); await message(first, 'entered');
    expect(() => sealCodexSingleHostCustody(input())).toThrow();
    const committed = message(first, 'committed'); first.send('commit'); await committed;
    // A committed peer is authoritative even with no message custody.
    expect(Object.keys(identities.loadRegistry().machines)).toHaveLength(2);
    expect(() => sealCodexSingleHostCustody(input())).toThrow();
    expect(exists(CODEX_SINGLE_HOST_PIN)).toBe(false);
  });
  it('refuses effectful graph activation from a second process after sealing', async () => {
    sealCodexSingleHostCustody(input());const graph=contender('graph');await message(graph,'refused');
    expect(exists(CODEX_SINGLE_HOST_GRAPH_RESERVATION)).toBe(false);
  });
  it('refuses sealing when a second process has durably reserved effectful graph activation', async () => {
    const graph=contender('graph');await message(graph,'committed');
    expect(exists(CODEX_SINGLE_HOST_GRAPH_RESERVATION)).toBe(true);
    expect(()=>sealCodexSingleHostCustody(input())).toThrow();expect(exists(CODEX_SINGLE_HOST_PIN)).toBe(false);
  });

  it('initializes genuine signed Team/member records while sealed rather than disabling the signer', async () => {
    const admission = sealCodexSingleHostCustody(input()), signer = loadMachineSigner(root)!;
    const host = 'sealed-fixture.example', agentConfig = { ...config(), projectName: 'seal-fixture', projectDir: base,
      stateDir: root, port: 0, authToken: 'synthetic-admin', sessions: {}, scheduler: {},
      mobilePairing: { enabled: true, multiRoute: { enabled: false } },
      tunnel: { enabled: true, type: 'named', hostname: host, token: 'synthetic-only' } };
    const pairing = new MobilePairingService({ config: agentConfig, stateDir: root, holdsLease: () => lock.revalidate(),
      selfMachineId: admission.machineId, teamGate: () => readCodexSingleHostCustodySnapshot(input()) ? 'ok' : 'access-being-checked',
      tunnel: () => ({ lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' } }),
      telegramOwnerId: () => 777, ownerDM: async () => 1 } as never);
    pairing.nativeOn = true;
    pairing.keyLedger = new MobileDeviceKeyLedger({ stateDir: root, signer, keyLookup: identityKeyLookup(root) });
    try {
      const dev = makeDevice(), pending = pairing.devices.createPending({ deviceName: 'Synthetic owner phone', label: null, publicKey: dev.publicKey, host });
      if (!pending.ok) throw new Error('synthetic device was not created');
      pairing.devices.applyConfirm(pending.device.id, { ok: true });
      pairing.keyLedger.recordActivation(pairing.devices.get(pending.device.id)!, 'telegram-dm', new Date(Date.now() - 60_000).toISOString());
      expect(markApproverForTest(pairing, pending.device.id, makeDevice().publicKey)).toBe('set');
      const app = express();
      app.use(express.json({ verify: (req, _res, bytes) => { (req as unknown as {rawBody:Buffer}).rawBody = bytes; } }));
      app.use(authMiddleware(() => 'synthetic-admin', 'seal-fixture', undefined, deviceAuthenticator(pairing)));
      app.use(createTeamRouter(pairing, { signer: () => signer, applyConversationChange: async (_ref, commit) => commit(),
        isSystemTopic: () => false, isJobTopic: () => false, ownerProfile: () => ({ userId: 'owner', several: false, links: {} }),
        logsDir: path.join(root, 'logs'), stateDir: root, conversationTitle: () => null,
        restoreRefs: () => ({ teamRefs: [], allRefs: () => [] }), requireMemoryPrivacy: () => true }));
      const body = JSON.stringify({ events: [{ type:'team-on' }, { type:'owner-pin',personKey:'owner' },
        { type:'person-add',personKey:'member',name:'Synthetic member',role:'member' },
        { type:'grant',personKey:'member',ref:'telegram:50',access:'use' }] });
      const time = String(Date.now()), url = '/mobile/team/invites';
      const response = await request(app).post(url).set('Content-Type','application/json')
        .set('X-Instar-Device',pending.device.id).set('X-Instar-Device-Time',time)
        .set('X-Instar-Device-Sig',dev.sign(canonicalString(pending.device.id,host,'POST',url,time,Buffer.from(body)))).send(body);
      expect(response.status).toBe(200); expect(pairing.teamStanding('member')).not.toBeNull();
      expect(pairing.teamMayDeliver('member','telegram:50')).toBe(true);
      expect(readCodexSingleHostCustodySnapshot(input())).toEqual(admission);
    } finally { pairing.stop(); }
  });
});
