/** Effective-framework private-memory capabilities and their actual engine
 * implementations. Callers capture generic proof; adapters own probe, transport
 * selection, account-home policy and supported repair behavior. */
import os from 'node:os';
import path from 'node:path';
import { writeConfigAtomic } from '../../core/BootSelfKnowledge.js';
import { probeCodexMemoryRuntime } from '../../core/codexMemoryRuntime.js';
import {
  claudeMeetsFloor, findClaudeAtFloor, installBwrapProfile, installSandboxPackages, knownClaudePaths,
  memorySandboxWorks, readClaudeVersion, type MemorySandboxBlocker,
} from '../../core/memorySandboxProbe.js';
import type { RecoveryFacts } from '../../users/MemoryPrivacyRecovery.js';

export const PRIVATE_MEMORY_CLAUDE_FLOOR='2.1.316';
export interface PrivateMemoryStrategyContext {
  claudePath?: string; codexPath?: string; claudeCandidates?: readonly string[];
  probe?: () => Promise<boolean>; codexProbe?: () => Promise<boolean>;
  codexCustodyReady?: () => boolean; codexHomes?: () => readonly string[];
  platform?: NodeJS.Platform;
}
export interface PrivateMemoryRepairContext extends PrivateMemoryStrategyContext {
  projectDir: string; candidate: string | null | undefined;
  currentFramework(): string; assessedFramework(): string | null;
  selectBinary(binary: string): void;
  reassess(): Promise<void>; sandboxReady(): boolean;
}
export interface PrivateMemoryStrategy {
  readonly framework: 'claude-code' | 'codex-cli';
  readonly launchMode: 'project-settings' | 'private-rpc';
  binary(context: PrivateMemoryStrategyContext): string | undefined;
  admissionReady(context: PrivateMemoryStrategyContext): boolean;
  usesTestProbe(context: PrivateMemoryStrategyContext): boolean;
  unverifiedBlocker(context: PrivateMemoryStrategyContext): MemorySandboxBlocker;
  probe(context: PrivateMemoryStrategyContext): Promise<MemorySandboxBlocker | null>;
  repairSandbox(blocker: MemorySandboxBlocker | null, context: PrivateMemoryStrategyContext): Promise<boolean>;
  recoveryFacts(blocker: MemorySandboxBlocker, context: PrivateMemoryStrategyContext): Promise<RecoveryFacts>;
  repairCandidate(context: PrivateMemoryRepairContext): Promise<boolean>;
}

const projectSettingsMemoryStrategy:PrivateMemoryStrategy={
  framework:'claude-code',launchMode:'project-settings',
  binary:context=>context.claudePath,
  admissionReady:()=>true,
  usesTestProbe:context=>!!context.probe,
  unverifiedBlocker:()=> 'sandbox',
  probe:async(context)=>{
    if(context.probe)return await context.probe()?null:'sandbox';
    if(!(await memorySandboxWorks()))return 'sandbox';
    if(await claudeMeetsFloor(context.claudePath,PRIVATE_MEMORY_CLAUDE_FLOOR))return null;
    return await readClaudeVersion(context.claudePath)?'claude-too-old':'claude-missing';
  },
  repairSandbox:async(blocker,context)=>{
    if(blocker!=='sandbox' || (context.platform??process.platform)!=='linux' || context.probe)return false;
    await installSandboxPackages();await installBwrapProfile();return true;
  },
  recoveryFacts:async(blocker,context)=>{
    const elsewhere=(context.claudeCandidates??knownClaudePaths(os.homedir())).filter(candidate=>candidate!==context.claudePath);
    return {blocker,framework:'claude-code',platform:context.platform??process.platform,floor:PRIVATE_MEMORY_CLAUDE_FLOOR,
      haveVersion:await readClaudeVersion(context.claudePath),
      candidate:blocker==='sandbox'?null:await findClaudeAtFloor(elsewhere,PRIVATE_MEMORY_CLAUDE_FLOOR)};
  },
  repairCandidate:async(context)=>{
    const stillCurrent=()=>context.currentFramework()==='claude-code' && context.assessedFramework()==='claude-code';
    if(!stillCurrent()){await context.reassess();return false;}
    const chosen=context.candidate;
    if(!chosen || !(await claudeMeetsFloor(chosen,PRIVATE_MEMORY_CLAUDE_FLOOR))){await context.reassess();return false;}
    if(!stillCurrent()){await context.reassess();return false;}
    writeConfigAtomic(path.join(context.projectDir,'.instar','config.json'),cfg=>{
      const sessions=(cfg.sessions??={}) as {claudePath?:string;frameworkBinaryPaths?:Record<string,string>};
      sessions.claudePath=chosen;
      if(sessions.frameworkBinaryPaths?.['claude-code'])sessions.frameworkBinaryPaths['claude-code']=chosen;
      return {value:chosen};
    });
    context.selectBinary(chosen);await context.reassess();return context.sandboxReady();
  },
};
export const privateRpcMemoryStrategy:PrivateMemoryStrategy={
  framework:'codex-cli',launchMode:'private-rpc',
  binary:context=>context.codexPath,
  admissionReady:context=>context.codexCustodyReady?.()!==false,
  usesTestProbe:context=>!!context.codexProbe,
  unverifiedBlocker:context=>context.codexCustodyReady?.()===false?'codex-custody':'codex-sandbox',
  probe:async(context)=>{
    if(context.codexCustodyReady?.()===false)return 'codex-custody';
    if(!context.codexPath)return 'codex-sandbox';
    try {
      if(context.codexProbe)return await context.codexProbe()?null:'codex-sandbox';
      const homes=context.codexHomes?[...new Set(context.codexHomes())]:[undefined];
      for(const home of homes)if(await probeCodexMemoryRuntime(context.codexPath,home))return null;
      return 'codex-sandbox';
    } catch {return 'codex-sandbox';}
  },
  repairSandbox:async()=>false,
  recoveryFacts:async(blocker,context)=>({blocker,framework:'codex-cli',platform:context.platform??process.platform,floor:''}),
  repairCandidate:async(context)=>{await context.reassess();return false;},
};
const strategies:Readonly<Record<string,PrivateMemoryStrategy>>={
  'claude-code':projectSettingsMemoryStrategy,
  'codex-cli':privateRpcMemoryStrategy,
};
export function privateMemoryStrategyFor(framework: string): PrivateMemoryStrategy | null {
  return Object.hasOwn(strategies,framework)?strategies[framework]:null;
}
