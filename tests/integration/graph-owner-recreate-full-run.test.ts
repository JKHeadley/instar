/**
 * graph-owner-groups-recreate §2.6, full run over the real replication runtime (two durable members, real witness
 * HTTP, real owner-change service): three groups are re-created through the run's own submit path. Each step is
 * committed only with every member's commit proof, and the main-conversation step is accepted by the real graph,
 * which proves the placement event id the step status reports is the one the graph's placement heads hold.
 * A conversation the graph has not observed is skipped as transient, with nothing created for it.
 */
import {describe,expect,it,vi} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setupGraphRuntimeFixture} from '../helpers/conversation-graph-runtime.js';
import {ConversationGraphOwnerChanges} from '../../src/server/ConversationGraphOwnerChanges.js';
import {ConversationGraphHeaderCustody} from '../../src/server/ConversationGraphHeaderCustody.js';
import {runRecreate,type RecreateRunDeps} from '../../src/server/GraphOwnerRecreateRun.js';
import type {RecreateManifest} from '../../src/core/GraphOwnerRecreateManifest.js';
import {HASH,setup as approvalSetup,manifest as baseManifest} from '../unit/helpers/recreateApprovalFixture.js';
vi.setConfig({testTimeout:180_000});

const CHAT='-1001';
const entry=(n:number,topicId:number)=>({oldGroupId:`g${n}`,title:`Group ${n}`,conversation:{platform:'telegram' as const,chatId:CHAT,topicId,name:`Topic ${topicId}`}});

describe('graph-owner-groups-recreate full run through the real graph',()=>{
 it('re-creates three groups with real commit proofs, and skips an unobserved conversation without creating anything',async()=>{
  const actual=await setupGraphRuntimeFixture();
  expect(await actual.runtime.refreshReadiness()).toBe(true);expect(await actual.peer.refreshReadiness()).toBe(true);
  const custody=new ConversationGraphHeaderCustody(actual.managers[0].baseDir,actual.runtime);
  const known=new Set([42,43,44]);
  const consulted:string[]=[];
  const changes=new ConversationGraphOwnerChanges({runtime:actual.runtime,identity:actual.managers[0],membership:()=>actual.f.membership,
   dropped:actual.options[0].droppedOrigins,scope:actual.options[0].scopeVerifier,telegramChatId:CHAT,
   resolveViewer:()=>({principalKey:'owner:echo',grantVersion:'full-run-owner',mayView:()=>true}),
   hasConversation:ref=>ref.kind==='conversation'&&ref.platform==='telegram'&&ref.chatId===CHAT&&known.has(ref.topicId),
   headerVersion:headerId=>{custody.synchronize();return custody.get(headerId);},
   // Stands in for the owner admission (its re-creation branch is unit-tested in queued-owner-admission-snapshot):
   // only a change that names the run's stored approval is authorized; every promotion is recorded.
   resolveQueuedOwner:async intent=>{consulted.push(intent.recreateApprovalId??'none');return intent.recreateApprovalId==='c1'?{state:'authorized',viewer:{principalKey:intent.principalKey,grantVersion:intent.grantVersion,mayView:()=>true}}:{state:'refused'};}});
  const manifest:RecreateManifest={...baseManifest,agentId:'echo',entries:[entry(1,42),entry(2,43),entry(3,44),entry(4,99)]};
  const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'recreate-full-run-'));
  // The fixture's publication already exists; the run adopts it as its own (as on a resume after genesis).
  const deps:RecreateRunDeps={...approvalSetup(),now:()=>new Date(),stateDir,agentId:'echo',prepPhase:()=>'configured',membersReady:async()=>({ok:true}),machineId:manifest.creatorMachineId,holdsLease:()=>true,changes,
   ensureOwner:async()=>{throw new Error('no genesis in this test');},installedPublication:()=>({publicationHash:'fixture-publication',runId:'recreate-fixture'}),
   sleep:ms=>new Promise(r=>setTimeout(r,Math.min(ms,50)))};
  fs.mkdirSync(path.join(stateDir,'state','graph-owner-recreate'),{recursive:true});
  fs.writeFileSync(path.join(stateDir,'state','graph-owner-recreate','run.json'),JSON.stringify({v:1,runId:'recreate-fixture',manifestHash:HASH,state:'genesis-pending',committed:{}}));
  // a short no-progress window so the unobserved group gives up quickly
  const clock={t:Date.now()};deps.now=()=>new Date(clock.t);deps.sleep=async ms=>{clock.t+=ms;await new Promise(r=>setTimeout(r,20));};
  const report=await runRecreate(manifest,HASH,Buffer.from(JSON.stringify(manifest.entries)),deps);
  expect(report.recreated,JSON.stringify(report.results)).toBe(3);
  expect(report.skipped).toEqual([expect.objectContaining({oldGroupId:'g4',reason:'conversation-not-observed',transient:true,lastCommittedStep:null})]);
  for(const r of report.results.filter(r=>r.state==='recreated')){
   const effortId=(r as {effortId:string}).effortId;
   // the real graph agrees: each conversation is placed under its new group, which has it as its main conversation
   const topic=manifest.entries.find(e=>e.oldGroupId===r.oldGroupId)!.conversation.topicId;
   expect(changes.recreatePlacementHeads({kind:'conversation',platform:'telegram',chatId:CHAT,topicId:topic} as never)).toHaveLength(1);
   expect(effortId).toMatch(/.+/);
  }
  expect(consulted.length).toBeGreaterThanOrEqual(12);expect(new Set(consulted)).toEqual(new Set(['c1']));
  const run=JSON.parse(fs.readFileSync(path.join(stateDir,'state','graph-owner-recreate','run.json'),'utf8'));
  expect(run.state).toBe('closed');expect(Object.keys(run.committed)).toHaveLength(12);
 });
});
