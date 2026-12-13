// An inventory start allocates a snapshot slot on the custody host. The registered peer loop offers a
// request to each of the peer's addresses in turn; for an inventory start that would allocate twice when
// the first address took the request but the answer was dropped or non-OK. These cases give the peer two
// allowed addresses (plus one skipped before sending) and check the start is sent once, while a non-start
// custody call keeps its failover to the next address.
import type {Server} from 'node:http';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {setupGraphRuntimeFixture as setup} from '../helpers/conversation-graph-runtime.js';

const sendStart=vi.hoisted(()=>({impl:null as null|((url:string|URL,init:unknown)=>Promise<Response>)}));
vi.mock('../../src/core/graphInventoryFetch.js',async importOriginal=>{
 const actual=await importOriginal<typeof import('../../src/core/graphInventoryFetch.js')>();
 return {...actual,fetchGraphInventoryStart:vi.fn((url:string|URL,init:Parameters<typeof actual.fetchGraphInventoryStart>[1])=>sendStart.impl?sendStart.impl(url,init):actual.fetchGraphInventoryStart(url,init))};
});
const {fetchGraphInventoryStart}=await import('../../src/core/graphInventoryFetch.js');

vi.setConfig({testTimeout:120_000});
const extra:Server[]=[];
afterEach(async()=>{sendStart.impl=null;vi.mocked(fetchGraphInventoryStart).mockClear();
 await Promise.all(extra.splice(0).map(server=>new Promise<void>(resolve=>server.close(()=>resolve()))));});

/** Peer reachable at two allowed addresses, with a credential-bearing address the loop skips before sending. */
async function twoAddresses(){
 const fixture=await setup({ownedCustodyHostIndex:1});const {managers,apps,peer}=fixture;
 const server=await new Promise<Server>(resolve=>{const s=apps[1].listen(0,'0.0.0.0',()=>resolve(s));});extra.push(server);
 const address=server.address();if(!address||typeof address==='string')throw new Error('second-address-missing');
 const registry=managers[0].loadRegistry(),entry=registry.machines[peer.machineId];const first=new URL(entry.endpoints[0].url);
 entry.endpoints.unshift({kind:'lan',url:`http://user:secret@${first.hostname}:${first.port}`});
 entry.endpoints.push({kind:'lan',url:`http://${first.hostname}:${address.port}`});managers[0].saveRegistry(registry);
 return {...fixture,allowedOrigins:[first.origin,`http://${first.hostname}:${address.port}`]};
}
const start={method:'POST' as const,path:'/v1/agents/echo/inventory-exports',body:{}};

describe('registered peer inventory start is sent at most once',()=>{
 it('does not offer the start to the second address after a dropped response',async()=>{
  const {runtime,peer,allowedOrigins}=await twoAddresses();
  sendStart.impl=async()=>{throw new TypeError('fetch failed');};
  await expect(runtime.requestCustody(peer.machineId,start)).rejects.toThrow(/^graph-peer-unavailable/);
  expect(fetchGraphInventoryStart).toHaveBeenCalledTimes(1);
  expect(allowedOrigins).toContain(new URL(String(vi.mocked(fetchGraphInventoryStart).mock.calls[0][0])).origin);
 });

 it('does not offer the start to the second address after a non-OK answer',async()=>{
  const {runtime,peer,allowedOrigins}=await twoAddresses();
  sendStart.impl=async()=>new Response('busy',{status:503});
  await expect(runtime.requestCustody(peer.machineId,start)).rejects.toThrow('graph-peer-unavailable');
  expect(fetchGraphInventoryStart).toHaveBeenCalledTimes(1);
  const [url,init]=vi.mocked(fetchGraphInventoryStart).mock.calls[0] as [URL,{headers:Record<string,string>;body:string}];
  expect(allowedOrigins).toContain(new URL(String(url)).origin);
  // Still the signed request with the peer bearer, as before.
  expect(init.headers.Authorization).toMatch(/^Bearer /);expect(JSON.parse(init.body).signature).toEqual(expect.any(String));
 });

 it('keeps failover for other custody calls: a non-OK first address falls through to the second',async()=>{
  const {runtime,peer}=await twoAddresses();
  const real=globalThis.fetch;let replicate=0;
  const spy=vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
   if(String(input).includes('/replicate')&&++replicate===1)return new Response('busy',{status:503});
   return real(input as never,init);
  });
  // Whatever the second address answers, the point is that it was asked after the first one's non-OK.
  try{await runtime.requestCustody(peer.machineId,{method:'GET',path:'/health'}).catch(()=>null);expect(replicate).toBe(2);}finally{spy.mockRestore();}
  expect(fetchGraphInventoryStart).not.toHaveBeenCalled();
 });
});
