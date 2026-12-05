/** graph-owner-groups-recreate E2E (spec Tests → E2E): the real CLI boots with the genesis hold file set, and
 * Conversations answers graph-genesis-held instead of starting a group; the new trust kind is accepted by the real
 * trust route. No phone, tunnel or pairing. All state is temporary. */
import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {spawn,type ChildProcess} from 'node:child_process';
import crypto from 'node:crypto';
import {MachineIdentityManager} from '../../src/core/MachineIdentity.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {GENESIS_HOLD_FILE} from '../../src/core/GraphGenesisHold.js';
import {normalCliFixtureConfig} from './conversation-graph-normal-cli-owned-boot.test.js';
vi.setConfig({testTimeout:120_000});

const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort(){const server=net.createServer();await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();if(!address||typeof address==='string')throw new Error('fixture-port');const port=address.port;await new Promise<void>(resolve=>server.close(()=>resolve()));return port;}

it('boots the real CLI with the hold set: no group is started, and the re-creation kind is a real trust kind',async()=>{
 const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'graph-recreate-hold-')),project=path.join(temporary,'project'),stateDir=path.join(project,'.instar'),token=crypto.randomUUID(),pin='synthetic-'+crypto.randomUUID();
 fs.mkdirSync(path.join(stateDir,'state'),{recursive:true});const port=await freePort(),config=normalCliFixtureConfig(project,port,token,pin);
 (config.multiMachine.conversationGraph as Record<string,unknown>).ownerRecreateEnabled=true;
 fs.writeFileSync(path.join(stateDir,'config.json'),JSON.stringify(config));fs.writeFileSync(path.join(stateDir,'jobs.json'),'[]');
 await new MachineIdentityManager(stateDir).generateIdentity({role:'awake'});
 fs.writeFileSync(path.join(stateDir,GENESIS_HOLD_FILE),JSON.stringify({v:1,setAt:new Date().toISOString(),runId:null}),{mode:0o600});
 const base=`http://127.0.0.1:${port}`;let child:ChildProcess|undefined,output='';
 const request=async(route:string,body?:unknown,proof?:string)=>{const response=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${token}`,...(proof?{'X-Instar-Operator-Session':proof}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});return{status:response.status,data:await response.json().catch(()=>({}))};};
 const childEnv:NodeJS.ProcessEnv={};for(const key of ['PATH','HOME','TMPDIR','LANG','LC_ALL','SHELL','USER','LOGNAME','TERM'])if(process.env[key]!==undefined)childEnv[key]=process.env[key];childEnv.INSTAR_TEST_REGISTRY_DIR=path.join(temporary,'registry');childEnv.npm_config_cache=path.join(temporary,'npm-cache');
 try{
  child=spawn(process.execPath,[path.resolve('dist/cli.js'),'server','start','--foreground','--no-telegram','--dir',project],{cwd:project,env:childEnv,stdio:['ignore','pipe','pipe']});
  child.stdout!.on('data',c=>{output+=String(c);});child.stderr!.on('data',c=>{output+=String(c);});
  let up=false;for(let i=0;i<350&&!up;i++){try{up=(await request('/health')).status===200;}catch{/* bounded readiness polling of own loopback child */}if(!up)await pause(100);}
  expect(up,output.slice(-2000)).toBe(true);
  const unlock=await request('/dashboard/unlock',{pin});expect(unlock.status).toBe(200);const proof=unlock.data.operatorSessionToken as string;
  // the owner's own dashboard visit would ordinarily start the group; under the hold it must not
  const roots=await request('/conversation-graph/roots?view=overview',undefined,proof);
  expect(roots.status,JSON.stringify(roots.data)).not.toBe(200);
  expect(JSON.stringify(roots.data)+output).toContain('graph-genesis-held');
  expect(fs.existsSync(path.join(stateDir,'conversation-graph'))&&fs.readdirSync(path.join(stateDir,'conversation-graph')).some(f=>f.includes('publication'))).toBe(false);
  // the run status route is mounted (flag on) and reports nothing started
  const run=await request('/internal/graph-owner-recreate/run');expect(run.status).toBe(200);expect(run.data).toMatchObject({running:false,run:null,report:null});
  // the trust route knows the kind: with no paired phone it answers no-approver, never an unknown-kind refusal
  const proposed=await request('/trust/requests',{change:{kind:'graph-owner-recreate',manifest:{purpose:'graph-owner-recreate',agentId:config.projectName,sourceHash:'b'.repeat(64),creatorMachineId:'m_'+'c'.repeat(32),members:[{machineId:'m_'+'c'.repeat(32),name:'Studio'}],entries:[{oldGroupId:'g1',title:'Group one',conversation:{platform:'telegram',chatId:'-1003742343280',topicId:101,name:'Topic one'}}]}}});
  expect(JSON.stringify(proposed.data),String(proposed.status)).toContain('no-approver');
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){const owned=child;owned.kill('SIGTERM');for(let i=0;i<60&&owned.exitCode===null&&owned.signalCode===null;i++)await pause(100);if(owned.exitCode===null&&owned.signalCode===null)owned.kill('SIGKILL');}
  SafeFsExecutor.safeRmSync(temporary,{recursive:true,force:true,operation:'tests/e2e/graph-owner-recreate-hold-alive.test.ts'});
 }
});
