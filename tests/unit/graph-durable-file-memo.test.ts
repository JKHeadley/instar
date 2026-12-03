import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterAll,describe,expect,it,vi} from 'vitest';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {durableStamp,flushDescriptorOnce,isDurablyUnchanged,rememberDurable} from '../../src/core/GraphDurableFileMemo.js';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-memo-'));
afterAll(()=>SafeFsExecutor.safeRmSync(dir,{recursive:true,force:true,operation:'tests/unit/graph-durable-file-memo'}));
describe('durable file memo',()=>{
 it('only trusts a file this process flushed',()=>{const f=path.join(dir,'a');fs.writeFileSync(f,'x');expect(isDurablyUnchanged(f)).toBe(false);rememberDurable(f,durableStamp(f));expect(isDurablyUnchanged(f)).toBe(true);});
 it('flushes again after new bytes',()=>{const f=path.join(dir,'b');fs.writeFileSync(f,'x');rememberDurable(f,durableStamp(f));fs.writeFileSync(f,'yy');expect(isDurablyUnchanged(f)).toBe(false);});
 it('flushes again when replaced by rename, even with the same bytes',()=>{const f=path.join(dir,'c'),g=path.join(dir,'c2');fs.writeFileSync(f,'x');rememberDurable(f,durableStamp(f));fs.writeFileSync(g,'x');fs.renameSync(g,f);expect(isDurablyUnchanged(f)).toBe(false);});
 it('never remembers a write that raced the flush',()=>{const f=path.join(dir,'e');fs.writeFileSync(f,'x');const stamp=durableStamp(f);fs.writeFileSync(f,'raced');rememberDurable(f,stamp);expect(isDurablyUnchanged(f)).toBe(false);});
 it('invalidates a directory memo when a new entry changes its timestamp', () => {
   const directory = path.join(dir, 'sub');
   fs.mkdirSync(directory);
   // Filesystems can coalesce consecutive writes into the same timestamp tick.
   fs.utimesSync(directory, 946684800, 946684800);
   rememberDurable(directory, durableStamp(directory));
   expect(isDurablyUnchanged(directory)).toBe(true);
   fs.writeFileSync(path.join(directory, 'n'), 'x');
   expect(isDurablyUnchanged(directory)).toBe(false);
 });
 it('does not credit a replacement made after the descriptor opened',()=>{const f=path.join(dir,'f'),g=path.join(dir,'f2');fs.writeFileSync(f,'old');const fd=fs.openSync(f,'r');fs.writeFileSync(g,'new');fs.renameSync(g,f);flushDescriptorOnce(f,fd);fs.closeSync(fd);expect(isDurablyUnchanged(f)).toBe(false);});
 it('credits the file a descriptor really flushed',()=>{const f=path.join(dir,'h');fs.writeFileSync(f,'x');const fd=fs.openSync(f,'r');flushDescriptorOnce(f,fd);fs.closeSync(fd);expect(isDurablyUnchanged(f)).toBe(true);});
 it('flushes on a publish even when the stamp looks unchanged, because two changes can share a timestamp tick',()=>{const d=path.join(dir,'tick');fs.mkdirSync(d);const fd=fs.openSync(d,'r'),flush=vi.spyOn(fs,'fsyncSync');try{flushDescriptorOnce(d,fd);expect(flush).toHaveBeenCalledTimes(1);flushDescriptorOnce(d,fd);expect(flush).toHaveBeenCalledTimes(1);flushDescriptorOnce(d,fd,true);expect(flush).toHaveBeenCalledTimes(2);}finally{flush.mockRestore();fs.closeSync(fd);}});
 it('every member-loss publish uses the forced flush, including the directory that received the new record',()=>{const source=fs.readFileSync(path.resolve('src/core/GraphNativeMemberLossStore.ts'),'utf8');for(const scratch of ['floor','progress','acquisition','receipt']){const at=source.indexOf(`native-member-loss:${scratch}-scratch`);expect(at,scratch).toBeGreaterThan(0);expect(source.slice(at,at+120),scratch).toContain('syncFile(file,true)');}expect(source).toContain('flushDescriptorOnce(directory,handle,published)');});
 it('a failed flush leaves nothing a same-tick retry could trust',()=>{const f=path.join(dir,'failed');fs.writeFileSync(f,'x');const fd=fs.openSync(f,'r');try{flushDescriptorOnce(f,fd);expect(isDurablyUnchanged(f)).toBe(true);const flush=vi.spyOn(fs,'fsyncSync').mockImplementationOnce(()=>{throw new Error('disk');});try{expect(()=>flushDescriptorOnce(f,fd,true)).toThrow('disk');}finally{flush.mockRestore();}expect(isDurablyUnchanged(f)).toBe(false);}finally{fs.closeSync(fd);}});
 it('treats a deleted file as not durable',()=>{const f=path.join(dir,'d');fs.writeFileSync(f,'x');rememberDurable(f,durableStamp(f));SafeFsExecutor.safeUnlinkSync(f,{operation:'tests/unit/graph-durable-file-memo'});expect(isDurablyUnchanged(f)).toBe(false);});
});
