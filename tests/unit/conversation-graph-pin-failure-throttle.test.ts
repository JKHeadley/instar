import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js'; import { SecretStore } from '../../src/core/SecretStore.js'; import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js'; import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js'; import { ConversationGraphDefault, GRAPH_DEFAULT_REPORT_WINDOW_MS } from '../../src/server/ConversationGraphDefault.js';
const publication={membership:{members:[{machineId:'peer'}]}} as any;
describe('conversation graph pin delivery reporting',()=>{let stateDir:string;let graph:any;beforeEach(()=>{stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-pin-report-'));vi.spyOn(console,'warn').mockImplementation(()=>{});DegradationReporter.resetForTesting();DegradationReporter.getInstance().configure({stateDir,agentName:'echo',instarVersion:'test'});graph=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:new SingleInstanceLock({stateDir}),secrets:new SecretStore({stateDir,forceFileKey:true})});graph.native={identity:{loadIdentity:()=>({machineId:'self'})}};graph.roster=()=>[{machineId:'peer'}];graph.sealed=()=>({});graph.recovery=()=>({});graph.peer=vi.fn().mockRejectedValue(new Error('peer-refused'));graph.repinInFlight=null;graph.lastRepinAt=0;});afterEach(async()=>{await graph.close();DegradationReporter.resetForTesting();vi.restoreAllMocks();SafeFsExecutor.safeRmSync(stateDir,{recursive:true,force:true,operation:'graph-pin-report-cleanup'});});
it('re-pin failure with all pins held writes no pending report, while first delivery still reports',async()=>{const store={waitingMembers:()=>[],pins:()=>[]};graph.store=()=>store;await graph.distribute(publication);await graph.repinInFlight;let rows=fs.existsSync(path.join(stateDir,'degradations.json'))?JSON.parse(fs.readFileSync(path.join(stateDir,'degradations.json'),'utf8')):[];expect(rows.filter((r:any)=>r.reason==='owned-custody-member-pin-pending')).toHaveLength(0);expect(console.warn).toHaveBeenCalledTimes(1);graph.lastRepinAt=0;await graph.distribute(publication);await graph.repinInFlight;expect(graph.peer).toHaveBeenCalledTimes(2);expect(console.warn).toHaveBeenCalledTimes(1);store.waitingMembers=()=>['peer'];await graph.distribute(publication);rows=JSON.parse(fs.readFileSync(path.join(stateDir,'degradations.json'),'utf8'));expect(rows.filter((r:any)=>r.reason==='owned-custody-member-pin-pending')).toHaveLength(1);});
it('writes each reason of one step once although the reasons take turns, and a new reason at once',()=>{
  const note=(reason:string,step='peer call to m_one')=>graph.noteOpenStep(step,new Error(reason));
  for(let call=0;call<50;call++){note('graph-peer-call-url-not-allowed');note('graph-peer-call-status-403');}
  expect(vi.mocked(console.warn).mock.calls.map(call=>call[0])).toEqual(['[conversation-graph] peer call to m_one not passing yet: graph-peer-call-url-not-allowed','[conversation-graph] peer call to m_one not passing yet: graph-peer-call-status-403']);
  note('graph-peer-call-timeout');note('graph-peer-call-status-403','peer call to m_two');
  expect(console.warn).toHaveBeenCalledTimes(4);
  expect(graph.openStepFailures.get('peer call to m_one')).toBe('graph-peer-call-timeout');
});
it('writes a reason that came back and stays once the quiet window is over',()=>{
  const clock=vi.spyOn(performance,'now').mockReturnValue(1);
  graph.noteOpenStep('s',new Error('graph-a'));graph.noteOpenStep('s',new Error('graph-b'));graph.noteOpenStep('s',new Error('graph-a'));
  expect(console.warn).toHaveBeenCalledTimes(2);
  clock.mockReturnValue(1+GRAPH_DEFAULT_REPORT_WINDOW_MS);graph.noteOpenStep('s',new Error('graph-a'));graph.noteOpenStep('s',new Error('graph-a'));
  expect(vi.mocked(console.warn).mock.calls.map(call=>String(call[0]).split(': ')[1])).toEqual(['graph-a','graph-b','graph-a']);
});
it('names the machines that have not confirmed the graph here, once per change of the list',async()=>{
  const url=(host:string)=>[{url:host,kind:'tailscale'}],machines={peer:{endpoints:url('http://100.64.0.9:4042')},second:{endpoints:url('http://127.0.0.1:9')}};let waiting=['peer','second'];
  graph.native={identity:{loadIdentity:()=>({machineId:'self'}),loadRegistry:()=>({machines})},endpointResolver:{resolve:(_id:string,endpoints:unknown[])=>endpoints}};
  graph.store=()=>({waitingMembers:()=>waiting,pins:()=>[]});
  await graph.distribute(publication);await graph.distribute(publication);waiting=['peer'];await graph.distribute(publication);
  expect(vi.mocked(console.warn).mock.calls.map(call=>String(call[0])).filter(line=>line.includes('not ready yet'))).toEqual([
    '[conversation-graph] not ready yet, the graph is not confirmed here by: peer (no allowed address), second','[conversation-graph] not ready yet, the graph is not confirmed here by: peer (no allowed address)']);
});
});
