/**
 * Engine census for setup (Echo round-6 D18): which engines are installed AND
 * signed in on this machine. One shared "Antigravity-only" decision
 * (antigravityOnlyFromCensus) is built from it, used by setup and by the
 * internal-provider planner alike, so a signed-out Claude or Codex left on the
 * machine never hides that Antigravity is the only engine that can run.
 *
 * Sign-in reads are presence checks only (no token is read or used here):
 *   - claude / codex: proveDoorSignedIn (the install doors' own proof);
 *   - gemini: the OAuth creds file is authed (geminiOauthCredsAuthed);
 *   - pi: `~/.pi/agent/auth.json` exists;
 *   - grok: its auth file exists;
 *   - agy: installed counts (it signs in during setup; clause 6: never read
 *     or reuse agy's token, so its home is not opened here).
 * An unreadable proof is 'unknown', which counts as signed in (never pass
 * over the person's engine on a guess).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectClaudePath, detectCodexPath, detectGeminiPath, detectPiPath, detectGrokPath, detectAgyPath } from '../../core/Config.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK, GEMINI_CLI_FRAMEWORK, PI_CLI_FRAMEWORK, GROK_BUILD_FRAMEWORK, ANTIGRAVITY_CLI_FRAMEWORK } from '../../core/frameworkFacts.js';
import type { EngineCensus, EngineState } from '../../providers/adapters/antigravity-cli/internalProviderRoutes.js';

export interface EngineCensusDeps {
  detect: {
    claude: () => string | null; codex: () => string | null; gemini: () => string | null;
    pi: () => string | null; grok: () => string | null; agy: () => string | null;
  };
  signedIn: {
    claude: () => Promise<'signed-in' | 'signed-out' | 'unknown'>;
    codex: () => Promise<'signed-in' | 'signed-out' | 'unknown'>;
    gemini: () => boolean;
    pi: () => boolean;
    grok: () => boolean;
  };
}

const verdict = (v: 'signed-in' | 'signed-out' | 'unknown'): boolean | 'unknown' =>
  v === 'signed-in' ? true : v === 'signed-out' ? false : 'unknown';
const safeBool = (f: () => boolean): boolean | 'unknown' => {
  try { return f(); } catch { return 'unknown'; } // @silent-fallback-ok — unreadable proof counts as signed in (never pass over the engine)
};

export async function defaultEngineCensusDeps(): Promise<EngineCensusDeps> {
  const { proveDoorSignedIn } = await import('../../install/doors.js');
  const { geminiOauthCredsAuthed } = await import('../../core/frameworkLoginPresence.js');
  const { grokAuthPath, resolveGrokHome } = await import('../../providers/adapters/grok-build/config.js');
  return {
    detect: { claude: detectClaudePath, codex: detectCodexPath, gemini: detectGeminiPath, pi: detectPiPath, grok: detectGrokPath, agy: detectAgyPath },
    signedIn: {
      claude: () => proveDoorSignedIn(CLAUDE_CODE_FRAMEWORK),
      codex: () => proveDoorSignedIn(CODEX_CLI_FRAMEWORK),
      gemini: () => geminiOauthCredsAuthed(),
      pi: () => fs.existsSync(path.join(os.homedir(), '.pi', 'agent', 'auth.json')),
      grok: () => fs.existsSync(grokAuthPath(resolveGrokHome())),
    },
  };
}

/** Take the census. Sign-in is checked only for installed engines. */
export async function takeEngineCensus(deps?: EngineCensusDeps): Promise<EngineCensus> {
  const d = deps ?? await defaultEngineCensusDeps();
  const installed = {
    claude: !!d.detect.claude(), codex: !!d.detect.codex(), gemini: !!d.detect.gemini(),
    pi: !!d.detect.pi(), grok: !!d.detect.grok(), agy: !!d.detect.agy(),
  };
  const asyncState = async (inst: boolean, f: () => Promise<'signed-in' | 'signed-out' | 'unknown'>): Promise<EngineState> => {
    if (!inst) return { installed: false, signedIn: false };
    try { return { installed: true, signedIn: verdict(await f()) }; } catch { return { installed: true, signedIn: 'unknown' }; } // @silent-fallback-ok — unknown counts as signed in
  };
  const syncState = (inst: boolean, f: () => boolean): EngineState => (inst ? { installed: true, signedIn: safeBool(f) } : { installed: false, signedIn: false });
  const [claude, codex] = await Promise.all([asyncState(installed.claude, d.signedIn.claude), asyncState(installed.codex, d.signedIn.codex)]);
  return {
    [CLAUDE_CODE_FRAMEWORK]: claude,
    [CODEX_CLI_FRAMEWORK]: codex,
    [GEMINI_CLI_FRAMEWORK]: syncState(installed.gemini, d.signedIn.gemini),
    [PI_CLI_FRAMEWORK]: syncState(installed.pi, d.signedIn.pi),
    [GROK_BUILD_FRAMEWORK]: syncState(installed.grok, d.signedIn.grok),
    [ANTIGRAVITY_CLI_FRAMEWORK]: { installed: installed.agy, signedIn: installed.agy ? 'unknown' : false },
  };
}
