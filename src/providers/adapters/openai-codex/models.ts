/**
 * Model-tier resolution for openai-codex.
 *
 * Maps the canonical ModelTier ('fast' | 'balanced' | 'capable') onto a
 * concrete OpenAI/Codex model name. Per the deep-dive (02-codex-deep-
 * dive.md), Codex uses `--model <name>` to select. ChatGPT-subscription
 * auth restricts available models; OPENAI_API_KEY mode opens the full
 * surface.
 */

import type { ModelTier } from '../../types.js';

/**
 * Default tier-to-name map. Callers can override per-call via
 * OneShotCompletionOptions.model or AgenticSessionHeadlessOptions.model
 * (which accepts either a tier name or a raw model name).
 *
 * Model availability on the ChatGPT subscription auth path differs from
 * OPENAI_API_KEY auth. Per OpenAI Community thread 1378986 (referenced
 * 2026-05-15), several `-codex` suffixed model names were retired from
 * ChatGPT accounts on 2026-04-14 and are API-only now.
 *
 * RE-PROBED 2026-05-23 against Justin's ChatGPT subscription via
 * codex-cli 0.133.0 (live, during the codex test harness):
 *
 *   ✅ working on ChatGPT account:  gpt-5.2, gpt-5.3-codex, gpt-5.4, gpt-5.4-mini, gpt-5.5
 *   ❌ rejected on ChatGPT account: gpt-5.5-codex, gpt-5.4-codex
 *                                   ("not supported when using Codex with a
 *                                   ChatGPT account"), and the older
 *                                   gpt-5, gpt-5-codex, gpt-5.2-codex, gpt-5.3.
 *   Pattern holds: plain gpt-5.x models work; `-codex` suffix is API-only
 *   EXCEPT the grandfathered gpt-5.3-codex.
 *
 * ⚠ RE-PROBED AGAIN 2026-06-03 (live, against Justin's ChatGPT subscription;
 * triggered by codey's CommitmentSentinel failing fleet-wide). OpenAI has
 * since RETIRED gpt-5.2 from the ChatGPT-account Codex surface — it now 400s:
 *   "The 'gpt-5.2' model is not supported when using Codex with a ChatGPT account."
 * This silently broke EVERY cheap (`fast`-tier) internal codex call — gates,
 * tone-gate, classification, CommitmentSentinel — on every codex agent, since
 * `fast` was hardcoded to gpt-5.2 below.
 *   ✅ still working 2026-06-03: gpt-5.4, gpt-5.4-mini   (both replied to a trivial probe)
 *   ❌ now rejected 2026-06-03:  gpt-5.2                 (the change since 2026-05-23)
 * gpt-5.2 was the ONLY non-reasoning model. With it gone there is no longer a
 * cheap non-reasoning option, so `fast` is moved to the cheapest model still
 * accepted — gpt-5.4-mini (already the `balanced` choice). Consequence: `fast`
 * now equals `balanced`, and cheap-call token burn rises (a reasoning model
 * burns ~50–70x more than the old gpt-5.2 on a trivial prompt). This is an
 * unavoidable cost regression — a working model beats a 400-ing one — but it
 * is worth surfacing for the codex rate-limit picture (cf the self-inflicted
 * cheap-call 429 volume). The structural fix now lives in
 * CodexCliIntelligenceProvider: the exact ChatGPT-account model-retirement
 * response retries once on the known-good floor declared below.
 *
 * ⚠ RE-PROBED AGAIN 2026-09-09 (live, against Justin's ChatGPT subscription; triggered
 * by EVERY internal codex call failing fleet-wide — sentinels, gates and reflectors alike
 * 400'ing instantly on all three machines). OpenAI has now retired the ENTIRE gpt-5.4/5.5
 * generation from the ChatGPT-account Codex surface, INCLUDING the model this file had
 * pinned as both the `fast`/`balanced` tier AND the retirement safety floor:
 *   ❌ rejected 400 "not supported when using Codex with a ChatGPT account":
 *        gpt-5.4-mini, gpt-5.4, gpt-5.6, gpt-6, gpt-5.6-mini, gpt-6-mini
 *   ❌ rejected 404 "does not exist or you do not have access to it": gpt-5.5
 *   ✅ still working 2026-09-09: gpt-5.6-sol, gpt-6-astra   (both replied to a trivial probe)
 *
 * RE-PROBED 2026-09-23 on codex CLI 0.156.1: gpt-6-luna, gpt-6-sol and gpt-6-astra
 * all answer on the ChatGPT account; on CLI 0.153.4 gpt-6-luna and gpt-6-sol are
 * refused ("not supported when using Codex with a ChatGPT account"). The tier map
 * moved to the GPT-6 family (fast=luna, balanced=sol, capable=astra).
 *
 * MOVED 2026-11-17 to the GPT-6.2 family on the operator's directive ("move all
 * codex usage to these models"): balanced=gpt-6.2-sol, capable=gpt-6.2-astra.
 * Both answered on every Codex account on CLI 0.169.0, and on 0.166.0/0.168.0;
 * 0.165.0 and older refuse them, so launchers on an older CLI take the
 * CODEX_OLDER_CLI_FALLBACKS model (gpt-6-sol / gpt-6-astra) from
 * src/core/codexCapabilities.ts. There is no gpt-6.2-luna, so fast stays gpt-6-luna.
 *
 * MOVED 2026-12-11 on the owner's decision: capable=gpt-6.3-astra (released that
 * day, answered on CLI 0.177.3; needs 0.177.1 or later, 0.172.0 refuses it). A CLI
 * below 0.177.1 takes gpt-6.2-astra, which is a fallback with its own 0.166.0
 * floor. fast and balanced are unchanged.
 * This was the THIRD retirement in this class (2026-04-14 `-codex` suffix, 2026-06-03
 * gpt-5.2) and the first where the SAFETY FLOOR itself was dead — so the self-heal in
 * CodexCliIntelligenceProvider retried onto another rejected model and the fleet stayed
 * dark. Two consequences are addressed together, because a live floor that the classifier
 * never reaches is not a fix:
 *   (1) the tier map + `CODEX_CHATGPT_FALLBACK_MODEL` move onto live-probed ids below;
 *   (2) `classifyCodexErrorMessage` now also recognises the 404 retirement shape, which
 *       previously fell through to 'unknown' and so never triggered the self-heal at all.
 *
 * TOKEN-BURN observation (same trivial "reply OK" prompt, 2026-05-23):
 *   gpt-5.2 = 103 tokens · gpt-5.3-codex = 5,574 · gpt-5.5 = 7,399.
 *   The reasoning models (5.3-codex, 5.5) burn ~50-70x more than gpt-5.2
 *   even on a trivial prompt (reasoning overhead). gpt-5.2 was the cheap
 *   non-reasoning workhorse for the `fast` tier — now retired (see the
 *   2026-06-03 note above), so the cost advantage is gone fleet-wide.
 *
 * Default tier choices below favor the subscription path. The light/medium/
 * heavy mapping was confirmed by Justin on 2026-05-23 after deep research into
 * how the ChatGPT subscription meters usage (token-weighted credits in a 5h +
 * weekly window — so token-burn IS the right metric, not just an API proxy):
 *   - fast:     gpt-5.4-mini (was gpt-5.2 until its 2026-06-03 retirement; now
 *                the cheapest model still accepted on the ChatGPT account. NOTE:
 *                this is a *reasoning* model — the old non-reasoning cheap path
 *                is gone, so fast == balanced until a cheaper working model
 *                appears or the drift-resilient fallback lands.)
 *   - balanced: gpt-5.4-mini (MEDIUM — the cheapest *reasoning* model; a
 *                small worker gear for real-but-light work, e.g. searching a
 *                codebase or skimming a file. Confirmed working on the
 *                ChatGPT subscription, live-tested 2026-05-23 and 2026-06-03.)
 *   - capable:  gpt-5.5 (HEAVY — newest frontier reasoning model + Codex CLI's
 *                own default; the main interactive session resolves here.
 *                Reserve for hard problems + the user's main chat.)
 *
 * Reasoning effort (model_reasoning_effort): low | medium | high | xhigh.
 * 'minimal' is GPT-5-only (errors on gpt-5.5). Empirically, on a TRIVIAL
 * prompt the effort levels barely differ (low=7.4k, medium=8.9k, high=7.4k
 * tokens) because the cost is dominated by Codex CLI's fixed per-invocation
 * overhead (see openai/codex#19996), not reasoning — the effort delta only
 * shows on complex tasks. codey's ~/.codex/config.toml sets medium (OpenAI's
 * recommended default); gpt-5.5 also uses fewer reasoning tokens than prior
 * models at the same effort.
 *
 * Callers on the API-key path can override these per-call to access the
 * full model surface (gpt-5-codex, etc.) by passing a raw model name
 * instead of a tier.
 *
 * Drift risk: model availability changes regularly (the gpt-5.2 retirement on
 * 2026-06-03 is the second such break after the 2026-04-14 `-codex` retirement).
 * This map is a Rule-3 surface and the codex event-normalizer canary catches the
 * resulting upstream errors (auth-classified error events), but the authoritative
 * fix is the bounded retirement fallback in CodexCliIntelligenceProvider. Its
 * target is validated against KNOWN_CODEX_MODEL_IDS at the retry authority.
 */
const TIER_TO_MODEL: Record<ModelTier, string> = {
  // fast — the light tier. Moved 2026-09-23 from gpt-5.6-sol to gpt-6-luna,
  // the small model of the GPT-6 family (operator directive: light background
  // work runs on luna). Live-probed on codex CLI 0.156.1; CLI 0.153.4 refuses it
  // with the ChatGPT-account "not supported" 400, which the retirement self-heal
  // in CodexCliIntelligenceProvider catches and retries on the floor below — so
  // an agent on an older CLI keeps working at the previous model instead of failing.
  fast: 'gpt-6-luna',
  // medium — everyday light work / worker subagents. gpt-6-sol since 2026-09-23
  // (same live probe, same old-CLI self-heal as `fast`).
  // 2026-11-17: gpt-6.2-sol (older CLIs fall back to gpt-6-sol).
  balanced: 'gpt-6.2-sol',
  // heavy — frontier reasoning model; hard problems + the user's main chat.
  // gpt-5.5 was retired 2026-09-09 (404s); gpt-6-astra is the live frontier id.
  // 2026-11-17: gpt-6.2-astra (older CLIs fall back to gpt-6-astra).
  // 2026-12-11: gpt-6.3-astra on the owner's decision. Released that day; it
  // answered on codex CLI 0.177.3 with a ChatGPT sign-in and needs 0.177.1 or
  // later (0.172.0 refuses it). A CLI below 0.177.1 launches gpt-6.2-astra
  // instead, and below 0.166.0 gpt-6-astra (CODEX_OLDER_CLI_FALLBACKS and
  // CODEX_MODEL_MIN_CLI in src/core/codexCapabilities.ts).
  capable: 'gpt-6.3-astra',
};

/**
 * Live-verified ChatGPT-subscription floor used only when Codex reports that
 * the requested model has been retired from that surface. Keep this explicit:
 * changing normal tier defaults and changing the retirement safety floor are
 * separate operational decisions.
 */
// Live-probed 2026-09-09. The previous floor (gpt-5.4-mini) was retired in the
// same sweep that killed the tier map, which is exactly how the self-heal came
// to retry one dead model with another. A floor is only a floor while it answers.
// Deliberately NOT moved to the GPT-6 family on 2026-09-23: this floor exists for
// agents whose Codex CLI is too old for the GPT-6 tier ids (0.153.4 refuses
// gpt-6-luna and gpt-6-sol), so it must stay a model those CLIs accept.
export const CODEX_CHATGPT_FALLBACK_MODEL = 'gpt-5.6-sol';

/**
 * Resolve a tier or raw model string to a concrete model name to pass to
 * the codex CLI. If `tierOrModel` doesn't match a known tier, it's
 * returned verbatim (treated as a raw model name).
 */
export function resolveCliModelFlag(tierOrModel: string | ModelTier | undefined): string {
  if (!tierOrModel) return TIER_TO_MODEL.balanced;
  if (tierOrModel in TIER_TO_MODEL) {
    return TIER_TO_MODEL[tierOrModel as ModelTier];
  }
  return tierOrModel;
}
