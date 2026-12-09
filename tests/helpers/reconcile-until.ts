/** Re-run reconcilePending on every given peer until a change reads the expected state, or the deadline passes.
 * One reconcile pass between peers that talk over real loopback HTTP is not enough on a loaded machine: the
 * change can still read 'recorded-local' with sync 'unavailable' right after it. Tests that asserted
 * 'committed' after a single pass went red under load and cost whole full runs. The deadline comes from the
 * calling test's own timeout, so a real fault still fails, with the last state it saw. */
export type ReconcilablePeer={readonly runtime:{reconcilePending():Promise<unknown>}|null|undefined};

export async function reconcileUntil<T extends {state?:unknown}>({peers,read,target,deadlineMs,intervalMs=100}:{
 peers:readonly ReconcilablePeer[];
 read:()=>Promise<T>;
 target:string;
 deadlineMs:number;
 intervalMs?:number;
}):Promise<T>{
 const deadline=Date.now()+deadlineMs;
 for(let pass=0;;pass++){
  const last=await read();
  if(last.state===target)return last;
  if(Date.now()>=deadline)throw new Error(`reconcileUntil: change did not reach '${target}' within ${deadlineMs} ms after ${pass} reconcile pass(es); last state '${String(last.state)}': ${JSON.stringify(last)}`);
  if(pass>0)await new Promise(resolve=>setTimeout(resolve,intervalMs));
  for(const peer of peers)await peer.runtime?.reconcilePending();
 }
}
