/** TEST ONLY. A private, verified independent copy of the normal production
 * build. Worktree tsc/dashboard rewrites cannot mutate this running fixture. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function files(root,relative,rows=[],hashContent=true){const file=path.join(root,relative),stat=fs.lstatSync(file);if(stat.isSymbolicLink())throw new Error('fixture-code-symlink-refused');if(stat.isDirectory()){for(const name of fs.readdirSync(file).sort())files(root,path.join(relative,name),rows,hashContent);}else if(stat.isFile())rows.push({path:relative.split(path.sep).join('/'),bytes:stat.size,executable:!!(stat.mode&0o111),...(hashContent?{sha256:sha(fs.readFileSync(file))}:{})});else throw new Error('fixture-code-file-invalid');return rows;}
async function packageFiles(repository){
 const declared=JSON.parse(fs.readFileSync(path.join(repository,'package.json'),'utf8')).files;
 if(!Array.isArray(declared)||!declared.length)throw new Error('fixture-normal-package-list-invalid');
 const roots=[...declared,...['package.json','README.md','LICENSE','LICENSE.md'].filter(name=>fs.existsSync(path.join(repository,name)))],names=[];
 for(const name of roots){if(typeof name!=='string'||path.isAbsolute(name)||name.split('/').some(part=>part==='..'||part==='')||/[?*{}]/.test(name)||name==='.claude'||name.startsWith('.instar')||name.startsWith('node_modules'))throw new Error('fixture-package-path-refused');for(const file of files(repository,name,[],false))names.push(file.path);}
 // Unit tests create and delete temporary native helpers in dist/native (for example
 // instar-desktop-capture-test-<pid>-<n>) while other lanes run. They are not package code, and a
 // file vanishing mid-copy failed this snapshot inside Local Verify; leave them out.
 return [...new Set(names)].filter(name=>!/^dist\/native\/instar-desktop-[a-z]+-test-[^/]*$/.test(name)).sort();
}
function inventory(root,names){return names.flatMap(name=>files(root,name)).sort((a,b)=>a.path.localeCompare(b.path));}
// Change detection only: path, size, mode and modification time, no content hash. Hashing the whole
// declared package (about 10,000 files) several times made startup slow and load-sensitive.
function fileMeta(root,names){return names.map(name=>{const stat=fs.lstatSync(path.join(root,name));if(!stat.isFile()||stat.isSymbolicLink())throw new Error('fixture-code-file-invalid');return{path:name,bytes:stat.size,executable:!!(stat.mode&0o111),mtimeNs:String(fs.statSync(path.join(root,name),{bigint:true}).mtimeNs)};});}
function selected(repository,critical){return critical.map(module=>{const source=path.join(repository,'src',module+'.ts'),built=path.join(repository,'dist',module+'.js');if(fs.statSync(source).mtimeMs>fs.statSync(built).mtimeMs)throw new Error('fixture-current-normal-dist-required');return{module,sourceSha256:sha(fs.readFileSync(source)),loadedDistSha256:sha(fs.readFileSync(built))};});}
function directories(root,relative,mode,filesAlreadyReadonly=false){const file=path.join(root,relative),stat=fs.lstatSync(file);if(stat.isSymbolicLink())return;if(stat.isDirectory()){fs.chmodSync(file,mode);for(const name of fs.readdirSync(file))directories(root,path.join(relative,name),mode,filesAlreadyReadonly);}else if(stat.isFile()&&mode===0o500){if(filesAlreadyReadonly){if(stat.mode&0o222)throw new Error('fixture-code-writable-copy-refused');}else fs.chmodSync(file,(stat.mode&0o111)?0o500:0o400);}}
// Unlinking read-only files on POSIX only requires write access to their
// parent directories. Avoid a separate lstat for every file during teardown.
function makeSnapshotDirectoriesWritable(directory) {
  fs.chmodSync(directory, 0o700);
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) makeSnapshotDirectoriesWritable(path.join(directory, entry.name));
  }
}
/** The first path that differs between the two readings, for the failure message (which file another
 * lane changed is the whole diagnosis; the message alone could not say). */
export function firstChange(names,afterNames,before,after,sourceBefore,sourceAfter,copied){
 const added=afterNames.find(name=>!names.includes(name))??names.find(name=>!afterNames.includes(name));if(added)return added;
 const index=before.findIndex((row,i)=>JSON.stringify(row)!==JSON.stringify(after[i]));if(index>=0)return before[index].path;
 const module=sourceBefore.findIndex((row,i)=>JSON.stringify(row)!==JSON.stringify(sourceAfter[i]));if(module>=0){const row=sourceBefore[module];return row.sourceSha256!==sourceAfter[module]?.sourceSha256?'src/'+row.module+'.ts':'dist/'+row.module+'.js';}
 const copiedByPath=new Map(copied.map(row=>[row.path,row]));const short=before.find(row=>{const c=copiedByPath.get(row.path);return!c||c.bytes!==row.bytes||c.executable!==row.executable;});return short?short.path:'unknown';
}
/**
 * Another lane may rewrite part of the build (a test that rebuilds or touches dist) while ~10,000 files
 * are copied, which used to fail this fixture outright. The check stays exactly as strict: each attempt
 * copies afresh and must prove the source did not change while it was copied. A changed build is retried
 * a bounded number of times, with a short wait for the other lane's write to finish; every other
 * failure, and a build that keeps changing, still fails.
 */
// budgetMs bounds the whole retry, so the e2e test's 180 s startup wait still covers a last copy (about
// 6 s, up to 70 s on a very busy disk), the cleanup and the server start after it.
export async function retryChangedSnapshot(once,{attempts=4,waitMs=2000,budgetMs=60000,onPhase=()=>{},log=line=>process.stderr.write(line),now=Date.now}={}){
 const started=now();
 for(let attempt=1;;attempt++){
  try{return await once();}
  catch(error){if(error?.message!=='fixture-build-changed-during-snapshot'||attempt>=attempts||now()-started+waitMs*attempt>budgetMs)throw error;onPhase(`snapshot-retry-${attempt}`);log(JSON.stringify({fixtureSnapshotChanged:error.fixtureRelativeModule??'unknown',attempt})+'\n');await new Promise(resolve=>setTimeout(resolve,waitMs*attempt));if(now()-started>budgetMs)throw error;}
 }
}
const confirmedGone=file=>{try{return fs.lstatSync(file,{throwIfNoEntry:false})===undefined;}catch{return false;/* cannot tell: the caller keeps the original error */}};
/** A source file that disappears after it was listed is a changed build too: name it, so the retry above
 * covers it. A failed copy names its source even when the destination is what is missing, so there the
 * source must be confirmed gone. Every other error passes through unchanged. */
export function asChangedBuild(error,repository){
 if(error?.code!=='ENOENT'||typeof error.path!=='string'||!error.path.startsWith(repository+path.sep))return error;
 if(error.syscall==='copyfile'&&!confirmedGone(error.path))return error;
 const changed=new Error('fixture-build-changed-during-snapshot',{cause:error});changed.fixtureRelativeModule=path.relative(repository,error.path).split(path.sep).join('/');return changed;
}
export function freezeGraphDist(repository,critical,onPhase=()=>{},options={}){return retryChangedSnapshot(()=>freezeGraphDistOnce(repository,critical,onPhase).catch(error=>{throw asChangedBuild(error,repository);}),{...options,onPhase});}
async function freezeGraphDistOnce(repository,critical,onPhase){
 onPhase('inventory-start');const sourceBefore=selected(repository,critical),names=await packageFiles(repository),before=fileMeta(repository,names);onPhase('inventory-ready');const root=fs.mkdtempSync(path.join(os.tmpdir(),'conversation-graph-code-'));fs.chmodSync(root,0o700);let SafeFsExecutor;
 const thaw=()=>makeSnapshotDirectoriesWritable(root);
 try{
  onPhase('copy-start');const sourceModes=new Map(before.map(row=>[row.path,row.executable?0o500:0o400])),createdParents=new Set([root]);for(const name of names){const parent=path.dirname(path.join(root,name));if(!createdParents.has(parent)){fs.mkdirSync(parent,{recursive:true,mode:0o700});createdParents.add(parent);}}
  // Copy files concurrently (bounded in practice by libuv's thread pool, 4 by default): one at a time
  // took up to 70 s for ~10,000 files on a busy disk. After the first error no worker starts another
  // file, so the cleanup below never races copies still being written.
  {let next=0,failed=false;const worker=async()=>{for(;;){if(failed)return;const index=next++;if(index>=names.length)return;const name=names[index],destination=path.join(root,name);await fs.promises.copyFile(path.join(repository,name),destination,fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE);await fs.promises.chmod(destination,sourceModes.get(name)??0o400);}};const results=await Promise.allSettled(Array.from({length:64},()=>worker().catch(error=>{failed=true;throw error;})));const firstError=results.find(result=>result.status==='rejected');if(firstError)throw firstError.reason;}
  onPhase('copy-ready');
  // Existing installed dependencies only; no install/new dependency or source
  // loader. Own production dist/dashboard/package bytes are independent files.
  fs.symlinkSync(fs.realpathSync(path.join(repository,'node_modules')),path.join(root,'node_modules'),'dir');
  onPhase('guard-import-start');({SafeFsExecutor}=await import(pathToFileURL(path.join(root,'dist/core/SafeFsExecutor.js')).href));
  onPhase('guard-import-ready');const sourceAfter=selected(repository,critical),afterNames=await packageFiles(repository),after=fileMeta(repository,afterNames),copied=inventory(root,names);
  // The source did not change while it was copied (same names, sizes and times), and the copy has the
  // same names and sizes; the critical modules are also checked by content just below.
  const shape=rows=>JSON.stringify(rows.map(row=>[row.path,row.bytes,row.executable]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
  if(JSON.stringify(names)!==JSON.stringify(afterNames)||JSON.stringify(sourceBefore)!==JSON.stringify(sourceAfter)||JSON.stringify(before)!==JSON.stringify(after)||shape(before)!==shape(copied)){const error=new Error('fixture-build-changed-during-snapshot');error.fixtureRelativeModule=firstChange(names,afterNames,before,after,sourceBefore,sourceAfter,copied);throw error;}
  const modules=sourceBefore.map(value=>{const copiedFile=copied.find(file=>file.path===`dist/${value.module}.js`);if(!copiedFile||copiedFile.sha256!==value.loadedDistSha256)throw new Error('fixture-module-snapshot-mismatch');return value;});
  const manifestPath=path.join(root,'frozen-code-manifest.json'),assetManifest={format:'isolated-declared-package-v1',assetSelection:'package-json-files-exact-declared-roots',treeSha256:sha(JSON.stringify(copied)),fileCount:copied.length,files:copied,modules};const metadata=fs.openSync(manifestPath,'wx',0o400);try{fs.writeFileSync(metadata,JSON.stringify(assetManifest));fs.fsyncSync(metadata);}finally{fs.closeSync(metadata);}
  onPhase('verify-ready');directories(root,'',0o500,true);const frozenMetadata=JSON.stringify(fileMeta(root,names));onPhase('readonly-ready');
  let closed=false;return{root,modules,identity:{manifestPath,format:'isolated-declared-package-v1',treeSha256:sha(JSON.stringify(copied)),fileCount:copied.length,createdAt:new Date().toISOString(),assetSelection:'package-json-files-exact-declared-roots',dependencyMode:'existing-node_modules-symlink',dependencyLockSha256:sha(fs.readFileSync(path.join(repository,'package-lock.json')))},moduleURL:name=>pathToFileURL(path.join(root,'dist',name+'.js')).href,
   assertUnchanged(){if(JSON.stringify(fileMeta(root,names))!==frozenMetadata)throw new Error('fixture-frozen-code-changed');},
   async close(){if(closed)return;thaw();await SafeFsExecutor.safeRm(root,{recursive:true,force:true,operation:'graph-live-fixture:frozen-public-code-cleanup'});closed=true;}};
 }catch(error){
  if(!SafeFsExecutor&&fs.existsSync(path.join(root,'dist/core/SafeFsExecutor.js')))try{({SafeFsExecutor}=await import(pathToFileURL(path.join(root,'dist/core/SafeFsExecutor.js')).href));}catch{/* public-code-only incomplete copy has no service/keys/admission; startup remains refused */}
  if(SafeFsExecutor){thaw();await SafeFsExecutor.safeRm(root,{recursive:true,force:true,operation:'graph-live-fixture:failed-code-snapshot-cleanup'});}throw error;
 }
}
