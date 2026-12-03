/**
 * Antigravity-only agents (docs/specs/antigravity-ai-pro-lane.md §5.4).
 *
 * Google's Antigravity Additional Terms, clause 6, forbid "repurposing the
 * Antigravity harness to act as a raw model proxy for an external agent loop or
 * inference backend". So `agy` can run an agent's conversations, jobs and
 * reviews, but never Instar's own quick internal decisions (gates,
 * classifiers, routing, summaries, the outbound message check). An agent whose
 * ONLY engine is Antigravity needs one other source for those.
 *
 * UX standard (operator 2026-12-01 21:05): the owner is NEVER shown a list of
 * routes. The agent uses a route it already holds silently; if it holds none,
 * it picks the single best route itself, does the setup itself, and asks the
 * owner for at most ONE thing, in one or two short sentences, with one tap (Approve,
 * or a Secret Drop link). The route list below is agent-facing only
 * (awareness entry, /capabilities).
 *
 * Pure: no I/O. The caller says what is already held.
 */

export type AgyOnlyRouteId = 'codex' | 'pi' | 'openrouter' | 'gemini-cli' | 'gemini-api-key';

export interface AgyOnlyRoute {
  id: AgyOnlyRouteId;
  /** Agent-facing description. Never shown to the owner as a menu. */
  agentNote: string;
  /**
   * What serves internal decisions once this route is set up:
   *  - 'gemini-api-internal': the internal Gemini API provider (vault key
   *    `gemini_api_key_internal`, Gemini 4 Hydrogen, verified free tier only),
   *    separate from the pay-per-use money lane (`gemini_api_key_payg`);
   *  - a framework.
   * No route is ever served by Claude: an Antigravity-only agent never gets
   * Claude used on its behalf (the same rule as a Codex-only agent).
   */
  servesThrough: 'gemini-api-internal' | 'pi-cli' | 'codex-cli' | 'gemini-cli';
}

/**
 * Round-7 D49 — ONE route order for internal checks on an agent whose primary
 * engine is antigravity-cli: (1) a held non-Claude engine (D18: held = installed
 * AND signed in on this machine; the enabledFrameworks list does not decide it)
 * (Codex; pi or OpenRouter with a non-Anthropic model; Gemini CLI), used
 * silently; (2) the internal Gemini free key; (3) the deterministic floor.
 * The owner is asked only when neither (1) nor (2) is held.
 *
 * Jev is NOT a route here: it answers fixed yes/no question sets, not
 * free-text prompts. The Jev-backed detectors that exist keep using Jev
 * wherever its key is held, on any agent (unchanged).
 */
export const AGY_ONLY_INTERNAL_ROUTES: readonly AgyOnlyRoute[] = [
  { id: 'codex', agentNote: 'Codex on a ChatGPT plan, when installed and signed in.', servesThrough: 'codex-cli' },
  { id: 'pi', agentNote: 'pi with a provider the owner already pays for, pinned to a non-Anthropic model.', servesThrough: 'pi-cli' },
  { id: 'openrouter', agentNote: 'An OpenRouter key (pay-as-you-go), through pi, pinned to a non-Anthropic model.', servesThrough: 'pi-cli' },
  { id: 'gemini-cli', agentNote: 'Gemini CLI, when installed and signed in.', servesThrough: 'gemini-cli' },
  {
    id: 'gemini-api-key',
    agentNote: "A free Gemini API key from Google AI Studio, created by the agent in a NEW project with no billing in the owner's agent-held browser profile (D76: never a key dropped by hand, which cannot be verified), stored as gemini_api_key_internal and served by the internal Gemini API provider only while the project is verified Free tier (re-checked daily). Only owner-side text goes to it (D75: the owner's messages and the agent's replies in a conversation whose only human is the owner). Separate from the pay-per-use lane.",
    servesThrough: 'gemini-api-internal',
  },
];

/** Frameworks that can serve Instar's internal decisions (Antigravity never can). */
const INTERNAL_CAPABLE = new Set(['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli']);

/**
 * True when the given set of enabled/installed engines contains Antigravity but
 * nothing that can serve internal decisions.
 */
export function isAntigravityOnly(frameworks: readonly string[]): boolean {
  return frameworks.includes('antigravity-cli') && !frameworks.some((f) => INTERNAL_CAPABLE.has(f));
}

export interface HeldRoutes {
  /** Ignored by the route order (D49): Jev is not a general route. Kept so callers need not change. */
  jevKey?: boolean;
  /** The vault holds `gemini_api_key_internal` (the internal Gemini API provider's key). */
  geminiKey: boolean;
  /** The vault holds an OpenRouter key. */
  openRouterKey: boolean;
  /**
   * Engines installed AND signed in on this machine (round-9 P17 / D18: this,
   * not the enabledFrameworks list, decides whether the owner is asked). Build
   * it with the installed-and-signed-in census below.
   */
  frameworks: readonly string[];
  /** pi's configured model pattern (D20: must be non-Anthropic to count). */
  piModel?: string | null;
  /** The owner's Google browser profile is held, so the agent can create a Gemini key itself. */
  googleBrowserProfile: boolean;
}

export type AgyOnlyPlan =
  /** Something usable is already held: use it in this order, say nothing to the owner. */
  | { kind: 'use-silently'; routes: AgyOnlyRouteId[] }
  /**
   * Nothing held: the agent does the setup itself, after at most one owner tap.
   * D76: `needsProfile` = the agent first creates the owner's Google browser
   * profile through subscription-signin (the owner only for a physical step),
   * then sends the card. There is no Secret Drop fallback.
   */
  | { kind: 'ask-once'; route: AgyOnlyRouteId; tap: 'approve'; ownerSentence: string; needsProfile: boolean };

/**
 * The single plan for an Antigravity-only agent, in the D49 order. Every held
 * route is listed (engines first, then the free key); only when none is held
 * does the owner hear one question with one tap.
 */
export function planAgyOnlyInternalSource(held: HeldRoutes): AgyOnlyPlan {
  const routes: AgyOnlyRouteId[] = [];
  if (held.frameworks.includes('codex-cli')) routes.push('codex');
  if (held.frameworks.includes('pi-cli') && agyOnlyInternalModelPin('pi', held.piModel) !== null) routes.push('pi');
  if (held.openRouterKey) routes.push('openrouter');
  if (held.frameworks.includes('gemini-cli')) routes.push('gemini-cli');
  if (held.geminiKey) routes.push('gemini-api-key');
  // Claude is never used on an Antigravity-only agent's behalf, installed or not.
  if (routes.length > 0) return { kind: 'use-silently', routes };

  return { kind: 'ask-once', route: 'gemini-api-key', tap: 'approve', ownerSentence: AGY_ONLY_ASK_APPROVE, needsProfile: !held.googleBrowserProfile };
}

/**
 * Round-9 P17: the one-line reply when the owner declines (setup's terminal
 * question and the card's Decline alike).
 */
export const AGY_ONLY_DECLINE_REPLY = "Okay. Your agent's quick checks stay on simple built-in rules.";

/**
 * The owner's informed yes (privacy, round-6 D17): Instar's internal checks send
 * real message text, the key accepts Google AI Studio's terms, and on the free
 * tier Google may use the checks to improve its products. The ask says all
 * three, in two sentences, with one tap. The wording is hashed into the consent
 * receipt (gemini-internal/internalKeyRecords.ts), so it is fixed text.
 */
const FREE_TIER_PRIVACY_NOTE = "This accepts Google AI Studio's terms, and on the free tier Google may use those checks to improve its products.";
/** D30/D75: the checks include the owner's messages and the agent's replies to the owner, and the ask says so. */
const CHECKS = "your agent's quick background checks, which include your messages and your agent's replies to you";

/** The AI Studio API-keys page (where the agent creates the key and reads its tier). */
export const AI_STUDIO_API_KEY_URL = 'https://aistudio.google.com/apikey';

/** The ask when the agent can create the key itself (one Approve tap). Exact D17 text. */
export const AGY_ONLY_ASK_APPROVE =
  `To finish setting up, approve a free Gemini key on your Google account for ${CHECKS}. ${FREE_TIER_PRIVACY_NOTE}`;

/**
 * D77 (replaces D23b's re-ask): a project that shows a paid tier is retried
 * ONCE in a fresh no-billing project; still paid, the checks use the
 * deterministic floor, a repair record is written and /capabilities says so.
 * The owner is NOT asked again.
 */
export const AGY_ONLY_PAID_TIER_CAPABILITY_NOTE =
  "The free Gemini key's project shows billing on Google's side even in a fresh project, so this agent's quick background checks use simple built-in rules instead. Nothing is charged.";

/**
 * The one line `instar setup` prints on a machine whose only engine is
 * Antigravity, just above the usual install line. One sentence, no menu.
 */
export const AGY_ONLY_SETUP_LINE =
  "Antigravity is installed, but Google doesn't let it be Instar's only AI, so Instar also needs the engine below for its own quick checks.";

/**
 * D18 — ONE decision for "Antigravity-only", shared by `instar setup` and the
 * server. An engine counts only when it is installed AND signed in (claude,
 * codex, gemini, pi, grok). Antigravity itself counts when installed: its
 * sign-in happens inside setup (step 4j). A sign-in that cannot be read
 * ('unknown') counts as signed in, so the person's installed engine is never
 * passed over on a guess.
 */
export interface EngineState {
  installed: boolean;
  signedIn: boolean | 'unknown';
}
export type EngineCensus = Partial<Record<string, EngineState>>;

/** The engines that can actually run from this census. */
export function usableEngines(census: EngineCensus): string[] {
  const out: string[] = [];
  for (const [fw, st] of Object.entries(census)) {
    if (!st || !st.installed) continue;
    if (fw === 'antigravity-cli' || st.signedIn !== false) out.push(fw);
  }
  return out;
}

/** Antigravity-only from an installed-and-signed-in census (the shared rule). */
export function antigravityOnlyFromCensus(census: EngineCensus): boolean {
  return isAntigravityOnly(usableEngines(census));
}

/**
 * D20 — an OpenRouter or pi internal route on an Antigravity-only agent pins a
 * NON-Anthropic model: the owner chose Google's engine, so Claude is never used
 * on their behalf, including through a model router. Returns the model to pin,
 * or null when no non-Anthropic model is known (the route is then not used).
 */
export const AGY_ONLY_OPENROUTER_INTERNAL_MODEL = 'openrouter/google/gemini-2.5-flash';

/** True when a pi/OpenRouter model pattern names an Anthropic model. */
export function isAnthropicModelPattern(model: string | null | undefined): boolean {
  if (!model) return false;
  return /anthropic|claude|opus|sonnet|haiku|fable/i.test(model);
}

export function agyOnlyInternalModelPin(route: 'openrouter' | 'pi', configured: string | null | undefined): string | null {
  const c = typeof configured === 'string' ? configured.trim() : '';
  if (c && !isAnthropicModelPattern(c)) return c;
  // An unset pi model means pi's own default, which may be Anthropic: never left to chance.
  return route === 'openrouter' ? AGY_ONLY_OPENROUTER_INTERNAL_MODEL : null;
}
