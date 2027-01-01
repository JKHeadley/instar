// Real IndexedDB and CryptoKey structured cloning, isolated profile, no production browser/account.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ChromeCdpReloginBrowser, resolveChromeExecutable } from '../../src/core/ChromeCdpReloginBrowser.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { passkeyOpener } from '../helpers/passkeyStart.js';
import { TEST_CHROME_ARGS, useBrowserLane } from '../setup/browserLane.js';

useBrowserLane();

const HAS_CHROME = resolveChromeExecutable() !== null;
const moduleSource = fs.readFileSync(new URL('../../dashboard/console/chat-outbox.js', import.meta.url), 'utf8');
const setup = `window.mod = await import('/chat-outbox.js'); window.o = mod.getChatOutbox(); window.actor = {host:location.host,machineId:'outbox-fixture',deviceId:'browser-1',keyHash:'a'.repeat(64)}; window.session = await o.bindSession();`;

describe.skipIf(!HAS_CHROME)('browser pending-send IndexedDB — real isolated Chrome', () => {
  let server: http.Server;
  let origin: string;
  const dirs: string[] = [];
  const browsers: ChromeCdpReloginBrowser[] = [];
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      if (req.url === '/chat-outbox.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(moduleSource); }
      else { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>Isolated pending-send fixture</title><script type="module">import * as sibling from "/chat-outbox.js"; window.sibling=sibling;</script>'); }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });
  afterEach(async () => {
    for (const browser of browsers.splice(0)) await browser.close().catch(() => {});
    for (const dir of dirs.splice(0)) await SafeFsExecutor.safeRm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100, operation: 'console-chat-outbox-browser fixture cleanup' });
  });
  async function open(profile?: string, prepare = setup) {
    const dir = profile || fs.mkdtempSync(path.join(os.tmpdir(), 'instar-chat-outbox-'));
    if (!profile) dirs.push(dir);
    // Chrome started right after a close of the same profile has once not answered its first question.
    const start = passkeyOpener(() => {
      const made = new ChromeCdpReloginBrowser({ userDataDir: dir, headless: true, passkeyMode: true, launchTimeoutMs: 30_000, operationTimeoutMs: 20_000, extraChromeArgs: TEST_CHROME_ARGS, originPolicy: { holderOrigin: origin, apexHost: 'localhost', allowInsecure: true } });
      browsers.push(made);
      return made;
    }, (failed) => failed.close(), (ms) => console.info('[chat-outbox] Chrome started a second time after ms', ms));
    const browser = await start(origin); await browser.runInPage(`(async()=>{${prepare};return true})()`);
    return { browser, dir };
  }

  it('accepts a late picture only while the newest saved message still contains it', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const store=await o.history(session,actor,['fixture'],()=>true);
      const ref='ridge',digest='e'.repeat(64);
      const photo={id:'peak',attachments:[{display:'image',sha256:digest}]};
      const next={id:'trail',text:'Trail'};
      const save=async rows=>{
        const ticket=await store.begin(ref);
        await store.commit(ticket,{ref,rows,title:'Ridge',at:new Date().toISOString()});
        return ticket;
      };
      const first=await save([photo]);
      const late=await store.begin(ref);
      const second=await save([photo,next]);
      await store.picture?.(late,digest,new Uint8Array([1]),first,'peak');
      const kept=(await store.read(ref)).rows[0].attachments[0].preview?.byteLength || 0;
      const pending=await store.begin(ref);
      await save([next]);
      await store.picture?.(pending,digest,new Uint8Array([2]),second,'peak');
      await save([photo,next]);
      const gone=(await store.read(ref)).rows[0].attachments[0].preview?.byteLength || 0;
      return {kept,gone};
    })()`);
    expect(result).toEqual({ kept: 1, gone: 0 });
  }, 60_000);

  it('leaves an existing picture slot untouched on a second successful fetch', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const store=await o.history(session,actor,['fixture'],()=>true);
      const ref='orchard',digest='f'.repeat(64),snapshot=await store.begin(ref);
      await store.commit(snapshot,{ref,title:'Orchard',at:new Date().toISOString(),rows:[
        {id:'pear',attachments:[{display:'image',sha256:digest}]},
      ]});
      const put=IDBObjectStore.prototype.put;
      let writes=0;
      try {
        IDBObjectStore.prototype.put=function(row,...args){
          if(this.name==='epochs' && row.pictures?.length) writes++;
          return put.call(this,row,...args);
        };
        for(const n of [1,2]) await store.picture?.(await store.begin(ref),digest,new Uint8Array(n),snapshot,'pear');
      } finally { IDBObjectStore.prototype.put=put; }
      return {writes,size:(await store.read(ref)).rows[0].attachments[0].preview?.byteLength || 0};
    })()`);
    expect(result).toEqual({ writes: 1, size: 1 });
  }, 60_000);

  it('rejects late media after a refusal and retries a full history write without pictures', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const store=await o.history(session,actor,['fixture'],()=>true);
      const ref='forest',digest='c'.repeat(64);
      const snapshot=await store.begin(ref);
      const copy={ref,title:'Forest',at:new Date().toISOString(),rows:[
        {id:'path',text:'Trail',attachments:[{display:'image',sha256:digest}]},
      ]};
      await store.commit(snapshot,copy);
      const save=async ticket=>store.picture?.(ticket,digest,new Uint8Array([1]),snapshot,'path');
      const size=async()=> (await store.read(ref)).rows[0].attachments[0].preview?.byteLength || 0;
      const late=await store.begin(ref);
      await store.picture?.(await store.begin(ref),digest,null);
      await save(late);
      const refused=await size();
      await save(await store.begin(ref));
      const restored=await size();
      const put=IDBObjectStore.prototype.put;
      let full=false;
      try {
        IDBObjectStore.prototype.put=function(row,...args){
          if(this.name==='epochs' && row.pictures?.length){
            full=true;
            throw new DOMException('Full','QuotaExceededError');
          }
          return put.call(this,row,...args);
        };
        copy.rows[0].text='Bridge';
        await store.commit(await store.begin(ref),copy);
      } finally { IDBObjectStore.prototype.put=put; }
      return {refused,restored,full,after:await size(),text:(await store.read(ref)).rows[0].text};
    })()`);
    expect(result).toEqual({ refused: 0, restored: 1, full: true, after: 0, text: 'Bridge' });
  }, 60_000);

  it('keeps a version-one tab open and its saved text when encrypted previews cross the browser limit', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open(mod.CHAT_OUTBOX_DB,1);
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      let closed=false;
      db.onversionchange=()=>{closed=true;db.close()};
      try {
        const store=await o.history(session,actor,['fixture'],()=>true);
        const digest='d'.repeat(64);
        const save=async(ref,photo)=>{
          const ticket=await store.begin(ref);
          const row={id:'hill',text:ref};
          if(photo) row.attachments=[{display:'image',sha256:digest}];
          await store.commit(ticket,{ref,rows:[row],at:new Date().toISOString(),title:'Hills'});
          if(photo) await store.picture?.(await store.begin(ref),digest,new Uint8Array(10000000),ticket,'hill');
        };
        const read=async ref=>{
          const row=(await store.read(ref)).rows[0];
          return [row.text,row.attachments?.[0].preview?.byteLength || 0];
        };
        await save('older',false);
        await save('west',true);
        const first=await read('west');
        await save('east',true);
        return {closed,first,older:await read('older'),west:await read('west'),east:await read('east')};
      } finally { db.close(); }
    })()`);
    expect(result).toEqual({ closed: false, first: ['west', 10000000], older: ['older', 0],
      west: ['west', 0], east: ['east', 10000000] });
  }, 60_000);

  it('allows an older version-one writer to send after a history save and retains its encrypted pending message', async () => {
    const { browser } = await open(undefined, setup.split('window.session =')[0]);
    const result = await browser.runInPage<any>(`(async()=>{
      const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open(mod.CHAT_OUTBOX_DB,1);
        r.onupgradeneeded=()=>{
          const d=r.result;
          d.createObjectStore('epochs',{keyPath:'id'});
          d.createObjectStore('keys',{keyPath:'scope'});
          const entries=d.createObjectStore('entries',{keyPath:['scope','requestId']});
          entries.createIndex('scope','scope');
          entries.createIndex('order',['scope','conversation','sequence']);
          const parts=d.createObjectStore('parts',{keyPath:['scope','requestId','admissionId','file','part']});
          parts.createIndex('scope','scope');parts.createIndex('entry',['scope','requestId']);
        };
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      const scope=await o.identityScope(actor);
      const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      const indexKey=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign']);
      const requestId='previous',admissionId='first';
      const bytes=s=>new TextEncoder().encode(JSON.stringify(s));
      const sealed=await mod.sealOutboxBytes(crypto,key,bytes([1,scope,requestId,admissionId,'entry',null,null]),bytes({text:'Before upgrade',requestId,sequence:1}));
      await new Promise((resolve,reject)=>{
        const t=db.transaction(['epochs','keys','entries'],'readwrite');
        t.objectStore('epochs').put({id:'global',epoch:7});
        t.objectStore('keys').put({scope,key,indexKey});
        t.objectStore('entries').put({scope,requestId,admissionId,epoch:7,scopeEpoch:1,sealed});
        t.oncomplete=resolve;t.onabort=()=>reject(t.error);
      });
      let closed=false;
      db.onversionchange=()=>{db.close();closed=true};
      const session=await o.bindSession();
      const entries=await o.list(session,actor);
      const history=await o.history(session,actor,['test'],()=>true);
      const ref='telegram:41';
      await history.commit(await history.begin(ref),{ref,title:'Garden',rows:[{text:'Received'}],at:new Date().toISOString()});
      // The old open path is pinned, including across an agent downgrade.
      const legacy=mod.createChatOutbox({indexedDB:{open:name=>indexedDB.open(name,1)}});
      const oldSession=await legacy.bindSession();
      const sent=await legacy.admit(oldSession,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref,text:'Still sending'});
      const readable=(await o.list(session,actor)).find(r=>r.requestId===sent.requestId);
      db.close();
      return {closed,epoch:session.epoch,text:entries[0].text,sent:readable.text};
    })()`);
    expect(result).toEqual({ closed: false, epoch: 7, text: 'Before upgrade', sent: 'Still sending' });
  }, 60_000);

  // Sign-out erases the saved history and its index even when the queue and its key survive. Persist the history invalidation first and retry interrupted erasure on next open. Test this with an old tab, a late write and the same identity signing back in. Known expiry also hides an already visible offline chat. Remote Forget takes effect when learned.
  it('separates encrypted history and its index from the surviving queue across logout and interrupted erasure', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const ref='telegram:7192', login=['test-sign-in'];
      const copy={ref,title:'Secret label',at:new Date().toISOString(),rows:[{text:'Private history'}]};
      await o.admit(session,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref,text:'Unsent'});
      const openHistory=(record=actor,identity=login)=>o.history(session,record,identity,()=>true);
      const old=await openHistory();
      const inspect=async()=> {
        const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(mod.CHAT_OUTBOX_DB,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        try {
          return await new Promise((resolve,reject)=>{
            const t=db.transaction(['epochs','keys']);
            const rows=t.objectStore('epochs').getAll(),keys=t.objectStore('keys').count();
            t.oncomplete=()=>resolve({rows:rows.result.filter(r=>r.id.startsWith('history:')),keys:keys.result,
              global:rows.result.some(r=>r.id==='global'),scope:rows.result.some(r=>r.id.startsWith('scope:'))});
            t.onabort=()=>reject(t.error);
          });
        } finally {db.close()}
      };
      const slow=await old.begin(ref);
      await old.commit(await old.begin(ref),copy);
      const raw=JSON.stringify(await inspect());
      const roundTrip=(await old.read(ref)).rows[0].text;
      const title=(await old.list())[0].title;
      const other=await openHistory({...actor,deviceId:'browser-2'});
      const next=await openHistory(actor,['different-login']);
      const isolated=!(await other.read(ref)) && !(await next.read(ref)) && !(await next.list()).length;
      await old.commit(await old.begin(ref),null);
      const empty=!(await old.commit(slow,copy)) && !(await old.read(ref)) && !(await old.list()).length;
      await old.commit(await old.begin(ref),copy);
      const late=await old.begin(ref);
      // A sibling browsing context has its own module instance and shares this origin's IDB.
      const sibling=document.createElement('iframe');
      const ready=new Promise(resolve=>{sibling.onload=resolve});
      sibling.src='/';document.body.append(sibling);await ready;
      const siblingMod=sibling.contentWindow.sibling;
      await siblingMod.retireHistory();sibling.remove();
      const blocked=await old.commit(late,copy).then(()=>false,()=>true);
      const fresh=await openHistory();
      const clean=!(await fresh.read(ref)) && !(await fresh.list()).length && !(await inspect()).rows.length;
      await fresh.commit(await fresh.begin(ref),copy);
      localStorage.setItem(mod.HISTORY_FENCE,'erase:interrupted');
      await mod.recoverHistory();
      const after=await inspect(),queue=(await o.list(session,actor))[0].text;
      const recovered=await openHistory();
      await recovered.commit(await recovered.begin(ref),copy);
      localStorage.setItem('instar_console_logout_fence',crypto.randomUUID());
      const oldLogout=await recovered.read(ref).then(()=>false,()=>true);
      await mod.recoverHistory();
      const scrubbed=!(await inspect()).rows.length;
      const again=await openHistory();
      await again.commit(await again.begin(ref),copy);
      const originalDelete=IDBObjectStore.prototype.delete;
      let queueBound=false,blockedHistory=false;
      try{
        IDBObjectStore.prototype.delete=function(key){
          if(this.name==='epochs' && key instanceof IDBKeyRange)throw new Error('interrupted erase');
          return originalDelete.call(this,key);
        };
        await mod.retireHistory().catch(()=>{});
        queueBound=(await o.list(await o.bindSession(),actor))[0]?.text==='Unsent';
        blockedHistory=await openHistory().then(()=>false,()=>true);
      }finally{IDBObjectStore.prototype.delete=originalDelete}
      await mod.recoverHistory();
      const retry=await inspect();
      const kept=retry.global && retry.scope && !retry.rows.length;
      const beforeRemoval=await openHistory();
      await beforeRemoval.commit(await beforeRemoval.begin(ref),copy);
      await o.clearScope(actor);
      const retired=(await inspect()).rows.length===0 && await beforeRemoval.read(ref).then(()=>false,()=>true);
      const otherStore=await openHistory({...actor,deviceId:'browser-2'});
      await otherStore.commit(await otherStore.begin(ref),copy);
      await o.clearAll();
      const wiped=!(await inspect()).rows.length;
      return {roundTrip,title,isolated,empty,blocked,clean,opaque:![ref,login[0],copy.title,roundTrip].some(t=>raw.includes(t)),
        oldLogout,scrubbed,queueBound,blockedHistory,kept,retired,wiped,queue,keys:after.keys,remaining:after.rows.length};
    })()`);
    expect(result).toEqual({ roundTrip: 'Private history', title: 'Secret label', isolated: true, empty: true,
      blocked: true, clean: true, opaque: true, oldLogout: true, scrubbed: true, queueBound: true, blockedHistory: true, kept: true,
      retired: true, wiped: true, queue: 'Unsent', keys: 2, remaining: 0 });
  }, 60_000);

  it('retains encrypted text and file parts plus a nonextractable key across closing and relaunching the same profile', async () => {
    const { browser, dir } = await open();
    const before = await browser.runInPage<any>(`(async()=>{
      window.id=Date.now()+'-'+crypto.randomUUID();
      window.entry=await o.admit(session,actor,{requestId:id,ref:'telegram:42',text:'Retain my exact message',firstSentAt:Date.now()},[new File(['photo bytes survive'], 'photo.png', {type:'image/png'})],{chunkBytes:5});
      const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(mod.CHAT_OUTBOX_DB,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      const rows=await new Promise((resolve,reject)=>{const t=db.transaction(['entries','parts','keys']);const out={};for(const name of ['entries','parts','keys']){const r=t.objectStore(name).getAll();r.onsuccess=()=>out[name]=r.result}t.oncomplete=()=>resolve(out);t.onerror=()=>reject(t.error)});db.close();
      return {requestId:entry.requestId,firstSentAt:entry.firstSentAt,nonextractable:rows.keys[0].key.extractable===false,indexKeyNonextractable:rows.keys[0].indexKey.extractable===false,raw:JSON.stringify(rows.entries),partRaw:JSON.stringify(rows.parts),parts:rows.parts.length};
    })()`);
    expect(before.nonextractable).toBe(true); expect(before.indexKeyNonextractable).toBe(true);
    expect(before.raw).not.toContain('Retain my exact message'); expect(before.raw).not.toContain('telegram:42'); expect(before.raw).not.toContain('photo.png');
    expect(before.partRaw).not.toContain('photo bytes survive'); expect(before.parts).toBe(4);
    await browser.close();
    const reopened = await open(dir);
    const restored = await reopened.browser.runInPage<any>(`(async()=>{
      const entries=await o.list(session,actor);const e=entries[0];const chunks=[];for(let i=0;i<e.files[0].partCount;i++)chunks.push(new TextDecoder().decode(await o.part(session,actor,e,0,i)));
      return {length:entries.length,requestId:e.requestId,text:e.text,name:e.files[0].filename,file:chunks.join(''),firstSentAt:e.firstSentAt};
    })()`);
    expect(restored).toEqual({ length: 1, requestId: before.requestId, text: 'Retain my exact message', name: 'photo.png', file: 'photo bytes survive', firstSentAt: before.firstSentAt });
  }, 90_000);

  it('atomically fences stale progress, orders final sends, shares retry budgets and retains legacy import receipts after removal', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const id=()=>Date.now()+'-'+crypto.randomUUID();
      let first=await o.admit(session,actor,{requestId:id(),ref:'app:conversation',text:'Earlier file'});
      let later=await o.admit(session,actor,{requestId:id(),ref:'app:conversation',text:'Later correction'});
      const blocked=await o.claimAttempt(session,actor,later,'send',{final:true,now:0});
      later=await o.update(session,actor,later,{bypassPredecessorIds:[first.requestId]});
      const allowed=await o.claimAttempt(session,actor,later,'send',{final:true,now:0});
      const stale=await o.update(session,actor,later,{phase:'held'});
      let current=allowed.entry;
      for(let i=1;i<7;i++){current=await o.finishAttempt(session,actor,current,current.lastClaimToken,{nextEligibleAt:0});const c=await o.claimAttempt(session,actor,current,'send',{now:i*20000});current=c.entry}
      const exhausted=await o.claimAttempt(session,actor,current,'send',{now:200000});
      const freshStore=mod.createChatOutbox();const reloaded=await freshStore.get(session,actor,current.requestId);const stillExhausted=await freshStore.claimAttempt(session,actor,reloaded,'send',{now:300000});
      const legacyId=id();let legacy=await o.admit(session,actor,{requestId:legacyId,ref:'telegram:42',text:'Old source',phase:'held'},[],{importId:legacyId});await o.remove(session,actor,legacy);
      const importedAgain=await o.admit(session,actor,{requestId:legacyId,ref:'telegram:42',text:'Old source',phase:'held'},[],{importId:legacyId});
      const removed=await o.remove(session,actor,first,{messageId:'accepted-first',acceptedAt:first.firstSentAt+20});const resurrect=await o.update(session,actor,first,{phase:'held'});
      return {blocked:blocked.kind,allowed:allowed.kind,stale,exhausted:exhausted.kind,stillExhausted:stillExhausted.kind,importedAgain:importedAgain.alreadyImported,removed,resurrect,metrics:await o.metrics(session,actor)};
    })()`);
    expect(result).toMatchObject({ blocked: 'blocked', allowed: 'claimed', stale: null, exhausted: 'exhausted', stillExhausted: 'exhausted', importedAgain: true, removed: true, resurrect: null, metrics: { admitted: 3, accepted: 1, held: 1, acceptanceDurationMs: 20 } });
  }, 60_000);

  it('invalidates a session before failed erasure, finishes cleanup on startup and never revives a retired signing identity', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const entry=await o.admit(session,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref:'telegram:42',text:'Must be erased'});
      const original=IDBDatabase.prototype.transaction;let writes=0;
      IDBDatabase.prototype.transaction=function(names,mode,...rest){const tx=original.call(this,names,mode,...rest);if(mode==='readwrite'&&++writes===2)queueMicrotask(()=>tx.abort());return tx};
      let failure;try{await o.clearAll()}catch(e){failure={phase:e.phase,invalidated:e.invalidated}}finally{IDBDatabase.prototype.transaction=original}
      const oldLive=await o.isLive(session);const oldClaim=await o.claimAttempt(session,actor,entry,'send').catch(e=>({kind:e.code}));
      const fresh=await o.bindSession();const rows=await o.list(fresh,actor);const legacyAllowed=await o.legacyAllowed(fresh);
      await o.clearScope(actor);let retired;try{await o.admit(fresh,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref:'telegram:42',text:'No resurrection'})}catch(e){retired=e.code}
      const replacement={...actor,keyHash:'b'.repeat(64)};const newEntry=await o.admit(fresh,replacement,{requestId:Date.now()+'-'+crypto.randomUUID(),ref:'telegram:42',text:'Replacement is separate'});
      return {failure,oldLive,oldClaim:oldClaim.kind,rows:rows.length,legacyAllowed,retired,replacementText:newEntry.text};
    })()`);
    expect(result).toEqual({ failure: { phase: 'erase', invalidated: true }, oldLive: false, oldClaim: 'stale', rows: 0, legacyAllowed: false, retired: 'outbox-identity-retired', replacementText: 'Replacement is separate' });
  }, 60_000);

  it('aborts quota-style atomic admission without leaving an entry or parts and keeps an existing saved entry intact', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      await o.admit(session,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref:'telegram:42',text:'Already saved'});
      const original=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,...rest){if(this.name==='parts')throw new DOMException('Fixture disk full','QuotaExceededError');return original.call(this,value,...rest)};
      let failed;try{await o.admit(session,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref:'telegram:42',text:'Unsaved draft'},[new File(['retain these bytes'],'keep.txt')])}catch(e){failed=e.name}finally{IDBObjectStore.prototype.put=original}
      const rows=await o.list(session,actor);return {failed,texts:rows.map(e=>e.text)};
    })()`);
    expect(result).toEqual({ failed: 'QuotaExceededError', texts: ['Already saved'] });
  }, 60_000);
  it('coalesces concurrent admission, rejects changed file bytes under the same ID and never prunes beyond fifty rows', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const requestId=Date.now()+'-'+crypto.randomUUID();const input={requestId,ref:'telegram:42',text:'One immutable send',path:'/mobile/chat/42'};
      const sibling=mod.createChatOutbox();
      const pair=await Promise.all([o.admit(session,actor,input,[new File(['first'],'same.txt')]),sibling.admit(session,actor,input,[new File(['first'],'same.txt')])]);
      let changed;try{await o.admit(session,actor,input,[new File(['other'],'same.txt')])}catch(e){changed=e.code}
      for(let i=0;i<51;i++)await o.admit(session,actor,{requestId:Date.now()+'-'+crypto.randomUUID(),ref:'telegram:42',text:'Queued '+i});
      const rows=await o.list(session,actor);return {sameAdmission:pair[0].admissionId===pair[1].admissionId,changed,count:rows.length,metrics:await o.metrics(session,actor)};
    })()`);
    expect(result).toMatchObject({ sameAdmission: true, changed: 'outbox-request-id-reused', count: 52, metrics: { admitted: 52, failure: 1 } });
  }, 60_000);

  it('reads a row again when it changes during the decrypt, and answers gone only when it is removed or replaced', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const during=(change)=>{const proto=SubtleCrypto.prototype;const original=proto.decrypt;
        proto.decrypt=async function(...args){proto.decrypt=original;const value=await original.apply(this,args);await change();return value}};
      const admit=(requestId,text)=>o.admit(session,actor,{requestId,ref:'telegram:42',text});
      const id=()=>Date.now()+'-'+crypto.randomUUID();
      const sibling=mod.createChatOutbox();

      const updated=await admit(id(),'Updated meanwhile');
      during(()=>sibling.update(session,actor,updated,{phase:'ready'}));
      const reread=await o.get(session,actor,updated.requestId);

      const removed=await admit(id(),'Removed meanwhile');
      during(()=>sibling.remove(session,actor,removed));
      const gone=await o.get(session,actor,removed.requestId);

      const first=await admit(id(),'Replaced meanwhile');let replacement;
      during(async()=>{await sibling.remove(session,actor,first);replacement=await sibling.admit(session,actor,{requestId:first.requestId,ref:'telegram:42',text:'The replacement'})});
      const replaced=await o.get(session,actor,first.requestId);
      const later=await o.get(session,actor,first.requestId);

      const moved={...actor};const mine=await admit(id(),'Identity changed meanwhile');
      during(()=>{moved.keyHash='c'.repeat(64)});
      let identity;try{identity={answer:await o.get(session,moved,mine.requestId)}}catch(e){identity={code:e.code}}

      let busy=await admit(id(),'Changes on every read');let writing=false;let changes=0;
      const proto=SubtleCrypto.prototype;const original=proto.decrypt;
      proto.decrypt=async function(...args){const value=await original.apply(this,args);
        if(!writing){writing=true;busy=await sibling.update(session,actor,busy,{phase:'ready'});changes++;writing=false}return value};
      let churn;try{churn={answer:await o.get(session,actor,busy.requestId)}}catch(e){churn={code:e.code}}finally{proto.decrypt=original}
      const afterChurn=await o.get(session,actor,busy.requestId);

      const ended=await admit(id(),'Signed out meanwhile');
      during(()=>sibling.clearAll());
      let signedOut;try{signedOut={answer:await o.get(session,actor,ended.requestId)}}catch(e){signedOut={code:e.code}}
      return {reread:reread&&{same:reread.admissionId===updated.admissionId,newer:reread.revision===updated.revision+1,phase:reread.phase,text:reread.text},
        gone,replaced,newAdmission:replacement.admissionId!==first.admissionId,later:later?.text,identity,churn,changes,afterChurn:afterChurn?.text,signedOut};
    })()`);
    expect(result).toEqual({
      reread: { same: true, newer: true, phase: 'ready', text: 'Updated meanwhile' },
      gone: null, replaced: null, newAdmission: true, later: 'The replacement',
      identity: { code: 'outbox-identity-mismatch' }, churn: { code: 'outbox-entry-changed' }, changes: 20, afterChurn: 'Changes on every read',
      signedOut: { code: 'outbox-session-ended' },
    });
  }, 60_000);

  it('keeps the server cooldown across an explicit retry and admits the same original request only when it expires', async () => {
    const { browser } = await open();
    const result = await browser.runInPage<any>(`(async()=>{
      const now=Date.now();const requestId=now+'-'+crypto.randomUUID();
      let entry=await o.admit(session,actor,{requestId,ref:'telegram:42',text:'Retry this exact original'});
      const finalBody=JSON.stringify({text:entry.text,requestId});
      entry=await o.update(session,actor,entry,{finalPath:'/mobile/chat/42',finalBody});
      const claim=await o.claimAttempt(session,actor,entry,'final',{now,final:true});
      const cooldown=now+180000;
      entry=await o.finishAttempt(session,actor,claim.entry,claim.token,{nextEligibleAt:cooldown,patch:{phase:'submitted'}});
      const reset=await o.resetAttempts(session,actor,entry,{now:now+1000});
      const before=await o.claimAttempt(session,actor,reset,'final',{now:now+2000,final:true});
      const freshStore=mod.createChatOutbox();entry=await freshStore.get(session,actor,requestId);
      const at=await freshStore.claimAttempt(session,actor,entry,'final',{now:cooldown,final:true});
      return {before:before.kind,notBefore:before.nextEligibleAt,expectedCooldown:cooldown,at:at.kind,count:at.entry?.attempts.final.count,requestId:at.entry?.requestId,original:requestId,body:at.entry?.finalBody,expectedBody:finalBody};
    })()`);
    expect(result.before).toBe('wait');
    expect(result.notBefore).toBe(result.expectedCooldown);
    expect(result.at).toBe('claimed'); expect(result.count).toBe(1);
    expect(result.requestId).toBe(result.original); expect(result.body).toBe(result.expectedBody);
  }, 60_000);

});
