import {describe,expect,it} from 'vitest';
import {reconcileUntil} from '../helpers/reconcile-until.js';

/** A fake peer whose change commits only after a set number of reconcile passes, as on a loaded machine. */
function peerCommittingAfter(passes:number){
 const counts={reconciles:0,reads:0};
 const peer={runtime:{reconcilePending:async()=>{counts.reconciles++;}}};
 const read=async()=>{counts.reads++;return{state:counts.reconciles>=passes?'committed':'recorded-local',sync:counts.reconciles>=passes?'ok':'unavailable'};};
 return{peer,read,counts};
}

describe('reconcileUntil',()=>{
 it('returns at once, with no reconcile, when the change is already in the target state',async()=>{
  const {peer,read,counts}=peerCommittingAfter(0);
  expect((await reconcileUntil({peers:[peer],read,target:'committed',deadlineMs:5_000})).state).toBe('committed');
  expect(counts.reconciles).toBe(0);expect(counts.reads).toBe(1);
 });

 it('keeps reconciling past a single pass and returns as soon as the target state is read',async()=>{
  const {peer,read,counts}=peerCommittingAfter(3);
  expect((await reconcileUntil({peers:[peer],read,target:'committed',deadlineMs:5_000,intervalMs:1})).state).toBe('committed');
  expect(counts.reconciles).toBe(3);expect(counts.reads).toBe(4);
 });

 it('reconciles every peer on each pass and skips a peer with no runtime',async()=>{
  const {peer,read,counts}=peerCommittingAfter(4);
  await reconcileUntil({peers:[peer,{runtime:null},peer],read,target:'committed',deadlineMs:5_000,intervalMs:1});
  expect(counts.reconciles).toBe(4);
 });

 it('fails after the deadline with a message naming the target and the last state seen',async()=>{
  const {peer,read}=peerCommittingAfter(Number.POSITIVE_INFINITY);
  await expect(reconcileUntil({peers:[peer],read,target:'committed',deadlineMs:50,intervalMs:5}))
   .rejects.toThrow(/did not reach 'committed' within 50 ms.*last state 'recorded-local'.*"sync":"unavailable"/);
 });
});
