/**
 * wireMemoryPrivacy — connects memory privacy to a running agent.
 * Spec: docs/specs/memory-privacy.md. Called once at boot, from startServer.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { UserProfile } from '../core/types.js';
import type { SessionManager } from '../core/SessionManager.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import type { MemorySandboxBlocker } from '../core/memorySandboxProbe.js';
import { privateMemoryStrategyFor, PRIVATE_MEMORY_CLAUDE_FLOOR, type PrivateMemoryStrategyContext } from '../providers/adapters/privateMemoryStrategy.js';
import { MemoryInboundTracker } from './MemoryInboundTracker.js';
import { memoryFixText, MemoryPrivacyRecovery, type RecoveryFacts } from './MemoryPrivacyRecovery.js';
import { MemoryPrivacy, type MemoryPrivacyConfig, type ReachableLists } from './MemoryPrivacy.js';
import { ReachablePeople, type PhoneFact } from './ReachablePeople.js';
import { TeamConfinement } from './TeamConfinement.js';

/** The oldest Claude Code these session settings were verified on. */
export const MEMORY_PRIVACY_CLAUDE_FLOOR = PRIVATE_MEMORY_CLAUDE_FLOOR;

const BASELINE_WAIT_MS = 2 * 60_000;

const REPLY_SCRIPTS = ['telegram-reply.sh', 'slack-reply.sh', 'app-reply.sh', 'whatsapp-reply.sh', 'app-media-path', 'threadline-reply.sh'];

interface MessagingEntry { type: string; config?: Record<string, unknown> }

export interface WireMemoryPrivacyInput {
  projectDir: string;
  stateDir: string;
  projectName: string;
  framework: () => string;
  memoryPrivacy: () => MemoryPrivacyConfig | undefined;
  messaging: () => MessagingEntry[];
  initialUsers?: UserProfile[];
  sessionManager: SessionManager;
  telegramOwnerId?: () => number | null;
  slackBotUserId?: () => string | null;
  slackChannelForSession?: (sessionName: string) => string | null;
  claudePath?: string;
  /** The same resolved Codex binary used by the session launcher. */
  codexPath?: string;
  /** Registered selected-account homes. An empty configured pool never falls back to a default account. */
  codexHomes?: () => readonly string[];
  /** Production admission also requires the operated canonical recovery owner. */
  codexCustodyReady?: () => boolean;
  /** Current sealed local authority, captured by the actual native launch. */
  codexCustodySnapshot?: () => { machineId: string; generation: string } | null;
  instarRoot?: string;
  /** Claude-only test seam; this never certifies another framework. */
  probe?: () => Promise<boolean>;
  /** Test seam for the real Codex confinement probe, separate from Claude's probe. */
  codexProbe?: () => Promise<boolean>;
  /** Other places to look for a Claude binary at the floor. Defaults to the usual ones. */
  claudeCandidates?: string[];
  /** The address of a path on this server, for the owner's link. */
  linkFor?: (urlPath: string) => string | null;
  /** The owner's display name, for the People read. */
  ownerName?: () => string;
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    // @silent-fallback-ok — the file not existing yet is normal; callers treat it as empty.
    return fallback;
  }
}

/** Filesystem identity of the executable that a successful native probe measured. */
function binaryIdentity(binaryPath: string | undefined): string | null {
  if (!binaryPath) return null;
  const candidates = path.isAbsolute(binaryPath) || binaryPath.includes(path.sep)
    ? [path.resolve(binaryPath)]
    : (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((dir) => path.resolve(dir, binaryPath));
  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      const real = fs.realpathSync(candidate);
      const stat = fs.statSync(real);
      if (stat.isFile()) return JSON.stringify([real, stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs]);
    } catch { /* @silent-fallback-ok — an absent/unreadable candidate cannot certify readiness. */ }
  }
  return null;
}

export function wireMemoryPrivacy(input: WireMemoryPrivacyInput): {
  privacy: MemoryPrivacy;
  tracker: MemoryInboundTracker;
  users: () => UserProfile[];
  ready: Promise<void>;
  reassess: () => Promise<void>;
  recovery: MemoryPrivacyRecovery;
  sandboxReady: (framework?: string) => boolean;
  reachablePeople: ReachablePeople;
} {
  const users = (): UserProfile[] => readJson(path.join(input.stateDir, 'users.json'), input.initialUsers ?? []);
  const entry = (type: string) => input.messaging().find((m) => m.type === type && (m as { enabled?: boolean }).enabled !== false)?.config ?? {};
  const telegramKey = (): string | null => {
    const chatId = entry('telegram').chatId;
    return chatId !== undefined && chatId !== '' ? `telegram:${String(chatId)}` : null;
  };
  const reachable = (): ReachableLists => ({
    slackAuthorizedIds: (entry('slack').authorizedUserIds as string[] | undefined) ?? [],
    slackBotUserId: input.slackBotUserId?.() ?? null,
    telegramAuthorizedIds: (entry('telegram').authorizedUserIds as (number | string)[] | undefined) ?? [],
    whatsappAuthorizedNumbers: (entry('whatsapp').authorizedNumbers as string[] | undefined) ?? [],
    imessageAuthorizedContacts: (entry('imessage').authorizedContacts as string[] | undefined) ?? [],
    mspDeviceUserIds: readJson<{ devices?: Array<{ role?: string; status?: string; userId?: string }> }>(
      path.join(input.stateDir, 'state', 'mobile-devices.json'), {},
    ).devices?.filter((d) => (d.role === 'msp' || d.role === 'team') && d.status === 'active' && d.userId).map((d) => d.userId as string) ?? [],
    telegramOwnerId: input.telegramOwnerId?.()
      ?? (entry('telegram').ownerUserId as number | undefined)
      ?? ((entry('telegram').promptGate as { ownerId?: number } | undefined)?.ownerId)
      ?? null,
  });

  const privacy = new MemoryPrivacy({
    stateDir: input.stateDir,
    instarRoot: input.instarRoot ?? path.join(os.homedir(), '.instar'),
    agentId: input.projectName,
    // Off unless asked for. An agent must never be restricted by an update, including
    // the first boot before its migration has reached this in-memory config.
    config: () => {
      const memoryConfig = input.memoryPrivacy() ?? {};
      return { ...memoryConfig, enabled: memoryConfig.enabled === true };
    },
    users,
    reachable,
    telegramGroupKey: () => telegramKey(),
  });

  // Who can reach the agent, kept whatever the privacy setting (team-roles-and-access §3.10).
  const reachablePeople = new ReachablePeople({
    stateDir: input.stateDir,
    users,
    reachable,
    sharedMemoryPeople: () => input.memoryPrivacy()?.sharedMemoryPeople ?? [],
    privacyOn: () => privacy.enabled,
    ownerUserId: () => privacy.ownerUserId(),
    ownerName: () => input.ownerName?.() ?? '',
    phones: () => (readJson<{ devices?: Array<{ role?: string; status?: string; userId?: string; deviceName?: string; label?: string; personName?: string }> }>(
      path.join(input.stateDir, 'state', 'mobile-devices.json'), {},
    ).devices ?? []).filter((d) => d.status === 'active').map((d): PhoneFact => {
      const person = d.userId ? users().find((u) => u.id === d.userId) : undefined;
      return {
        userId: d.userId ?? null, role: d.role === 'msp' || d.role === 'team' ? d.role : 'owner',
        name: person?.name ?? d.personName ?? d.userId ?? 'Unknown person',
        deviceName: d.label || d.deviceName || 'Phone',
      };
    }),
  });

  const confinement = new TeamConfinement(input.stateDir);
  privacy.confinement = confinement;

  let sandboxProof: { framework: string; binaryPath: string | undefined; binaryIdentity: string | null; testProbe: boolean } | null = null;
  let claudePath = input.claudePath;
  let blockerFacts: RecoveryFacts | null = null;
  let assessedFramework: string | null = null;
  const strategyContext=():PrivateMemoryStrategyContext=>({...input,claudePath});
  const binaryFor=(framework:string):string|undefined=>privateMemoryStrategyFor(framework)?.binary(strategyContext());
  // A successful probe is evidence for exactly the framework and binary assessed. A
  // runtime framework change or a topic override cannot borrow another engine's proof.
  const sandboxReady = (framework = input.framework()): boolean =>
    !!privateMemoryStrategyFor(framework)
    // Recovery/topology eligibility is live admission, not a cached probe.
    && !!privateMemoryStrategyFor(framework)?.admissionReady(strategyContext())
    && sandboxProof?.framework === framework
    && sandboxProof.binaryPath === binaryFor(framework)
    && (sandboxProof.testProbe || (sandboxProof.binaryIdentity !== null
      && sandboxProof.binaryIdentity === binaryIdentity(binaryFor(framework))));
  const currentFacts = (): RecoveryFacts | null => {
    const framework = input.framework();
    if (assessedFramework === null) return blockerFacts;
    if (assessedFramework === framework && (!sandboxProof || sandboxReady(framework))) return blockerFacts;
    if (sandboxReady(framework)) return null;
    return {
      framework, platform: process.platform, floor: MEMORY_PRIVACY_CLAUDE_FLOOR,
      blocker: privateMemoryStrategyFor(framework)?.unverifiedBlocker(strategyContext()) ?? 'framework-unsupported',
    };
  };
  input.sessionManager.setMemoryPrivacy({
    privacy,
    confinement,
    telegramGroupKey: () => telegramKey(),
    slackChannelForSession: input.slackChannelForSession,
    sandboxReady,
    codexCustodySnapshot: input.codexCustodySnapshot,
    blocker: () => currentFacts()?.blocker ?? null,
    fix: () => { const facts = currentFacts(); return facts ? memoryFixText(facts) : null; },
    recovery: () => recovery,
    replyScripts: () => REPLY_SCRIPTS.map((s) => path.join(input.projectDir, '.instar', 'scripts', s)),
  });

  privacy.establishBaseline();
  // Slack may never connect (bad token), and the baseline must not wait forever.
  setTimeout(() => privacy.establishBaseline({ force: true }), BASELINE_WAIT_MS).unref();

  const findBlocker=async(framework:string):Promise<MemorySandboxBlocker|null>=>{
    const strategy=privateMemoryStrategyFor(framework);
    return strategy?strategy.probe(strategyContext()):'framework-unsupported';
  };

  const assess = async (): Promise<void> => {
    sandboxProof = null;
    const framework = input.framework();
    const binaryPath = binaryFor(framework);
    const strategy=privateMemoryStrategyFor(framework);
    const testProbe=strategy?.usesTestProbe(strategyContext())??false;
    const measuredIdentity = testProbe ? null : binaryIdentity(binaryPath);
    let blocker = await findBlocker(framework);
    if(strategy && await strategy.repairSandbox(blocker,strategyContext())) blocker=await findBlocker(framework);
    assessedFramework = framework;
    // Config can change while a probe runs. Do not publish its result for a later
    // choice of framework or binary.
    if (blocker === null && input.framework() === framework && binaryFor(framework) === binaryPath
      && (testProbe || (measuredIdentity !== null && measuredIdentity === binaryIdentity(binaryPath)))) {
      sandboxProof = { framework, binaryPath, binaryIdentity: measuredIdentity, testProbe };
    }
    if (blocker === null && sandboxProof) { blockerFacts = null; return; }
    if(blocker===null)blocker=strategy?.unverifiedBlocker(strategyContext())??'framework-unsupported';
    blockerFacts=strategy?await strategy.recoveryFacts(blocker,strategyContext())
      :{blocker,framework,platform:process.platform,floor:''};
  };

  const recovery = new MemoryPrivacyRecovery({
    facts: currentFacts,
    linkFor: (urlPath) => input.linkFor?.(urlPath) ?? null,
    repair:async()=>{
      const strategy=privateMemoryStrategyFor(input.framework());
      if(!strategy){await assess();return false;}
      return strategy.repairCandidate({...strategyContext(),projectDir:input.projectDir,candidate:blockerFacts?.candidate,
        currentFramework:input.framework,assessedFramework:()=>assessedFramework,
        selectBinary:(chosen)=>{claudePath=chosen;input.sessionManager.setClaudeBinary(chosen);},
        reassess:assess,sandboxReady:()=>sandboxReady()});
    },
  });

  const tracker = new MemoryInboundTracker({
    privacy,
    retireSessions: () => input.sessionManager.retireSessionsForAudienceChange(),
    retireSessionUnlessAudience: (name, audience) => input.sessionManager.retireSessionUnlessAudience(name, audience),
    sandboxReady,
    framework: input.framework,
    recovery,
    onSender: (senderKey) => {
      try { reachablePeople.observeSender(senderKey); } catch (err) {
        // @silent-fallback-ok — the People read loses one sender; a message must never depend on it.
        console.warn(`[reachable-people] ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  });

  // With it off there is nothing to protect: no probe, no install, no report. Turning it
  // on takes a restart, which runs this.
  const ready = !privacy.enabled ? Promise.resolve() : assess().then(() => {
    if (!blockerFacts) return;
    DegradationReporter.getInstance().report({
      feature: 'MemoryPrivacy.sandbox',
      primary: 'Run sessions for people and shared places inside the OS sandbox',
      fallback: 'Those conversations get a fixed reply; nothing runs unprotected',
      reason: `Why: ${blockerFacts.blocker}`,
      // This report can leave the machine, so it carries no paths.
      impact: `Everyone but the owner in private chats gets a fixed reply instead of an answer. ${memoryFixText(blockerFacts, true)}`,
    });
  });

  return { privacy, tracker, users, ready, reassess: async () => { if (privacy.enabled) await assess(); }, recovery, reachablePeople, sandboxReady };
}
