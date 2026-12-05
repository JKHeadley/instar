/**
 * One identity oracle that can speak for BOTH kinds of credential slot.
 *
 * `IdentityOracle.resolveSlotTenant(slot)` is handed a directory path and nothing
 * else — no framework, no provider. The production implementation answers by
 * calling Anthropic's OAuth profile endpoint, so it can only ever speak for a
 * claude-code slot. Handed a Codex home it returns `unavailable`, and because the
 * subscription pool refuses to enrol an account whose slot identity cannot be
 * verified, Codex accounts could not be enrolled at all — the pool held six
 * Anthropic accounts and zero Codex ones while both Codex logins sat
 * authenticated on disk.
 *
 * Since the contract carries no framework, the slot has to identify ITSELF. It
 * can: a Codex home holds `auth.json` with an OIDC `id_token`; a Claude home does
 * not. That is a content discriminator, not a guess from the path name — a slot
 * renamed or symlinked anywhere still answers correctly.
 *
 * ## Order, and why Codex is tried first
 *
 * The Codex probe is a local file read that returns immediately when the file is
 * absent, so trying it first costs a `stat` on a Claude slot. The reverse order
 * would send every Codex enrolment through a doomed network round-trip to
 * Anthropic before failing. Cheap-and-local first, network second.
 *
 * A directory holding BOTH credential kinds resolves as Codex. That is
 * deterministic rather than correct-by-nature; it is not a shape instar creates,
 * and the alternative (refusing to answer) would be worse — it would block
 * enrolment on an ambiguity nobody has.
 *
 * ## What this does NOT change
 *
 * The Anthropic path is untouched: same oracle, same call, same result, same
 * quarantine-never-repair semantics for an unverifiable slot. This composes; it
 * does not reimplement. And identity remains a LABEL — it names and de-duplicates
 * a pool row and grants nothing.
 */

import fs from 'node:fs';
import type { IdentityOracle, IdentityOracleResult } from './CredentialLocationLedger.js';
import { AGY_FRAMEWORK, agyTokenPath, resolveAgyBinaryPath } from '../providers/adapters/antigravity-cli/config.js';
import { probeAgyIdentity, type AgyIdentity } from '../providers/adapters/antigravity-cli/policy.js';
import {
  readCodexSlotIdentity,
  type CodexSlotIdentity,
} from '../providers/adapters/openai-codex/codexSlotIdentity.js';

export interface CompositeCredentialIdentityOracleDeps {
  /** The existing (Anthropic OAuth) oracle. Used verbatim for non-Codex slots. */
  anthropic: IdentityOracle;
  /** Injected for tests; production reads the real credential file. */
  readCodex?: (codexHome: string) => CodexSlotIdentity;
  /**
   * Antigravity (`agy`) slot discriminator: true when the slot holds agy's login file.
   * EXISTENCE ONLY — the token is never read (Google terms clause 6). Injected for tests.
   */
  isAgySlot?: (home: string) => boolean;
  /** Antigravity identity: agy's own run log names the signed-in account. Injected for tests. */
  probeAgy?: (home: string) => Promise<AgyIdentity>;
}

function defaultIsAgySlot(home: string): boolean {
  try { return fs.existsSync(agyTokenPath(home)); }
  catch { return false; } // @silent-fallback-ok: an unreadable path is "not an agy slot"; the other oracles answer
}

/** Seams for {@link defaultProbeAgy} (tests); production uses the real resolver, D24 check and probe. */
export interface DefaultAgyProbeDeps {
  resolveBin?: () => string | null;
  /** D24: the binary's code signature matches this machine's accepted record. */
  binaryVerified?: (bin: string) => boolean | Promise<boolean>;
  probe?: (bin: string, home: string) => Promise<AgyIdentity>;
}

/**
 * Antigravity identity for a signed-in slot. The probe runs agy with HOME set to the
 * slot, so the login file is reachable: a binary that fails the D24 signature check
 * (for example a PATH-planted `agy`) is never run — the answer is "unavailable".
 */
export async function defaultProbeAgy(home: string, deps: DefaultAgyProbeDeps = {}): Promise<AgyIdentity> {
  const bin = (deps.resolveBin ?? (() => resolveAgyBinaryPath()))();
  if (!bin) return { email: null, authMethod: null };
  const verified = deps.binaryVerified
    ?? (async (b: string) => (await import('../providers/adapters/antigravity-cli/admission.js')).agyBinaryVerifiedForAccountUse(b));
  let ok = false;
  try { ok = await verified(bin); }
  catch { ok = false; } // @silent-fallback-ok: an unverifiable binary is never run against a signed-in home
  if (!ok) return { email: null, authMethod: null };
  return (deps.probe ?? probeAgyIdentity)(bin, home);
}

export class CompositeCredentialIdentityOracle implements IdentityOracle {
  private readonly anthropic: IdentityOracle;
  private readonly readCodex: (codexHome: string) => CodexSlotIdentity;
  private readonly isAgySlot: (home: string) => boolean;
  private readonly probeAgy: (home: string) => Promise<AgyIdentity>;

  constructor(deps: CompositeCredentialIdentityOracleDeps) {
    this.anthropic = deps.anthropic;
    this.readCodex = deps.readCodex ?? readCodexSlotIdentity;
    this.isAgySlot = deps.isAgySlot ?? defaultIsAgySlot;
    this.probeAgy = deps.probeAgy ?? ((home: string) => defaultProbeAgy(home));
  }

  async resolveSlotTenant(slot: string): Promise<IdentityOracleResult> {
    // An Antigravity home identifies itself by its login FILE's existence (never its
    // content). Its identity comes from agy's own run log, so no token leaves agy.
    let agy = false;
    try { agy = this.isAgySlot(slot); } catch { agy = false; } // @silent-fallback-ok: the other oracles answer
    if (agy) {
      let identity: AgyIdentity;
      try { identity = await this.probeAgy(slot); }
      catch { return { unavailable: true, reason: 'antigravity-identity-probe-failed' }; }
      return identity.email ? { email: identity.email } : { unavailable: true, reason: 'antigravity-not-signed-in' };
    }
    let codex: CodexSlotIdentity;
    try {
      codex = this.readCodex(slot);
    } catch {
      /* @silent-fallback-ok: the Codex probe is a best-effort discriminator. If it
         throws (it is written not to), the slot is simply treated as non-Codex and
         the Anthropic path answers — the pre-existing behaviour. Failing the whole
         resolution here would REMOVE the ability to enrol claude-code accounts,
         which is a strictly worse outcome than an unanswered Codex probe. */
      return this.anthropic.resolveSlotTenant(slot);
    }

    if (!codex.unavailable && codex.email) {
      return { email: codex.email };
    }

    // `auth-file-missing` is the ordinary "this is not a Codex slot" answer, so it
    // falls through silently. Any OTHER Codex reason means the slot IS a Codex
    // home that could not identify itself — Anthropic cannot speak for it either,
    // so report it honestly instead of masking it as an Anthropic failure.
    if (codex.reason && codex.reason !== 'auth-file-missing') {
      return { unavailable: true, reason: `codex-slot-${codex.reason}` };
    }

    return this.anthropic.resolveSlotTenant(slot);
  }
}

/**
 * The (provider, framework) pairs whose credential slot identity can actually be
 * VERIFIED — i.e. the pairs some oracle above can answer for.
 *
 * This exists because the enrolment route used to carry the answer inline as
 * `provider !== 'anthropic' || framework !== 'claude-code'`. That was correct while
 * Anthropic was the only oracle, and it went stale the moment a Codex oracle was
 * added: the route refused Codex BEFORE the oracle was ever asked, so a Codex account
 * still could not be enrolled even though the identity layer could now identify it.
 *
 * Hardcoding a second pair at the callsite would repeat exactly that bug on the third
 * oracle. Keeping the list HERE, beside the oracle that implements it, means adding an
 * oracle and declaring what it covers are the same edit.
 *
 * Note what this list is NOT: it is not a claim that a given slot WILL verify, only
 * that something can be asked. The oracle still decides, and an unidentifiable slot is
 * still refused — this gate only stops us refusing without asking.
 */
export const IDENTITY_VERIFIABLE_SLOTS: ReadonlyArray<{
  readonly provider: string;
  readonly framework: string;
}> = [
  { provider: 'anthropic', framework: 'claude-code' },
  { provider: 'openai', framework: 'codex-cli' },
  { provider: 'google', framework: AGY_FRAMEWORK },
];

/** True when some identity oracle can be asked about this provider/framework pair. */
export function isIdentityVerifiableSlot(provider: unknown, framework: unknown): boolean {
  return IDENTITY_VERIFIABLE_SLOTS.some(
    (s) => s.provider === provider && s.framework === framework,
  );
}
