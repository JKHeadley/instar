/** Native-only transport fixtures. No model, production credential, or live endpoint. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { startCodexMemoryReplyBroker, type CodexMemoryNativeReply } from '../../src/core/codexMemoryReplyBroker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe.skipIf(process.platform !== 'linux')('Native-final-only Codex reply broker on supported Linux',()=>{
 let root:string,scopeDir:string,homeDir:string,memoryDir:string,ledgerRoot:string,port:number,server:http.Server;
 let mode:'ok'|'unknown'|'revoked';
 let received:Array<{path:string;body:Record<string,unknown>;authorization:string|undefined}>;
 const brokers:Array<ReturnType<typeof startCodexMemoryReplyBroker>>=[];
 const audienceKey='person:fixture-member';
 const target={path:'/telegram/reply/17',agentId:'fixture-agent'};
 const reply=():CodexMemoryNativeReply=>({
  inputId:'fixture-input',sessionId:'fixture-session',runtimeId:'fixture-runtime',threadId:'fixture-thread',turnId:'fixture-turn',itemId:'fixture-item',
  custody:{sessionKey:'17',messageId:'tg-123',sequence:1,audienceKey},text:'The trusted native final answer.',
 });
 const write=(name:string,value:unknown)=>fs.writeFileSync(path.join(homeDir,name),JSON.stringify(value),{mode:0o600});
 const activate=(value=reply())=>{
  write('active-input.json',{state:'active',id:value.inputId,sessionId:value.sessionId,runtimeId:value.runtimeId,turnId:value.turnId,custody:value.custody});
  write('runtime-state.json',{state:'ready',sessionId:value.sessionId,runtimeId:value.runtimeId,threadId:value.threadId,heartbeatAt:Date.now()});
 };
 const start=()=>{
  const broker=startCodexMemoryReplyBroker({scopeDir,homeDir,memoryDir,ledgerRoot,audienceKey,port,authToken:'mps_fixture-session'});
  brokers.push(broker);return broker;
 };
 const journal=()=>path.join(ledgerRoot,fs.readdirSync(ledgerRoot).find(name=>name.startsWith('native-replies-'))!);
 const prepared=()=>{
  const dir=journal(),name=fs.readdirSync(dir).find(name=>name.endsWith('.prepared.json'))!;
  return JSON.parse(fs.readFileSync(path.join(dir,name),'utf8')) as {deliveryId:string;reply:CodexMemoryNativeReply;destination:typeof target;bindingHash:string};
 };
 const event=(id:string)=>JSON.parse(fs.readFileSync(path.join(homeDir,'reply-events',reply().inputId+'.'+id+'.json'),'utf8')) as Record<string,unknown>;
 beforeEach(async()=>{
  root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'codex-native-broker-')));
  scopeDir=path.join(root,'work');homeDir=path.join(root,'home');memoryDir=path.join(root,'memory');ledgerRoot=path.join(root,'private-deliveries');
  for(const dir of [scopeDir,homeDir,memoryDir,ledgerRoot])fs.mkdirSync(dir,{mode:0o700});
  write('reply-target.json',target);activate();mode='ok';received=[];
  server=http.createServer((req,res)=>{
   const chunks:Buffer[]=[];req.on('data',(b:Buffer)=>chunks.push(b));
   req.on('end',()=>{
    received.push({path:req.url??'',body:JSON.parse(Buffer.concat(chunks).toString('utf8')),authorization:req.headers.authorization});
    if(mode==='unknown'){req.socket.destroy();return;}
    res.writeHead(mode==='revoked'?403:200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(mode==='revoked'?{notSent:true,safeToResend:true}:{ok:true,messageId:99}));
   });
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));port=(server.address() as {port:number}).port;
 });
 afterEach(async()=>{
  for(const broker of brokers.splice(0))await broker.close();
  await new Promise<void>(resolve=>server.close(()=>resolve()));
  SafeFsExecutor.safeRmSync(root,{recursive:true,force:true,operation:'tests/native-codex-broker'});
 });
 it('durably prepares exact original text, native identity and fixed destination without HTTP',async()=>{
  const broker=start(),value=reply();broker.prepareNativeReply(value);
  expect(received).toHaveLength(0);
  expect(prepared()).toMatchObject({reply:value,destination:target});
  // Retirement of model input cannot erase the prepared native final.
  write('active-input.json',{state:'idle'});
  expect(prepared().reply.text).toBe(value.text);
  expect(await broker.publishNativeReply(value)).toEqual({status:'refused'});
  expect(received).toHaveLength(0);
 });
 it('sends only through the in-process native capability and records exact provenance privately',async()=>{
  const broker=start(),value=reply();broker.prepareNativeReply(value);
  expect(await broker.publishNativeReply(value)).toEqual({status:'sent'});
  expect(received).toEqual([{path:target.path,body:{text:value.text},authorization:'Bearer mps_fixture-session'}]);
  expect(event(prepared().deliveryId)).toMatchObject({inputId:value.inputId,sessionId:value.sessionId,runtimeId:value.runtimeId,
   threadId:value.threadId,turnId:value.turnId,itemId:value.itemId,custody:value.custody,status:'sent'});
 });
 it('has no watcher, wrapper or filesystem-to-send entry even when old tool queue files contain later IDs',async()=>{
  const broker=start();
  fs.mkdirSync(path.join(scopeDir,'.instar-replies'),{mode:0o700});
  for(let i=0;i<4;i++)fs.writeFileSync(path.join(scopeDir,'.instar-replies',randomUUID()+'.json'),
   JSON.stringify({id:randomUUID(),text:'Forged tool final',spoolId:randomUUID(),...reply()}),{mode:0o600});
  await broker.flush();
  expect(received).toHaveLength(0);
  expect(fs.existsSync(path.join(scopeDir,'.instar','scripts','app-reply.sh'))).toBe(false);
  expect(fs.readdirSync(journal())).toHaveLength(0);
 });
 it.each(['custody','audience','message','sequence'] as const)('refuses missing or mismatched canonical custody: %s',async(change)=>{
  const broker=start(),value=reply();
  if(change==='custody')delete value.custody;
  else if(change==='audience')value.custody!.audienceKey='person:other';
  else if(change==='message')value.custody!.messageId='tg-OTHER';
  else value.custody!.sequence=2;
  expect(()=>broker.prepareNativeReply(value)).toThrow();
  expect(await broker.publishNativeReply(value)).toEqual({status:'refused'});
  expect(received).toHaveLength(0);
 });
 it.each(['input','runtime','turn','idle','revoked'] as const)('refuses private active-state drift before POST: %s',async(change)=>{
  const broker=start(),value=reply();broker.prepareNativeReply(value);
  if(change==='revoked')write('runtime-state.json',{state:'failed',sessionId:value.sessionId,runtimeId:value.runtimeId,threadId:value.threadId});
  else {
   const active={state:'active',id:value.inputId,sessionId:value.sessionId,runtimeId:value.runtimeId,turnId:value.turnId,custody:value.custody};
   if(change==='input')active.id='later-input';
   if(change==='runtime')active.runtimeId='later-runtime';
   if(change==='turn')active.turnId='later-turn';
   if(change==='idle')active.state='idle';
   write('active-input.json',active);
  }
  expect(await broker.publishNativeReply(value)).toEqual({status:'refused'});
  expect(prepared().reply).toEqual(value);expect(received).toHaveLength(0);
 });
 it('does not publish unprepared native content',async()=>{
  expect(await start().publishNativeReply(reply())).toEqual({status:'refused'});expect(received).toHaveLength(0);
 });
 it('returns the prior success for an identical native item and refuses changed payload under its reservation',async()=>{
  const broker=start(),value=reply();broker.prepareNativeReply(value);
  expect(await broker.publishNativeReply(value)).toEqual({status:'sent'});
  write('active-input.json',{state:'idle'});
  expect(await broker.publishNativeReply(value)).toEqual({status:'sent'});
  expect(await broker.publishNativeReply({...value,text:'Different payload'})).toEqual({status:'refused'});
  expect(received).toHaveLength(1);
 });
 it('fences a different native item after unknown delivery across a new work/home session',async()=>{
  mode='unknown';const first=start(),value=reply();first.prepareNativeReply(value);
  expect(await first.publishNativeReply(value)).toEqual({status:'unknown'});
  await first.close();brokers.splice(brokers.indexOf(first),1);
  scopeDir=path.join(root,'next-work');homeDir=path.join(root,'next-home');
  fs.mkdirSync(scopeDir,{mode:0o700});fs.mkdirSync(homeDir,{mode:0o700});write('reply-target.json',target);activate();
  const second=start();mode='ok';
  expect(await second.publishNativeReply(value)).toEqual({status:'unknown'});
  expect(()=>second.prepareNativeReply({...value,itemId:'different-item'})).toThrow('native-reply-identity-conflict');
  expect(await second.publishNativeReply({...value,itemId:'different-item'})).toEqual({status:'refused'});
  expect(prepared().reply).toEqual(value);expect(received).toHaveLength(1);
 });
 it('retains a full-capacity JSON-escaped final and does not retry an ambiguous send',async()=>{
  mode='unknown';const broker=start(),value={...reply(),text:String.fromCharCode(1).repeat(16000)};
  broker.prepareNativeReply(value);
  expect(await broker.publishNativeReply(value)).toEqual({status:'unknown'});
  expect(prepared().reply.text).toBe(value.text);
  expect(await broker.publishNativeReply(value)).toEqual({status:'unknown'});expect(received).toHaveLength(1);
 });
 it('honors actual server authority refusal without claiming delivery',async()=>{
  mode='revoked';const broker=start(),value=reply();broker.prepareNativeReply(value);
  expect(await broker.publishNativeReply(value)).toEqual({status:'refused'});expect(received).toHaveLength(1);
 });
 it('rejects ledger placement inside persistent model-readable audience memory',()=>{
  ledgerRoot=path.join(memoryDir,'unsafe-ledger');fs.mkdirSync(ledgerRoot,{mode:0o700});
  expect(start).toThrow('preparation-refused');
 });
 it('rejects linked private active metadata and never posts through it',async()=>{
  const broker=start(),value=reply();broker.prepareNativeReply(value);
  fs.renameSync(path.join(homeDir,'active-input.json'),path.join(homeDir,'original-active.json'));
  fs.symlinkSync(path.join(homeDir,'original-active.json'),path.join(homeDir,'active-input.json'));
  expect(await broker.publishNativeReply(value)).toEqual({status:'refused'});expect(received).toHaveLength(0);
 });
});


describe.skipIf(process.platform === 'linux')('Native broker requires descriptor-anchored Linux custody', () => {
  it('refuses startup on an unsupported host without a pathname fallback', () => {
    const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'codex-native-unsupported-')));
    const scopeDir=path.join(root,'work'),homeDir=path.join(root,'home'),memoryDir=path.join(root,'memory'),ledgerRoot=path.join(root,'ledger');
    for(const dir of [scopeDir,homeDir,memoryDir,ledgerRoot]) fs.mkdirSync(dir,{mode:0o700});
    fs.writeFileSync(path.join(homeDir,'reply-target.json'),JSON.stringify({path:'/telegram/reply/17'}),{mode:0o600});
    try {
      expect(()=>startCodexMemoryReplyBroker({scopeDir,homeDir,memoryDir,ledgerRoot,audienceKey:'person:fixture',port:4042,authToken:'mps_fixture'})).toThrow('preparation-refused');
    } finally {
      SafeFsExecutor.safeRmSync(root,{recursive:true,force:true,operation:'tests/unit/codex-memory-reply-broker.unsupported'});
    }
  });
});
