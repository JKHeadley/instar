/**
 * graph-owner-groups-recreate §2.4 through the real production ConversationGraphDefault (real native custody):
 *   - hold file only: an ordinary owner visit AND a call carrying a verified approval are both refused; nothing is created;
 *   - marker + matching verified approval + lease: the run's genesis is admitted and records its run id with the
 *     publication, while an ordinary owner visit is still refused;
 *   - a mismatched approval (other manifest, other members, unverified) is refused under the marker.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach,describe,expect,it} from 'vitest';
import {ConversationGraphDefault} from '../../src/server/ConversationGraphDefault.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {SingleInstanceLock} from '../../src/core/SingleInstanceLock.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {MachineIdentityManager} from '../../src/core/MachineIdentity.js';
import {GENESIS_HOLD_FILE,type VerifiedRecreateApproval} from '../../src/core/GraphGenesisHold.js';

const directories:string[]=[],managers:ConversationGraphDefault[]=[],locks:SingleInstanceLock[]=[];
afterEach(async()=>{for(const m of managers.splice(0))await m.close();for(const l of locks.splice(0))l.release();for(const d of directories.splice(0))SafeFsExecutor.safeRmSync(d,{recursive:true,force:true,operation:'graph-owner-recreate-genesis-hold-test:teardown'});});

const H='e'.repeat(64);
async function fixture(holdConfig:{genesisApprovalManifestHash?:unknown;genesisMembers?:unknown}|undefined){
 const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-recreate-hold-'));directories.push(stateDir);
 const instanceLock=new SingleInstanceLock({stateDir});expect((await instanceLock.acquire()).acquired).toBe(true);locks.push(instanceLock);
 fs.mkdirSync(path.join(stateDir,'state'),{recursive:true});fs.writeFileSync(path.join(stateDir,GENESIS_HOLD_FILE),JSON.stringify({v:1,setAt:new Date().toISOString(),runId:null}));
 const secrets=new SecretStore({stateDir,forceFileKey:true});let config=holdConfig;
 const manager=new ConversationGraphDefault({stateDir,agentId:'default-agent',instanceLock,secrets,genesisHoldConfig:()=>config});managers.push(manager);
 return{stateDir,secrets,manager,setConfig:(c:typeof holdConfig)=>{config=c;}};
}
const visit=(requestId:string,recreateApproval?:VerifiedRecreateApproval)=>({principalKey:'owner:default-agent',authenticationMethod:'owner-device' as const,requestId,isCurrent:()=>true,...(recreateApproval?{recreateApproval}:{})});

describe('graph-owner-groups-recreate genesis hold in the real graph default',()=>{
 it('hold file only: an ordinary visit and an approved call are both refused, and nothing is created',async()=>{
  const f=await fixture(undefined);
  await expect(f.manager.ensureOwner(visit('ordinary'))).rejects.toThrow('graph-genesis-held');
  const self=new MachineIdentityManager(f.stateDir).loadIdentity().machineId;
  await expect(f.manager.ensureOwner(visit('approved',{manifestHash:H,creatorMachineId:self,memberIds:[self],verified:true,runId:'recreate-1'}))).rejects.toThrow('graph-genesis-held');
  expect(f.manager.recreateInstalledPublication()).toBeNull();
 });
 it('marker + matching verified approval: only the run\'s genesis is admitted, and it records its run id',async()=>{
  const f=await fixture(undefined);
  await expect(f.manager.ensureOwner(visit('first-ordinary'))).rejects.toThrow('graph-genesis-held');
  const self=new MachineIdentityManager(f.stateDir).loadIdentity().machineId;
  f.setConfig({genesisApprovalManifestHash:H,genesisMembers:[self]});
  await expect(f.manager.ensureOwner(visit('ordinary-under-marker'))).rejects.toThrow('graph-genesis-held');
  for(const bad of [
   {manifestHash:'f'.repeat(64),creatorMachineId:self,memberIds:[self],verified:true},
   {manifestHash:H,creatorMachineId:self,memberIds:[self,'m_other'],verified:true},
   {manifestHash:H,creatorMachineId:'m_other',memberIds:[self],verified:true},
   {manifestHash:H,creatorMachineId:self,memberIds:[self],verified:false},
  ] as VerifiedRecreateApproval[])await expect(f.manager.ensureOwner(visit('mismatch',bad))).rejects.toThrow('graph-genesis-held');
  // No publication exists. (A refused visit may already hold this machine's owner control key: that key is not a
  // group, and it is the same key the run's own genesis then uses on this machine.)
  expect(f.manager.recreateInstalledPublication()).toBeNull();
  const runtime=await f.manager.ensureOwner(visit('the-run',{manifestHash:H,creatorMachineId:self,memberIds:[self],verified:true,runId:'recreate-1'}));
  expect(runtime.isReady()).toBe(true);
  expect(f.manager.recreateInstalledPublication()).toMatchObject({runId:'recreate-1'});
 });
});
