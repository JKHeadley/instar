// E2E-PAIRING: EXEMPT — this follow-up adds fixed diagnostics to existing refusals without changing route or authorization behavior.
/** Governed by: Know Your Principal — An Unverified Identity Is a Guess.
 * The serving writer rereads authority immediately before publishing a reply. */
import path from 'node:path';
import { audienceKey, type MemoryPrivacy, type SessionTokenRecord } from '../users/MemoryPrivacy.js';
import { placeForEntry } from '../users/TeamConfinement.js';
import type { Session } from '../core/types.js';
import { codexMemoryRuntimeReady, readCodexMemoryPrivateJson } from '../core/codexMemoryRuntime.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import type { AppConversationService } from '../core/AppConversationService.js';
import { privateMemoryStrategyFor } from '../providers/adapters/privateMemoryStrategy.js';

export type ScopedAppReplyCheck = (conversationKey: string, boundSession: string | null) => boolean;

/** Captures only authenticated server facts; every publication re-reads their authority. */
export function captureScopedAppReplyAuthority(deps: {
  privacy: MemoryPrivacy;
  session: (id: string) => Session | null | undefined;
  alive: (tmux: string) => boolean;
  eligible: (session: Session) => boolean;
  pairing: () => MobilePairingService | null;
  app: () => AppConversationService | null;
}, token: string, original: SessionTokenRecord): ScopedAppReplyCheck {
  const sessionId = original.sessionId, placeKey = original.placeKey;
  const originalAudience = audienceKey(original.audience);
  const first = deps.session(sessionId);
  const fingerprint = (s: Session): string => JSON.stringify([s.id, s.tmuxSession, s.framework,
    s.memoryRuntime, s.memorySettingsPath, s.memoryScopeDir, s.memoryAudience, s.memoryCustodyGeneration]);
  const initialFingerprint = first ? fingerprint(first) : null;
  const runtime = (s: Session): string | null => {
    const strategy = privateMemoryStrategyFor(s.framework ?? '');
    if (!strategy || !s.memoryScopeDir || !s.memorySettingsPath
      || !path.isAbsolute(s.memoryScopeDir) || !path.isAbsolute(s.memorySettingsPath)) return null;
    if (strategy.launchMode === 'project-settings') return s.memoryRuntime === undefined ? 'project-settings' : null;
    if (strategy.launchMode !== 'private-rpc' || s.memoryRuntime !== 'codex-rpc-v1'
      || deps.eligible(s) !== true) return null;
    if (!s.memorySettingsPath || !s.memoryScopeDir || path.basename(s.memorySettingsPath) !== 'config.toml') return null;
    const home = path.dirname(s.memorySettingsPath);
    if (path.dirname(home) !== path.join(path.dirname(s.memoryScopeDir), '.settings')
      || !path.basename(home).startsWith('codex-memory-')
      || !codexMemoryRuntimeReady({ homeDir: home, sessionId: s.id })) return null;
    const state = readCodexMemoryPrivateJson(path.join(home, 'runtime-state.json'), 8192) as { runtimeId?: unknown };
    return typeof state.runtimeId === 'string' ? state.runtimeId : null;
  };
  let initialRuntime: string | null = null;
  try { initialRuntime = first ? runtime(first) : null; } catch { /* @silent-fallback-ok: log and bind no reply authority. */
    console.warn('[memory-privacy] Could not read the initial scoped app reply authority');
  }
  return (key, boundSession) => {
    try {
      if (!placeKey || placeKey !== `app:${key}` || !initialFingerprint || !initialRuntime) return false;
      const current = deps.privacy.sessionForToken(token), s = deps.session(sessionId), app = deps.app();
      if (!current || current.sessionId !== sessionId || current.placeKey !== placeKey
        || audienceKey(current.audience) !== originalAudience || !s || s.status !== 'running'
        || fingerprint(s) !== initialFingerprint || s.memoryAudience !== originalAudience
        || boundSession !== s.tmuxSession || !deps.alive(s.tmuxSession)
        || runtime(s) !== initialRuntime || !app?.liveConversation(key)
        || app.sessionFor(key) !== s.tmuxSession || !app.mayReply(key)) return false;
      const pairing = deps.pairing(), log = pairing?.teamLog();
      // Read the current signed-log projection directly, including peer rows
      // already committed while their asynchronous retirement callback waits.
      if (!pairing || pairing.teamRefusal() || !log || !['ok', 'absent'].includes(log.healthState()) || log.gaps().length) return false;
      const entries = log.readConfined();
      if (!entries) return false;
      const entry = entries.find(e => e.ref === key);
      const place = entry ? placeForEntry(entry) : deps.privacy.placeFor({ memoryPlaceKey: placeKey }, null);
      if (audienceKey(deps.privacy.audienceFor(place)) !== originalAudience) return false;
      if (current.audience.kind === 'person') {
        const person = current.audience.userId;
        if (!pairing.teamStanding(person) || !pairing.teamMayDeliver(person, key)) return false;
      }
      return true;
    } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */ console.warn('[memory-privacy] Could not revalidate scoped app reply authority'); return false; }
  };
}
