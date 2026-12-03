import {it,expect,vi,afterEach} from 'vitest';
import {setupGraphRuntimeFixture} from '../helpers/conversation-graph-runtime.js';
import {ConversationGraphDefault} from '../../src/server/ConversationGraphDefault.js';
import {SecretStore} from '../../src/core/SecretStore.js';
afterEach(()=>vi.restoreAllMocks());
it('refuses untrusted advertised public HTTPS before attaching bootstrap or graph credentials',async()=>{
 const f=await setupGraphRuntimeFixture(),prior=f.options[0],{configuration:_configuration,...fleet}=prior;
 const manager=new ConversationGraphDefault({stateDir:prior.stateDir,agentId:'echo',instanceLock:prior.instanceLock,secrets:new SecretStore({stateDir:prior.stateDir,forceFileKey:true}),fleet,});
 try{
  await manager.restore();const id=f.managers[1].loadIdentity().machineId,registry=f.managers[0].loadRegistry(),url='https://credential-sink.invalid';registry.machines[id].endpoints=[{kind:'cloudflare',url}];registry.machines[id].lastKnownUrl=url;f.managers[0].saveRegistry(registry);expect(prior.endpointResolver.resolve(id,registry.machines[id].endpoints,registry.machines[id].lastKnownUrl).some(endpoint=>new URL(endpoint.url).hostname==='credential-sink.invalid')).toBe(true);expect(Reflect.apply(Reflect.get(f.runtime,'alive'),f.runtime,[])).toBe(true);
  const original=globalThis.fetch,attempts:string[]=[];vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{const value=String(input);if(value.startsWith(url)){attempts.push(new URL(value).origin);return new Response('{"code":"synthetic-refusal"}',{status:403});}return original(input,init);});
  await expect(Reflect.apply(Reflect.get(manager,'peerRaw'),manager,[id,'status',{}])).rejects.toThrow();
  await expect(Reflect.apply(Reflect.get(f.runtime,'request'),f.runtime,[id,'ping',{}])).rejects.toThrow();
  expect(attempts).toEqual([]);
 }finally{await manager.close();}
},120000);
it('honours the operator https suffix allowlist for graph peer calls: our tailnet only, never another tailnet (graph-peer-url-allowlist)',async()=>{
 const f=await setupGraphRuntimeFixture(),prior=f.options[0],{configuration:_configuration,...fleet}=prior;
 let allowlist:string[]|undefined;
 const manager=new ConversationGraphDefault({stateDir:prior.stateDir,agentId:'echo',instanceLock:prior.instanceLock,secrets:new SecretStore({stateDir:prior.stateDir,forceFileKey:true}),fleet,peerUrlAllowlist:()=>allowlist});
 try{
  await manager.restore();const id=f.managers[1].loadIdentity().machineId,registry=f.managers[0].loadRegistry();
  const ours='https://peer.tail064b16.ts.net:8443',theirs='https://peer.tailother9.ts.net:8443';
  const original=globalThis.fetch,attempts:string[]=[];vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{const value=String(input);if(value.includes('.ts.net')){attempts.push(new URL(value).host);return new Response('{"code":"synthetic-refusal"}',{status:403});}return original(input,init);});
  const tryWith=async(url:string)=>{registry.machines[id].endpoints=[{kind:'cloudflare',url}];registry.machines[id].lastKnownUrl=url;f.managers[0].saveRegistry(registry);await expect(Reflect.apply(Reflect.get(manager,'peerRaw'),manager,[id,'status',{}])).rejects.toThrow();};
  allowlist=undefined;await tryWith(ours);expect(attempts).toEqual([]);
  allowlist=['tail064b16.ts.net'];await tryWith(theirs);expect(attempts).toEqual([]);
  await tryWith(ours);expect(attempts).toEqual(['peer.tail064b16.ts.net:8443']);
 }finally{await manager.close();}
},120000);
it('the bearer-carrying replication call honours the same suffix list: our tailnet only, and the trust covers every host under it (graph-peer-url-allowlist)',async()=>{
 const f=await setupGraphRuntimeFixture(),id=f.managers[1].loadIdentity().machineId,registry=f.managers[0].loadRegistry();
 let allowlist:string[]|undefined;(f.options[0] as {peerUrlAllowlist?:()=>string[]|undefined}).peerUrlAllowlist=()=>allowlist;
 const original=globalThis.fetch,attempts:{host:string;bearer:boolean}[]=[];vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{const value=String(input);if(value.includes('.ts.net')){const headers=new Headers(init?.headers);attempts.push({host:new URL(value).host,bearer:/^Bearer /.test(headers.get('authorization')??'')});return new Response('{"code":"synthetic-refusal"}',{status:403});}return original(input,init);});
 const tryWith=async(url:string)=>{registry.machines[id].endpoints=[{kind:'cloudflare',url}];registry.machines[id].lastKnownUrl=url;f.managers[0].saveRegistry(registry);await expect(Reflect.apply(Reflect.get(f.runtime,'request'),f.runtime,[id,'ping',{}])).rejects.toThrow();};
 allowlist=undefined;await tryWith('https://peer.tail064b16.ts.net:8443');expect(attempts).toEqual([]);
 allowlist=['tail064b16.ts.net'];await tryWith('https://peer.tailother9.ts.net:8443');expect(attempts).toEqual([]);
 await tryWith('https://peer.tail064b16.ts.net:8443');expect(attempts).toEqual([{host:'peer.tail064b16.ts.net:8443',bearer:true}]);
 // a registered target advertising a different host under the allowed suffix still receives the bearer (the stated trust); here it refuses (403), so the call fails
 attempts.length=0;await tryWith('https://someone-else.tail064b16.ts.net:8443');expect(attempts).toEqual([{host:'someone-else.tail064b16.ts.net:8443',bearer:true}]);
},120000);
