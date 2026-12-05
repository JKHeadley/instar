/** Only trusted native final events can invoke this transport. No file watcher or tool reply script exists. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
export interface CodexMemoryReplyBrokerOptions { scopeDir:string; homeDir:string; ledgerRoot:string; audienceKey:string; memoryDir:string; port:number; authToken:string }
export interface CodexMemoryNativeReply {
  inputId:string; sessionId:string; runtimeId:string; threadId:string; turnId:string; itemId:string;
  custody?: {sessionKey:string;messageId:string|number;sequence:number;audienceKey:string}; text:string;
}
type Status='sent'|'refused'|'unknown';
interface Outcome {status:Status;operationId?:string}
interface Target {path:string;conversationId?:number;bindToken?:string;agentId?:string}
interface Directory {fd:number;named:string;anchored:string;dev:number;ino:number}
const MAX_TEXT=16000, MAX_FILE=MAX_TEXT*6+32768;
const hash=(value:unknown):string=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** HTTP success is not delivery: each channel has a concrete receipt contract. */
function deliveryOutcome(target: Target, code: number, value: unknown): Outcome {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { status: 'unknown' };
  const body = value as Record<string, unknown>;
  const operationId = typeof body.operationId === 'string' && /^(legacy:)?[A-Za-z0-9~-]{8,96}$/.test(body.operationId)
    ? body.operationId : undefined;
  const outcome = (status: Status): Outcome => ({ status, ...(operationId ? { operationId } : {}) });
  if (body.safeToResend === false || body.ambiguous === true || body.held === true
    || body.error === 'telegram-origin-held' || body.suppressedDuplicate === true || body.suppressedDuplicate === 'inflight') {
    return outcome('unknown');
  }
  if (code >= 200 && code < 300) {
    if (target.path.startsWith('/telegram/')) {
      const messageId = body.messageId;
      if (body.ok === true && (body.idempotent === true || (typeof messageId === 'number' && Number.isSafeInteger(messageId) && messageId > 0))) return outcome('sent');
    } else if (target.path === '/app/session-reply') {
      if (body.ok === true && typeof body.eventId === 'string' && body.eventId.length > 0) return outcome('sent');
    } else if (target.path === '/slack/session-reply') {
      if (body.ok === true && (body.idempotent === true || (typeof body.ts === 'string' && /^[0-9]+\.[0-9]+$/.test(body.ts)))) return outcome('sent');
    } else if (target.path === '/threadline/session-reply') {
      const send = body.send && typeof body.send === 'object' && !Array.isArray(body.send) ? body.send as Record<string, unknown> : null;
      if (body.sent === true && send?.success === true && send.safeToResend !== false && send.ambiguous !== true) return outcome('sent');
    } else if (target.path.startsWith('/whatsapp/send/')) {
      const expected = decodeURIComponent(target.path.slice('/whatsapp/send/'.length));
      if (body.ok === true && body.jid === expected) return outcome('sent');
    }
  }
  // A status code alone does not prove the adapter never accepted a send.
  if (body.notSent === true && body.safeToResend !== false && body.ambiguous !== true) return outcome('refused');
  return outcome('unknown');
}

function directory(target: string): Directory {
  const stat = fs.lstatSync(target);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('codex-memory-broker-directory-refused');
  const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
  try {
    const opened = fs.fstatSync(fd);
    if (opened.dev !== stat.dev || opened.ino !== stat.ino) throw new Error('codex-memory-broker-directory-changed');
    // Use an open directory descriptor for all child operations. A scope may
    // rename its queue and replace the pathname, but cannot redirect this fd.
    for (const prefix of ['/proc/self/fd', '/dev/fd']) {
      const anchored = `${prefix}/${fd}`;
      try {
        const through = fs.statSync(`${anchored}/.`);
        if (through.dev === opened.dev && through.ino === opened.ino) return { fd, named: target, anchored, dev: stat.dev, ino: stat.ino };
      } catch { /* This OS does not expose traversable directory descriptors here. */ }
    }
    throw new Error('codex-memory-broker-directory-descriptors-unavailable');
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
}

function unchanged(dir: Directory): boolean {
  try {
    const stat = fs.lstatSync(dir.named);
    return stat.isDirectory() && !stat.isSymbolicLink() && stat.dev === dir.dev && stat.ino === dir.ino;
  } catch { return false; }
}

function makeDirectory(parent: Directory, name: string): Directory {
  if (!unchanged(parent)) throw new Error('codex-memory-broker-parent-changed');
  const target = path.join(parent.anchored, name);
  try { fs.mkdirSync(target, { mode: 0o700 }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new Error('codex-memory-broker-directory-unavailable'); }
  const child = directory(target);
  child.named = path.join(parent.named, name);
  if (!unchanged(parent) || !unchanged(child)) { fs.closeSync(child.fd); throw new Error('codex-memory-broker-parent-changed'); }
  try {
    fs.fsyncSync(child.fd);
    fs.fsyncSync(parent.fd);
    return child;
  } catch (error) { fs.closeSync(child.fd); throw error; }
}

function readRegular(dir: Directory, filename: string, maxBytes: number): { value: unknown; stat: fs.Stats } {
  if (!unchanged(dir)) throw new Error('codex-memory-broker-parent-changed');
  const target = path.join(dir.anchored, filename);
  const before = fs.lstatSync(target);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > maxBytes) {
    throw new Error('codex-memory-broker-file-refused');
  }
  const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.nlink !== 1 || opened.size > maxBytes || opened.dev !== before.dev || opened.ino !== before.ino) {
      throw new Error('codex-memory-broker-file-changed');
    }
    const bytes = Buffer.alloc(maxBytes + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = fs.readSync(fd, bytes, length, bytes.length - length, null);
      if (count === 0) break;
      length += count;
    }
    if (length > maxBytes || !unchanged(dir)) throw new Error('codex-memory-broker-file-refused');
    const after = fs.fstatSync(fd);
    if (after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.nlink !== 1) {
      throw new Error('codex-memory-broker-file-changed');
    }
    let value: unknown;
    try { value = JSON.parse(bytes.subarray(0, length).toString('utf8')); }
    catch { value = undefined; }
    return { value, stat: opened };
  } finally { fs.closeSync(fd); }
}

function fixedTarget(home: Directory): Target {
  const { value, stat } = readRegular(home, 'reply-target.json', 4096);
  if ((stat.mode & 0o077) !== 0 || !value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('codex-memory-broker-target-refused');
  }
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some((key) => !['path', 'conversationId', 'bindToken', 'agentId', 'ledgerRoot', 'audienceKey'].includes(key))) {
    throw new Error('codex-memory-broker-target-refused');
  }
  if (typeof raw.path !== 'string' || !(/^\/telegram\/reply\/[1-9][0-9]*$/.test(raw.path)
    || raw.path === '/app/session-reply' || raw.path === '/slack/session-reply'
    || raw.path === '/threadline/session-reply'
    || /^\/whatsapp\/send\/(?:%2B)?[0-9]+(?:%40s\.whatsapp\.net)?$/i.test(raw.path))) {
    throw new Error('codex-memory-broker-target-refused');
  }
  if (raw.conversationId !== undefined && (!Number.isSafeInteger(raw.conversationId) || raw.conversationId === 0)) {
    throw new Error('codex-memory-broker-target-refused');
  }
  if (raw.path === '/app/session-reply' && raw.conversationId === undefined) throw new Error('codex-memory-broker-target-refused');
  for (const key of ['bindToken', 'agentId']) {
    if (raw[key] !== undefined && (typeof raw[key] !== 'string' || !(raw[key] as string).length
      || (raw[key] as string).length > 1024 || /[\r\n\0]/.test(raw[key] as string))) {
      throw new Error('codex-memory-broker-target-refused');
    }
  }
  return { path: raw.path, conversationId: raw.conversationId as number | undefined, bindToken: raw.bindToken as string | undefined, agentId: raw.agentId as string | undefined };
}


interface Prepared {reply:CodexMemoryNativeReply;bindingHash:string;deliveryId:string;destination:{path:string;conversationId?:number;agentId?:string};preparedAt:number}
export function startCodexMemoryReplyBroker(options:CodexMemoryReplyBrokerOptions):{
 prepareNativeReply(reply:CodexMemoryNativeReply):void;
 publishNativeReply(reply:CodexMemoryNativeReply):Promise<Outcome>;
 flush():Promise<void>;close():Promise<void>;
} {
 const dirs:Directory[]=[];
 let home:Directory,ledger:Directory,events:Directory,target:Target;
 let stopped=false, activeRequest:http.ClientRequest|null=null;
 const inFlight=new Map<string,Promise<Outcome>>();
 let closeTask:Promise<void>|null=null;
 try {
  if(!Number.isInteger(options.port)||options.port<1||options.port>65535||!/^mps_[A-Za-z0-9_-]+$/.test(options.authToken)
   ||!options.audienceKey||options.audienceKey.length>4096||/[\r\n\0]/.test(options.audienceKey)
   ||!path.isAbsolute(options.ledgerRoot)||!path.isAbsolute(options.memoryDir))throw new Error('authority-refused');
  home=directory(options.homeDir);dirs.push(home);
  const parent=directory(options.ledgerRoot);dirs.push(parent);
  const canonical=fs.realpathSync(parent.named);
  const contains=(base:string,candidate:string):boolean=>{const relative=path.relative(base,candidate);return relative===''||(relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative));};
  for(const root of [options.scopeDir,options.memoryDir,options.homeDir]){
   const real=fs.realpathSync(root);if(contains(real,canonical)||contains(canonical,real))throw new Error('ledger-overlap');
  }
  for(const dir of [home,parent]){const stat=fs.fstatSync(dir.fd);if(stat.mode&0o077||process.getuid&&stat.uid!==process.getuid())throw new Error('private-directory-required');}
  if(canonical!==options.ledgerRoot||fs.realpathSync(home.named)!==options.homeDir)throw new Error('canonical-directory-required');
  target=fixedTarget(home);
  ledger=makeDirectory(parent,'native-replies-'+hash([options.audienceKey,target.path,target.agentId??null,target.conversationId??null]));dirs.push(ledger);
  events=makeDirectory(home,'reply-events');dirs.push(events);
 }catch{for(const dir of dirs)fs.closeSync(dir.fd);throw new Error('codex-memory-reply-broker-preparation-refused');}
 const destination={path:target.path,...(target.conversationId!==undefined?{conversationId:target.conversationId}:{}),...(target.agentId?{agentId:target.agentId}:{})};
 const identifier=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
 function normalize(value:CodexMemoryNativeReply):CodexMemoryNativeReply {
  const c=value?.custody;
  const plain=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=1024&&!/[\r\n\0]/.test(v);
  if(!value||![value.inputId,value.sessionId,value.runtimeId,value.threadId,value.turnId,value.itemId].every(identifier)
   ||typeof value.text!=='string'||!value.text.trim()||value.text.length>MAX_TEXT||!c||!plain(c.sessionKey)
   ||!(plain(c.messageId)||Number.isSafeInteger(c.messageId))||!Number.isSafeInteger(c.sequence)||c.sequence<1||c.audienceKey!==options.audienceKey)throw new Error('native-reply-custody-required');
  return {inputId:value.inputId,sessionId:value.sessionId,runtimeId:value.runtimeId,threadId:value.threadId,turnId:value.turnId,itemId:value.itemId,
   custody:{sessionKey:c.sessionKey,messageId:c.messageId,sequence:c.sequence,audienceKey:c.audienceKey},text:value.text};
 }
 const reservation=(reply:CodexMemoryNativeReply):string=>hash([reply.custody!.sessionKey,reply.custody!.messageId,reply.custody!.sequence,reply.custody!.audienceKey]);
 function privateJson(dir:Directory,filename:string,limit=MAX_FILE):unknown {
  const read=readRegular(dir,filename,limit);
  if(read.stat.mode&0o077||process.getuid&&read.stat.uid!==process.getuid())throw new Error('private-record-required');
  return read.value;
 }
 function durable(dir:Directory,filename:string,value:unknown):void {
  if(!unchanged(dir))throw new Error('private-directory-changed');
  const fd=fs.openSync(path.join(dir.anchored,filename),fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
  try{fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fs.fsyncSync(dir.fd);
 }
 function current(reply:CodexMemoryNativeReply):void {
  if(stopped||!dirs.every(unchanged))throw new Error('native-reply-not-current');
  const active=privateJson(home,'active-input.json',8192) as Record<string,unknown>;
  const runtime=privateJson(home,'runtime-state.json',8192) as Record<string,unknown>;
  if(!active||active.state!=='active'||active.id!==reply.inputId||active.sessionId!==reply.sessionId||active.runtimeId!==reply.runtimeId
   ||active.turnId!==reply.turnId||hash(active.custody)!==hash(reply.custody)||!runtime||runtime.state!=='ready'
   ||runtime.sessionId!==reply.sessionId||runtime.runtimeId!==reply.runtimeId||runtime.threadId!==reply.threadId)throw new Error('native-reply-not-current');
 }
 function prepared(reply:CodexMemoryNativeReply):Prepared {
  const value=privateJson(ledger,reservation(reply)+'.prepared.json') as Prepared;
  if(!value||value.bindingHash!==hash(reply)||hash(value.reply)!==hash(reply)||hash(value.destination)!==hash(destination)||!identifier(value.deliveryId))throw new Error('native-reply-identity-conflict');
  return value;
 }
 function prepareNativeReply(raw:CodexMemoryNativeReply):void {
  const reply=normalize(raw);current(reply);
  try{durable(ledger,reservation(reply)+'.prepared.json',{reply,bindingHash:hash(reply),deliveryId:randomUUID(),destination,preparedAt:Date.now()} satisfies Prepared);}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;prepared(reply);}
 }
 function saveEvent(value:Prepared,outcome:Outcome):void {
  const {text:_text,...binding}=value.reply;
  const filename=value.reply.inputId+'.'+value.deliveryId+'.json';
  try{durable(events,filename,{...binding,deliveryId:value.deliveryId,...outcome,textHash:hash(value.reply.text),recordedAt:Date.now()});}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
   const old=privateJson(events,filename) as Record<string,unknown>;
   if(old.deliveryId!==value.deliveryId||old.status!==outcome.status||old.textHash!==hash(value.reply.text))throw new Error('native-reply-event-conflict');
  }
 }
  function post(id: string, text: string): Promise<Outcome> {
    return new Promise((resolve) => {
      const body: { text: string; conversationId?: number } = { text };
      if ((target.path === '/app/session-reply' || target.path === '/slack/session-reply') && target.conversationId !== undefined) body.conversationId = target.conversationId;
      const headers: Record<string, string> = {
        Authorization: `Bearer ${options.authToken}`,
        'Content-Type': 'application/json',
        'X-Instar-DeliveryId': id,
      };
      if (target.bindToken) headers['X-Instar-Bind-Token'] = target.bindToken;
      if (target.agentId) headers['X-Instar-AgentId'] = target.agentId;
      let settled = false;
      let deadline: ReturnType<typeof setTimeout> | null = null;
      const finish = (outcome: Outcome) => {
        if (settled) return;
        settled = true;
        if (deadline) clearTimeout(deadline);
        activeRequest = null;
        resolve(outcome);
      };
      try {
        const request = http.request({ hostname: '127.0.0.1', port: options.port, path: target.path, method: 'POST', headers }, (response) => {
          let bytes = 0;
          const chunks: Buffer[] = [];
          response.on('data', (data: Buffer) => {
            bytes += data.length;
            if (bytes > 16_384) { response.destroy(); finish({ status: 'unknown' }); }
            else chunks.push(data);
          });
          response.once('aborted', () => finish({ status: 'unknown' }));
          response.once('error', () => finish({ status: 'unknown' }));
          response.once('end', () => {
            try { finish(deliveryOutcome(target, response.statusCode ?? 0, JSON.parse(Buffer.concat(chunks).toString('utf8')))); }
            catch { finish({ status: 'unknown' }); }
          });
        });
        activeRequest = request;
        deadline = setTimeout(() => { request.destroy(); finish({ status: 'unknown' }); }, 5000);
        request.once('error', () => finish({ status: 'unknown' }));
        request.end(JSON.stringify(body));
      } catch { finish({ status: 'unknown' }); }
    });
  }


 async function publish(raw:CodexMemoryNativeReply):Promise<Outcome> {
  let reply:CodexMemoryNativeReply,value:Prepared,key:string;
  try{reply=normalize(raw);value=prepared(reply);key=reservation(reply);}catch{return {status:'refused'};}
  const outcomeFile=key+'.outcome.json';
  try{
   const old=privateJson(ledger,outcomeFile) as Outcome&{bindingHash:string};
   if(old.bindingHash!==hash(reply)||!['sent','refused','unknown'].includes(old.status))return {status:'refused'};
   const result:Outcome={status:old.status,...(old.operationId?{operationId:old.operationId}:{})};saveEvent(value,result);return result;
  }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')return {status:'refused'};}
  try{current(reply);}catch{return {status:'refused'};}
  let result:Outcome;
  try{durable(ledger,key+'.attempt.json',{bindingHash:hash(reply),deliveryId:value.deliveryId,reply,destination,attemptedAt:Date.now()});}
  catch(error){
   if((error as NodeJS.ErrnoException).code!=='EEXIST')return {status:'refused'};
   result={status:'unknown'};saveEvent(value,result);return result;
  }
  // No await separates the current-custody check from starting the fixed HTTP request.
  try{current(reply);}catch{result={status:'refused'};durable(ledger,outcomeFile,{...result,bindingHash:hash(reply),recordedAt:Date.now()});saveEvent(value,result);return result;}
  result=await post(value.deliveryId,reply.text);
  try{durable(ledger,outcomeFile,{...result,bindingHash:hash(reply),recordedAt:Date.now()});saveEvent(value,result);}catch{return {status:'unknown'};}
  return result;
 }
 return {
  prepareNativeReply,
  publishNativeReply(raw){
   let key:string;try{const reply=normalize(raw);prepared(reply);key=reservation(reply);}catch{return Promise.resolve({status:'refused'});}
   const prior=inFlight.get(key);if(prior)return prior;
   const pending=publish(raw).finally(()=>{inFlight.delete(key);});inFlight.set(key,pending);return pending;
  },
  async flush(){await Promise.allSettled([...inFlight.values()]);},
  close(){
   if(closeTask)return closeTask;
   stopped=true;activeRequest?.destroy();
   closeTask=Promise.allSettled([...inFlight.values()]).then(()=>{for(const dir of dirs)fs.closeSync(dir.fd);});
   return closeTask;
  },
 };
}
