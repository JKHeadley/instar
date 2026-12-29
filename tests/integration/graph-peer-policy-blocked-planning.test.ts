/** graph-peer-url-allowlist part two, through the actual signed Default routers on a real socket:
 * a route this machine's own credential rule refuses is unavailable (no durable unverified row),
 * and member-loss planning still refuses while any probed machine was hidden that way. */
import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import {setupGraphRuntimeFixture} from '../helpers/conversation-graph-runtime.js';
import {ConversationGraphDefault,GRAPH_OWNER_CONTROL_SECRET,GRAPH_CUSTODY_ROLE_SECRET,GRAPH_PEER_BEARER_SECRET,GraphPeerPolicyBlocked,GraphPeerNoCandidates} from '../../src/server/ConversationGraphDefault.js';
import {GraphOwnerMemberLossPlanning} from '../../src/server/GraphOwnerMemberLossPlanning.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {canonicalHash} from '../../src/core/GraphWitnessTypes.js';

const REFUSED='https://peer.tailother9.ts.net:8443';
function refusalRows(dir:string):string[]{const out:string[]=[];const walk=(d:string)=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(/^refusal-[0-9a-f]+\.json$/.test(e.name))out.push(p);}};walk(dir);return out;}

async function setup(){
 const f=await setupGraphRuntimeFixture({ownedCustodyHostIndex:0}),publicKey=f.f.owner.publicKey.export({format:'pem',type:'spki'}).toString();
 const secrets=f.managers.map((identity,index)=>{const store=new SecretStore({stateDir:identity.baseDir,forceFileKey:true});if(index===0){store.set(GRAPH_OWNER_CONTROL_SECRET,{v:1,agentId:'echo',privateKey:f.f.owner.privateKey.export({format:'pem',type:'pkcs8'}).toString(),publicKey,createdAt:new Date().toISOString()});store.set(GRAPH_CUSTODY_ROLE_SECRET,f.f.witness.privateKey.export({format:'pem',type:'pkcs8'}).toString());}store.set(GRAPH_PEER_BEARER_SECRET,'x'.repeat(43));store.set('conversation_graph_peer_bearer_scope',{v:1,agentId:'echo',ownerPublicKeyHash:canonicalHash(publicKey),purpose:'owned-default-peer-bearer'});store.syncDurably();return store;});
 let allowlist:string[]|undefined;
 const managers=f.managers.map((identity,index)=>{const {configuration:_configuration,...fleet}=f.options[index];return new ConversationGraphDefault({stateDir:identity.baseDir,agentId:'echo',secrets:secrets[index],fleet,instanceLock:fleet.instanceLock,scopeVerifier:fleet.scopeVerifier,peerUrlAllowlist:()=>allowlist});});
 const app=express();app.use(managers[1].admissionGuard(),express.json(),managers[1].router);const server=http.createServer(app);await new Promise<void>(done=>server.listen(0,'127.0.0.1',done));const address=server.address();if(!address||typeof address==='string')throw Error('test-socket-missing');
 const closed=http.createServer();await new Promise<void>(done=>closed.listen(0,'127.0.0.1',done));const closedAddress=closed.address();if(!closedAddress||typeof closedAddress==='string')throw Error('test-socket-missing');await new Promise<void>(done=>closed.close(()=>done()));
 const peerId=f.managers[1].loadIdentity().machineId,live=`http://127.0.0.1:${address.port}`,dead=`http://127.0.0.1:${closedAddress.port}`;
 let routes:{url:string;kind:string}[]=[];
 const resolve=vi.spyOn(f.options[0].endpointResolver,'resolve').mockImplementation(target=>target===peerId?routes.map((r,i)=>({...r,priority:i+1})) as never:[]);
 const original=globalThis.fetch,attempts:string[]=[];vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{const value=String(input);if(value.includes('.ts.net'))attempts.push(new URL(value).host);return original(input,init);});
 await managers[0].ensureOwner({principalKey:'owner:echo',authenticationMethod:'owner-dashboard',requestId:'policy-blocked-bootstrap',isCurrent:()=>true});
 const planner=new GraphOwnerMemberLossPlanning(managers[0]);
 return {f,managers,server,resolve,planner,peerId,live,dead,attempts,setRoutes:(r:{url:string;kind:string}[])=>{routes=r;},setAllowlist:(a:string[]|undefined)=>{allowlist=a;},close:async()=>{resolve.mockRestore();vi.restoreAllMocks();for(const m of managers)await m.close();await new Promise<void>(done=>server.close(()=>done()));}};
}

it('a route refused by this machine\'s own rule is unavailable, writes no row, and holds planning until an allowed route answers',async()=>{
 const t=await setup();
 try{
  const peerRaw=(id:string)=>Reflect.apply(Reflect.get(t.managers[0],'peerRaw'),t.managers[0],[id,'status',{}]);
  // every candidate refused locally: nothing sent, policy-blocked
  t.setRoutes([{url:REFUSED,kind:'cloudflare'}]);
  await expect(peerRaw(t.peerId)).rejects.toBeInstanceOf(GraphPeerPolicyBlocked);
  expect(t.attempts).toEqual([]);
  await expect(t.planner.context([t.peerId],'policy-blocked-plan-1')).rejects.toThrow('graph-loss-planning-route-not-allowed');
  expect(refusalRows(t.f.managers[0].baseDir)).toEqual([]);
  // one refused plus one dead (transport error), in both orders: still policy-blocked
  for(const order of [[{url:REFUSED,kind:'cloudflare'},{url:t.dead,kind:'lan'}],[{url:t.dead,kind:'lan'},{url:REFUSED,kind:'cloudflare'}]]){
   t.setRoutes(order);
   await expect(t.planner.context([t.peerId],'policy-blocked-plan-mixed')).rejects.toThrow('graph-loss-planning-route-not-allowed');
  }
  expect(refusalRows(t.f.managers[0].baseDir)).toEqual([]);
  // no candidate at all: the removal target is unprobed
  t.setRoutes([]);
  await expect(peerRaw(t.peerId)).rejects.toBeInstanceOf(GraphPeerNoCandidates);
  await expect(t.planner.context([t.peerId],'policy-blocked-plan-none')).rejects.toThrow('graph-loss-planning-target-unprobed');
  // the degradation names what happened
  const report=vi.spyOn(t.managers[0] as unknown as {report(reason:string):void},'report');
  t.setRoutes([{url:REFUSED,kind:'cloudflare'}]);
  await expect(t.planner.context([t.peerId],'policy-blocked-plan-report')).rejects.toThrow('graph-loss-planning-route-not-allowed');
  expect(report.mock.calls.map(c=>c[0])).toContain('graph-peer-frontier-peer-unavailable');
  expect(report.mock.calls.map(c=>c[0])).not.toContain('graph-peer-frontier-unverified');
  expect(report.mock.calls.filter(c=>c[0]==='graph-peer-frontier-peer-unavailable').every(c=>/^machine m_[0-9a-f]+$/.test(String((c as unknown[])[1])))).toBe(true);
  // once an allowed route answers beside the refused one: no longer refused for this reason
  t.setRoutes([{url:REFUSED,kind:'cloudflare'},{url:t.live,kind:'lan'}]);
  const answered=await t.planner.context([t.peerId],'policy-blocked-plan-live');
  expect(answered.newMembership.members.map(row=>row.machineId)).toEqual([t.f.managers[0].loadIdentity().machineId]);
  // transport errors only (control): not refused for this reason
  t.setRoutes([{url:t.dead,kind:'lan'}]);
  const plan=await t.planner.context([t.peerId],'policy-blocked-plan-dead');
  expect(plan.newMembership.members.map(row=>row.machineId)).toEqual([t.f.managers[0].loadIdentity().machineId]);
  expect(refusalRows(t.f.managers[0].baseDir)).toEqual([]);
 }finally{await t.close();}
},180000);

it('a real bad answer beside a locally refused route still writes the durable row',async()=>{
 const t=await setup();
 try{
  const failing=http.createServer((_req,res)=>{res.statusCode=500;res.end('{}');});await new Promise<void>(done=>failing.listen(0,'127.0.0.1',done));const a=failing.address();if(!a||typeof a==='string')throw Error('test-socket-missing');
  try{
   t.setRoutes([{url:REFUSED,kind:'cloudflare'},{url:`http://127.0.0.1:${a.port}`,kind:'lan'}]);
   const error=await Reflect.apply(Reflect.get(t.managers[0],'peerRaw'),t.managers[0],[t.peerId,'status',{}]).catch((e:unknown)=>e);
   expect((error as Error).message).toBe('graph-bootstrap-reachable-peer-unverified');
   expect((error as {reason?:string}).reason).toBe('response-unverified');
   await expect(t.planner.context([t.peerId],'policy-blocked-plan-500')).rejects.toThrow('reachable-unverified');
   expect(refusalRows(t.f.managers[0].baseDir).length).toBe(1);
  }finally{await new Promise<void>(done=>failing.close(()=>done()));}
 }finally{await t.close();}
},180000);

it('a refused route beside a boot-marked 503 is policy-blocked, writes no row',async()=>{
 const t=await setup();
 try{
  const booting=http.createServer((_req,res)=>{res.statusCode=503;res.setHeader('x-instar-boot-state','starting');res.end('{}');});await new Promise<void>(done=>booting.listen(0,'127.0.0.1',done));const a=booting.address();if(!a||typeof a==='string')throw Error('test-socket-missing');
  try{
   const boot=`http://127.0.0.1:${a.port}`;
   for(const order of [[{url:REFUSED,kind:'cloudflare'},{url:boot,kind:'lan'}],[{url:boot,kind:'lan'},{url:REFUSED,kind:'cloudflare'}]]){
    t.setRoutes(order);
    await expect(Reflect.apply(Reflect.get(t.managers[0],'peerRaw'),t.managers[0],[t.peerId,'status',{}])).rejects.toBeInstanceOf(GraphPeerPolicyBlocked);
    await expect(t.planner.context([t.peerId],'policy-blocked-plan-boot')).rejects.toThrow('graph-loss-planning-route-not-allowed');
   }
   expect(refusalRows(t.f.managers[0].baseDir)).toEqual([]);
  }finally{await new Promise<void>(done=>booting.close(()=>done()));}
 }finally{await t.close();}
},180000);

// 27 December 2026: on several machines the graph was never ready and no log said which machine was missing. One of them
// had only an address that this rule refuses, so it could never answer; the others had one such address beside a good one.
it('the log names the machine that has not answered since the start, and says when no address may be asked',async()=>{
 const lines:string[]=[],warn=vi.spyOn(console,'warn').mockImplementation((line:unknown)=>{if(/not ready yet, (?!stopped)/.test(String(line)))lines.push(String(line).replace('[conversation-graph] not ready yet, ','').replace(/m_[0-9a-f]{8}/,'PEER'));});
 const t=await setup(),said='no valid answer since this server started from: PEER';
 try{
  const ask=(n:number)=>t.planner.context([t.peerId],'missing-machine-'+n).catch(()=>undefined);
  t.setRoutes([{url:REFUSED,kind:'tailscale'}]);await ask(1);await ask(2);
  expect(lines).toEqual([said+' (no allowed address)']);
  // asleep: one address is refused as before, the other one may be asked but nobody answers there
  t.setRoutes([{url:REFUSED,kind:'tailscale'},{url:t.dead,kind:'lan'}]);await ask(3);await ask(4);
  expect(lines.slice(1)).toEqual([said]);
  // it answers once: named no more, also when it sleeps again
  t.setRoutes([{url:t.live,kind:'lan'}]);await ask(5);t.setRoutes([{url:t.dead,kind:'lan'}]);await ask(6);
  expect(lines).toHaveLength(2);
 }finally{warn.mockRestore();await t.close();}
},180000);
