/**
 * subscriptionEnums — the ONE definition of the subscription registry's closed
 * value sets (providers / frameworks / statuses / quota sources).
 *
 * Round-11 (grok-build spec, lessons finding): these lists previously existed
 * TWICE — module-local in `SubscriptionPool.ts` and hand-copied into
 * `SubscriptionAccountMetaReplicatedStore.ts` under a comment reading "KEEP IN
 * SYNC — a drift is caught by the schema-parity unit test below." The drift was
 * live (the replica set was missing `xai` and `grok-build`) and no such test
 * existed, so the receive-side validator SILENTLY dropped every record whose
 * framework the local pool would have accepted — a declared cross-machine
 * carrier that structurally could not carry the value.
 *
 * A shared constant removes the drift instead of testing for it: "KEEP IN SYNC"
 * is a wish, one import is a guarantee. This module deliberately holds VALUES
 * only (no imports of its own) so either side can consume it without a cycle.
 */

/** Provider behind a subscription (the account's billing identity). */
export const SUBSCRIPTION_PROVIDERS = [
  'anthropic',
  'openai',
  'github-copilot',
  'google',
  'xai',
] as const;

/** Framework client that drives the account. */
export const SUBSCRIPTION_FRAMEWORKS = [
  'claude-code',
  'codex-cli',
  'gemini-cli',
  'pi-cli',
  'grok-build',
  // Google's Antigravity CLI (`agy`) on a consumer Google AI plan
  // (docs/specs/antigravity-ai-pro-lane.md). A full framework at parity with
  // claude-code / codex-cli; N accounts may sit in the pool. An older release
  // that does not know this value skips (and keeps) such a row instead of
  // rejecting the pool file (SubscriptionPool.forwardCompatibleRowNote).
  'antigravity-cli',
] as const;

/** Account lifecycle status. */
export const SUBSCRIPTION_STATUSES = [
  'active',
  'warming',
  'rate-limited',
  'needs-reauth',
  'disabled',
] as const;

/** Which read path produced a quota snapshot. */
export const SUBSCRIPTION_QUOTA_SOURCES = [
  'claude-code-usage-screen',
  'oauth-usage-endpoint-fallback',
  'codex-rollout',
  // Live `codex app-server` account/rateLimits/read — the zero-spend codex
  // path (codexLiveRateLimitReader.ts). Mixed-version note: a peer still on a
  // release without this value rejects a replicated projection carrying it
  // until that peer updates (stale view, never a wrong value).
  'codex-app-server',
  // The hourly read of Antigravity's own "Models & Usage" settings page in the
  // operator's signed-in browser profile (antigravity-ai-pro-lane §6.2). Same
  // mixed-version note as codex-app-server.
  'antigravity-usage-page',
  // A reading the agent took from agy's own `/usage` panel (spec §6.4/§6.5): counts as
  // a reading exactly like the page. Same mixed-version note.
  'antigravity-cli-usage',
] as const;

export type SubscriptionProviderValue = (typeof SUBSCRIPTION_PROVIDERS)[number];
export type SubscriptionFrameworkValue = (typeof SUBSCRIPTION_FRAMEWORKS)[number];
export type SubscriptionStatusValue = (typeof SUBSCRIPTION_STATUSES)[number];
export type SubscriptionQuotaSourceValue = (typeof SUBSCRIPTION_QUOTA_SOURCES)[number];
