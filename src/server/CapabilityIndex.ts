/**
 * CapabilityIndex — single source of truth for the /capabilities self-discovery
 * surface AND the discoverability lint that PR #290 introduced.
 *
 * Before this module: /capabilities was a hand-curated 440-line object literal
 * in routes.ts, and the lint test in tests/unit/capabilities-discoverability.test.ts
 * kept a parallel hand-written INTERNAL_ALLOWLIST. Two manual surfaces had to
 * stay in sync for the discoverability promise to hold; nothing structurally
 * enforced that sync. Echo's case study (topic 11141, 2026-05-21) called out
 * the third manual edit point as the next obvious risk.
 *
 * After this module: /capabilities iterates CAPABILITY_INDEX and the lint
 * reads the same array. Adding a new top-level route prefix to routes.ts
 * fails CI until the author either adds an entry to CAPABILITY_INDEX (the
 * "this is agent-facing, surface it" choice) or adds the prefix to
 * INTERNAL_PREFIXES (the "this is operator-only, skip discovery" choice).
 * The lint test no longer carries policy in test code — it just enforces the
 * invariant that every prefix has been classified.
 *
 * Each entry has a `build(input)` function that produces the block to merge
 * into the /capabilities response. Builders are pure (no I/O beyond what
 * ctx already exposes) so /capabilities stays cheap to call on every probe.
 *
 * Spec: docs/specs/capabilities-introspection.md (PR #N — follow-up #2 of two).
 */

import { getIntentAlignmentRuntime } from '../intentAlignment/runtime.js';
import { configuredVoiceProvider, describeVoiceTranscription } from '../core/VoiceTranscription.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { resolveDevAgentGate } from '../core/devAgentGate.js';
import { getInternalIntelligenceState } from '../core/internalProviderGap.js';
import { browserCapability } from '../core/linuxBrowserProvision.js';
import { activeAutonomousJobs, DEFAULT_MAX_CONCURRENT_AUTONOMOUS } from '../core/AutonomousSessions.js';
import type { SecretDrop } from './SecretDrop.js';
import type { RouteContext } from './routes.js';

/** Inputs every capability builder receives. Pure data — no closures. */
export interface CapabilityBuildInput {
  ctx: RouteContext;
  /** Names of files under .claude/scripts/ — already enumerated by the handler. */
  scripts: string[];
  /** The SecretDrop instance — required for the `secrets` block's pending count. */
  secretDrop: SecretDrop;
}

/** A single capability surfaced in the /capabilities response. */
export interface CapabilityEntry {
  /** JSON key under which this capability appears in the response body. */
  readonly key: string;
  /** Top-level route prefixes this capability owns. Drives the lint. */
  readonly prefixes: readonly string[];
  /** Human-friendly one-line description (for docs + telemetry). */
  readonly description: string;
  /** Produce the block to merge into the response. */
  readonly build: (input: CapabilityBuildInput) => unknown;
}

// ── Top-level capability entries ─────────────────────────────────────────

export const CAPABILITY_INDEX: readonly CapabilityEntry[] = [
  {
    key: 'designReview',
    prefixes: ['/design'],
    description: 'Record the models that reviewed a design and what they concluded.',
    build: () => ({ configured: true, endpoints: ['POST /design/review/runs'] }),
  },
  {
    key: 'channelRegistry',
    prefixes: ['/channels'],
    description: 'Which peer-to-peer channels exist and which are usable right now, with the evidence for each verdict.',
    build: () => ({ configured: true, endpoints: ['GET /channels'] }),
  },
  {
    key: 'internalIntelligence',
    prefixes: [],
    description: 'What powers the agent\'s own quick background checks (tone gate, sentinels, classifiers, summaries), separate from the engine that runs conversations. `available: false` means those checks run on simple rules. An Antigravity-only agent can never use Antigravity here (Google terms), so `nextStep` is the ONE plan: `use-silently` means use the held routes and say nothing; `ask-once` names one route to set up yourself (check /playwright-profiles first: with the owner\'s Google profile the ask is the one-tap Approve sentence), and only a step that truly needs the owner gets `nextStep.ownerSentence` with its one `tap`. Use Jev (typesafe_api_key) whenever held. `gap.routes` is the full list, for you only, never for the owner.',
    build: () => getInternalIntelligenceState() ?? { available: null, source: 'not resolved yet' },
  },
  {
    key: 'memoryPrivacy',
    prefixes: ['/memory-privacy'],
    description: 'Whether memory is kept per person and per place on this agent, who the owner is, and whether the sandbox runs here.',
    build: () => ({ configured: true, endpoints: ['GET /memory-privacy', 'GET /memory-privacy/fix/:token', 'POST /memory-privacy/fix/:token'] }),
  },
  {
    key: 'teamPeople',
    prefixes: ['/team'],
    description: 'Who can reach this agent, how, and what each person can see. The owner\'s phone gives access; the agent can only take it away.',
    build: () => ({ configured: true, endpoints: ['GET /team/people', 'GET /team/people?scope=pool', 'POST /team/people/:personKey/lower', 'GET /team/computers', 'POST /team/computer-limits', 'POST /team/people/:personKey/computers/:deviceId/forget', 'POST /team/proposals', 'GET /mobile/team/requests', 'GET /mobile/team/people', 'GET /mobile/team/context', 'GET /mobile/team/activity', 'POST /mobile/team/invites', 'POST /mobile/team/grants', 'POST /mobile/team/off', 'POST /mobile/team/restore', 'POST /mobile/team/memory-privacy', 'POST /mobile/team/switches/turn-on'] }),
  },
  {
    key: 'chiefOfStaff',
    prefixes: ['/chief-of-staff'],
    description: 'The Chief of Staff (docs/specs/chief-of-staff-topic.md): which projects it watches, each one\'s last verdict (moving, stalled, waiting on you, claims done, unknown), restarts, parks, and whether the owner\'s check-in lease is live. Check this for "is anything stalled" before reading topics one by one.',
    build: ({ ctx }) => {
      const loop = (ctx as { chiefOfStaffLoop?: { status?: () => { lease?: { live?: boolean } } } | null }).chiefOfStaffLoop;
      if (!loop?.status) return { enabled: false };
      return { enabled: true, leaseLive: loop.status().lease?.live === true, endpoints: ['GET /chief-of-staff', 'GET /chief-of-staff/projects/:key', 'GET /chief-of-staff/placements', 'POST /chief-of-staff/placements', 'POST /chief-of-staff/placements/undo', 'GET /chief-of-staff/groups', 'POST /chief-of-staff/groups'] };
    },
  },
  {
    key: 'workBoard',
    prefixes: ['/work-board'],
    description: 'The Work Board (docs/specs/work-board-asks.md): a card for each decision, answer or sign-off the agent needs from a person on a piece of work. Each card says what is needed, what done means, who carries it and who acts next, and its chat is a real app conversation. Read it before answering "what is waiting on my person?" or "what cards are open?". The agent proposes cards, asks questions, adds evidence and claims done; only a person approves, answers, confirms done, holds, reopens or archives (a tap needs the dashboard PIN or the owner phone\'s Face ID). Text in a card\'s chat is never an approval. Each board read also carries `myBoard.sections` (docs/specs/work-board-my-board.md): the cards that need the reader, each once under its most pressing reason (Waiting for your approval, Waiting for your reply, Your cards, Cards you were added to, Held for later), untouched first; answer "what needs me?" from it.',
    build: ({ ctx }) => {
      const rt = (ctx as { workBoard?: (() => { svc: { cardIds: () => string[]; policy: () => string; waitingOnOwnerCount: () => number }; controller: { status: () => unknown } } | null) | null }).workBoard?.() ?? null;
      if (!rt) return { enabled: false };
      return {
        enabled: true, cards: rt.svc.cardIds().length, waitingOnOwner: rt.svc.waitingOnOwnerCount(), policy: rt.svc.policy(), pickups: rt.controller.status(),
        endpoints: ['GET /work-board', 'GET /work-board/cards/:id', 'POST /work-board/cards', 'POST /work-board/cards/:id/records', 'POST /work-board/cards/:id/notes (agent, or the session that recorded the request: a progress note into the card\'s conversation)', 'POST /work-board/cards/:id/tap (person, PIN)', 'POST /work-board/cards/:id/ask-phone (a notice that opens the card in the app)', 'POST /work-board/not-started/approve (owner, PIN: approve the shown not-started internal cards)', 'POST /work-board/not-started/approve-and-widen (owner, PIN: approve them and raise the board-policy request)', 'POST /work-board/settings (person, PIN)', 'GET /work-board/lessons', 'GET /mobile/work-board', 'GET /mobile/work-board/cards/:id (owner phone)', 'POST /mobile/work-board/cards (owner phone, Face ID: make a card from a message)', 'POST /mobile/work-board/cards/:id/tap (owner phone, Face ID)'],
      };
    },
  },
  {
    key: 'needs',
    prefixes: ['/needs'],
    description: 'The Needs-you list (docs/specs/work-front-doors.md decision 2): the one list of everything waiting on a person, the same list the console strip, the phone apps and the Mac app draw. It is built from the attention queue, promises due soon and every Home source (work board, Chief of Staff, accounts, permission requests, plans, passwords and keys, learned skills, and the rest), each item once with why it needs the person and where to act. Read GET /needs before answering "what needs me?" or "what is waiting on me?" in a chat, so a person without the app or dashboard gets the same answer. `complete: false` with `couldNotCheck` means part of it could not be read: say so, never "nothing". A phone reads GET /mobile/needs, filtered to what that person may see.',
    build: () => ({ enabled: true, endpoints: ['GET /needs', 'GET /mobile/needs (device; per viewer)', 'POST /mobile/needs/reminder (owner device)'] }),
  },
  {
    key: 'workProjects',
    prefixes: ['/work'],
    description: 'Projects on the Work door (docs/specs/work-front-doors.md stage 2a): every project the Chief of Staff tracks, where it stands in plain words (Waiting on you, Moving, "Stalled since <day>", "Quiet since <day>", Drifting, "I stopped retrying: needs a look", Says it\'s done, Done, and "Couldn\'t check: <reason>" only when the newest check could not read the project; state values waiting-on-you, stopped-retrying, stalled, drifting, claims-done, moving, quiet, unknown, paused, done; quiet and stalled carry stateSince, the last time anything was seen happening), its done list with each item\'s state, and the work-board cards that belong to it (a card\'s projectKey is the project\'s conversation key); cards in no project are listed apart. Read GET /work/projects before answering "what projects are we working on?" or "what is finished?". `complete: false` with `couldNotCheck` means part of it could not be read: say so. A phone reads GET /mobile/work/projects; only the owner gets project names. Each row also carries (docs/specs/work-door-project-rows.md) latestReport, waitingOnYou, checks {last, next, here}, stopped, bindingRef, per-item kind/stateWords/checkedByYou/checkRef, and actions {checkNow, pause, finish}. "Ask for an update": POST /work/projects/check {key} (bearer) or POST /mobile/work/projects/check (owner phone) — runs one check now on the machine that runs checks, else 202 queued for its next round. The owner\'s Face ID taps (owner phone only, challenge actions project-pause / project-item-check / project-finish): POST /mobile/work/projects/pause {key, value, note?}, /done-item {key, itemId, checkRef, value}, /finish {key, bindingRef}; never done for the owner.',
    build: () => ({ enabled: true, endpoints: ['GET /work/projects', 'GET /mobile/work/projects (device; owner gets names)', 'POST /work/projects/check', 'POST /mobile/work/projects/check (owner phone)', 'POST /mobile/work/projects/settle (owner device)', 'POST /mobile/work/projects/pause (owner phone, Face ID)', 'POST /mobile/work/projects/done-item (owner phone, Face ID)', 'POST /mobile/work/projects/finish (owner phone, Face ID)'] }),
  },
  {
    key: 'projectMetrics',
    // The routes sit under '/work', which is workProjects' prefix; listed here by endpoint.
    prefixes: [],
    description: 'Project metrics: whether each project is really getting closer to its goal, measured by programs the server runs itself (no route takes a number). GET /work/projects/metrics gives every project, GET /work/projects/:key/metrics one: colour (red, amber, green; grey is not measured or too old), value, goal, due and expected date, the days behind it, and the counter-numbers. Read it before answering "is this project making progress?". A project writes its numbers in .instar/project-metrics/<key>.json; `definition-refused` with `problems` says what to repair. 503 project-metrics-off when dark, 503 measured-on-another-machine off the lease holder.',
    build: () => ({ enabled: true, endpoints: ['GET /work/projects/metrics', 'GET /work/projects/:key/metrics'] }),
  },
  {
    key: 'projectApps',
    // '/work' is workProjects' prefix; the part-1 routes sit under it and are listed here by endpoint.
    prefixes: ['/project-apps'],
    description: 'Project apps (docs/specs/project-apps.md): a project\'s own app one tap from its Work row and from a strip at the top of its conversation, with a pinned link in Telegram/Slack. Built-in apps are Instar\'s own pages (builtin:maturation-board first). The agent may offer an app once per project with POST /work/projects/:key/app-offers {appRef, why} (lease holder only; refused already-offered / owner-declined / already-attached / app-unavailable); only the owner\'s tap attaches, declines or removes it (POST /work/projects/:key/apps/:appRef/answer with the dashboard operator session; a plain Bearer may only withdraw its own open offer). Each GET /work/projects row then carries apps (title, Open link, summary with its as-of time, pin state), offers, answers and addable. POST .../pin-retry {action: retry | update-link | post-again} asks for one pin step; GET /work/projects/apps/stats gives the maturation measures. Dev-gated (projectApps.enabled), needs the Chief of Staff; 503 project-apps-off when dark. Part 2, custom project apps (docs/specs/project-apps-sandbox.md): an app the agent writes for one project, run in a sealed frame with a narrow per-app key, never the owner\'s keys. Create one with POST /project-apps {conversationKey, title, specPath} (Bearer; the spec must be converged; refused unknown-project / app-spec-not-converged / too-many-apps); write its page with PUT /project-apps/:appId/source {html, note} (lease holder only; clean personal pages run immediately after design review, other pages need an owner phone approval; a console PIN tap on that card is refused 403 phone-only-card, except withdraw-approval, which stops the app). GET /project-apps lists the apps and what each serves (served / none / copying / disabled). The console opens an app at /dashboard/project-app/?app=<appId>: the wrapper gets a single-use ticket (POST /project-apps/:appId/ticket) and the narrow key (POST /project-apps/:appId/key), then the frame (GET /project-apps/:appId/frame?t=) talks only to GET|PUT /project-apps/:appId/api/data and /api/summary with the X-Project-App-Key header. Until stage 2 (CMT-1882) app keys never leave the lease holder, so another machine shows the app as still copying. Dev-gated (projectApps.custom.enabled, needs projectApps.enabled); 503 custom-apps-off when dark.',
    build: ({ ctx }) => ({ enabled: true, customApps: !!(ctx as { projectAppCustom?: (() => unknown) | null }).projectAppCustom?.(), endpoints: ['POST /work/projects/:key/app-offers', 'POST /work/projects/:key/apps/:appRef/answer', 'POST /work/projects/:key/apps/:appRef/pin-retry', 'POST /work/projects/:key/apps/:appRef/opened', 'GET /work/projects/apps/stats', 'POST /project-apps', 'GET /project-apps', 'PUT /project-apps/:appId/source', 'POST /project-apps/:appId/ticket', 'POST /project-apps/:appId/key', 'GET /project-apps/:appId/frame', 'GET /project-apps/:appId/api/data', 'PUT /project-apps/:appId/api/data', 'GET /project-apps/:appId/api/summary', 'PUT /project-apps/:appId/api/summary'] }),
  },
  {
    key: 'contextBudget',
    prefixes: ['/context-budget', '/inbox'],
    description: 'The Context Budget sentinel (docs/specs/context-budget-layered-summaries.md §7.8): whether it is live, any stuck (quarantined) or unreadable context folds, the standing compaction canary — per machine, engine and version, whether every compaction got its recovery (healthy, accruing, diverged, uninitialized, n/a, or counted for an engine whose compactions are detected and counted with recovery not verifiable, never healed by injection; a Codex row verifies recovery from its next-prompt seed and stops at accruing), POST /context-budget/codex-seed and its /ack (the Codex next-prompt seed the per-prompt hook calls: the first Codex prompt after a rollout compaction gets the topic\'s verified standing packet, once per compaction epoch; GET shows its counts; 503 while the layers are off) — and the recorded results of the adapter verification suite (which engine capabilities the engine version on this machine really supports). Check this before saying compaction recovery works. GET /context-budget/layers shows the per-topic summary store and transcript archive on this machine (roots and modes, topics, bytes, replication outcomes; 503 while contextBudget.enabled is off). GET /context-budget/metrics (optional ?topic=, ?sinceHours=) is the measurement backend: cost-weighted tokens per request per session and topic, live context size, rework (pending while the ledger lags), extractor calls and tokens per day by trigger, LayerUpdate spend against its reserve, U size, archive and layer bytes, G/C growth, and Anchor and ledger counts (503 while contextBudget.enabled is off). GET /topic/:id/user-corpus shows one topic\'s protected user corpus: how large the operator\'s own messages are (tokens and messages), which rows are forwarded, relayed or third-party and carry no authority, pasted artifacts, and referent-stub coverage — sizes and labels only, never the words (503 while the layers are off). POST /inbox/summary summarizes a complete unread range on a dashboard tap using a subscription. GET /topic/:id/chunks lists a conversation\'s chunk (C) and range (C2) summaries with their sizes, status and each archived span\'s state (present, raw-evicted, unknown); GET /topic/:id/chunks/:k returns one. A pending chunk is an unsummarized gap that is retried on the next compaction. GET /context-budget/delta-shadow is the per-prompt delta hook\'s shadow comparison (§7.7): prompts measured, median and p95 of full vs delta characters, items the delta would omit, candidate re-fetches (unknown with a reason whenever anything was omitted), and whether reduction is allowed here (contextBudget.deltaHook.enabled, refused unless the compaction canary reads healthy). GET /topic/:id/prompt-context is the per-prompt hook\'s single request (full output in shadow). GET /context-budget/fold-shadow is the shadow-fold record (Phase 2): graded practice folds toward the 40-fold exit, the would-be lost rate, folds that would roll back, and why the rest were skipped, declined or aborted; counts only (503 while contextBudget.fold.shadow is off). GET /topic/:id/anchor shows one topic\'s Anchor (the operator\'s framing message rows, or no-anchor) and its decisions/evolutions ledger: each entry\'s type, cause, effect signal, status (tentative, confirmed, derived-settled, settled, pending, unconfirmed, expired, withdrawn, superseded) and supersedes links, which entries the live set carries, and the evolution confirmation queue — row references and statuses only, never the words (503 while the layers are off). Its backfill block (and anchors.backfill on GET /context-budget/metrics) shows whether the topic was rebuilt from history, how many entries are still backfilled-unconfirmed (usable and labelled), and the pending backfill confirmations the dashboard card and Home count; the lane runs on the topic owner, at most 20 topics a day, behind contextBudget.backfill.enabled. H3, the long-term view, is rebuilt from a bounded selection of those chunks and ranges and is the ONLY writer of the topic summary table while the layers are on: POST /topic/summarize returns the H3 text with writer: h3, POST /topic/summary returns 409 summary-written-by-h3, and the rolling TopicSummarizer is off (GET /context-budget/layers shows the h3 builder\'s counts). GET /topic/:id/standing-packet shows what a topic\'s session is re-seeded with after a compaction: the standing packet (the Anchor, the live ledger and the operator\'s recent messages verbatim, then H1/H2/H3 with freshness stamps and chunk pointers) — its delivered and full sizes against the hook budget, which sections are present or absent, whether it was reduced and how much it left out (the full packet is then saved privately and the session told to read it), the verifier\'s verdict, and what is staged; sizes and verdicts only, never the words (503 while the layers are off). A packet that fails verification is never delivered: the session gets the older recovery block instead.',
    build: ({ ctx }) => {
      const c = ctx as { contextBudgetSentinel?: { heartbeatFresh?: () => boolean } | null; contextLayers?: unknown; inboxCatchUp?: { available?: () => boolean } | null };
      const s = c.contextBudgetSentinel;
      const layers = !!c.contextLayers;
      const catchUp = c.inboxCatchUp?.available?.() === true;
      if (!s?.heartbeatFresh && !layers && !catchUp) return { enabled: false };
      const endpoints = [...(s?.heartbeatFresh ? ['GET /context-budget/sentinel'] : []), ...(catchUp ? ['POST /inbox/summary', 'POST /mobile/inbox/summary (owner device)'] : []), ...(layers ? ['GET /context-budget/layers', 'GET /topic/:id/chunks', 'GET /topic/:id/chunks/:k', 'GET /topic/:id/user-corpus', 'GET /context-budget/metrics', 'GET /context-budget/delta-shadow', 'GET /context-budget/fold-shadow', 'GET /topic/:id/anchor', 'GET /topic/:id/standing-packet'] : [])];
      return { enabled: true, ...(s?.heartbeatFresh ? { heartbeatFresh: s.heartbeatFresh() } : {}), layers, endpoints };
    },
  },
  {
    key: 'capabilityRegistry',
    prefixes: ['/capability-registry'],
    description: 'Local capability registry read surface; dark until explicitly enabled.',
    build: ({ ctx }) => ({ configured: resolveDevAgentGate((ctx.config as any).capabilityRegistry?.enabled, ctx.config), endpoints: ['GET /capability-registry', 'GET /capability-registry/health'] }),
  },
  // E2E-PAIRING: EXEMPT — capability classification metadata only (no new endpoint
  // behavior); the subscription-pool routes already have integration + e2e tests
  // (P1.1–P2.1), and the capabilities-discoverability unit lint is the coverage for
  // this classification. Graduated from INTERNAL_PREFIXES once the quota-aware
  // scheduler (P1.3) + mobile enrollment wizard (P2.1) + dashboard tab (P2.2) made
  // it user-usable (the maturity-honesty bar the INTERNAL note set).
  {
    key: 'subscriptionPool',
    prefixes: ['/subscription-pool'],
    description: 'Subscription & Auth Standard — a multi-account subscription pool (N logins of the same provider) with live per-account quota (5h + weekly utilization + reset dates, measured burn), reset-date-optimal account selection, a hard session-continuity guarantee (a session that hits its account quota resumes on another account via --resume, never dies), proactive PRE-LIMIT swap (move a session off an account before it walls, at a lag-aware threshold — tagged sessions only; untagged ones are reached by the default-slot repoint and the usage-wall rescue), and a mobile-first enrollment wizard (start a login, surface the public code/URL, auto-reissue an expired code). The registry stores login LOCATION (config home), never tokens. Backs the dashboard Subscriptions tab. Single-account pools are a no-op. Usage-wall rescue is ON by default with 2+ usable accounts (subscriptionPool.wallRescue.enabled): a session at its account usage wall, tagged or untagged, moves to an account with room, and new sessions are tagged with a pool account; swapping on a server throttle stays opt-in (subscriptionPool.autoSwapOnRateLimit) and the pre-limit swap is opt-in (subscriptionPool.proactiveSwap).',
    build: ({ ctx }) => ({
      configured: !!ctx.subscriptionPool,
      accounts: ctx.subscriptionPool ? ctx.subscriptionPool.size() : 0,
      quotaPoller: !!ctx.quotaPoller,
      scheduler: !!ctx.quotaAwareScheduler,
      proactiveSwap: !!ctx.proactiveSwapMonitor,
      enrollmentWizard: !!ctx.enrollmentWizard,
      endpoints: [
        'GET /subscription-pool',
        'POST /subscription-pool',
        'GET /subscription-pool/:id',
        'PATCH /subscription-pool/:id',
        'DELETE /subscription-pool/:id',
        'POST /subscription-pool/poll',
        'GET /subscription-pool/:id/quota',
        'GET /subscription-pool/antigravity/quota',
        'POST /subscription-pool/antigravity/quota/read',
        'POST /subscription-pool/swap',
        'GET /subscription-pool/proactive-swap',
        'POST /subscription-pool/proactive-swap/check',
        'POST /subscription-pool/enroll',
        'GET /subscription-pool/pending-logins',
        'POST /subscription-pool/enroll/:id/cancel',
        'POST /subscription-pool/enroll/:id/complete',
        'POST /subscription-pool/enroll/reissue-expired',
        'GET /subscription-pool/follow-me/completion',
        'GET /subscription-pool/follow-me/enroll/:id/completion',
      ],
    }),
  },
  // E2E-PAIRING: EXEMPT — capability classification metadata only; the internal Gemini routes
  // are covered by the antigravity-ai-pro-lane unit, integration and e2e tests.
  {
    key: 'internalGemini',
    prefixes: ['/internal-gemini'],
    description: 'The light internal model route for quick decisions when the agent holds no Codex or Gemini CLI login for internal calls (antigravity-ai-pro-lane): a free-tier Gemini API key. GET /internal-gemini/tier reads the last free-tier check of that key (a still-paid key is never used); POST /internal-gemini/verify-tier re-checks it on demand; GET /internal-gemini/day-count is today\'s call count (Pacific), read pool-wide by peers. All three answer 503 internal-gemini-off when the route is not set up.',
    build: () => ({
      // Which door serves internal calls right now (null until resolved); the routes themselves
      // answer 503 internal-gemini-off when the Gemini route is not set up.
      internalCallsServedBy: getInternalIntelligenceState()?.servedBy ?? null,
      endpoints: ['GET /internal-gemini/tier', 'POST /internal-gemini/verify-tier', 'GET /internal-gemini/day-count'],
    }),
  },
  {
    key: 'subscriptionRelogin',
    prefixes: ['/subscription-relogin'],
    description: 'Bounded Claude Code and Codex sign-in repair. A corroborated open authentication incident becomes one exact account/profile repair; approval mode uses one operator click, while unattended mode requires an exact identity allowlist plus configured evidence floors. Secrets never enter prompts, logs, or API responses, and success requires verified identity, authenticated use, pool activation, and closure of the exact source incident. On macOS the browser step can be done by one short-lived agent session following /subscription-signin section 3 (navigation agent-session), which posts the Claude code to a loopback, per-episode-token code route; that path honors unattended mode exactly like the others. A failed repair (not a safety refusal or operator cancel) retries itself slowly while the incident stays open: 6 h, then 24 h apart, at most 3 times; the episode carries nextAttemptAt.',
    build: ({ ctx }) => ({
      configured: !!ctx.subscriptionRelogin,
      mode: ctx.config.subscriptionPool?.assistedRelogin?.enabled === true
        ? (ctx.config.subscriptionPool.assistedRelogin.dryRun === true
          ? 'observe'
          : (ctx.config.subscriptionPool.assistedRelogin.mode ?? 'approval'))
        : 'off',
      endpoints: [
        'GET /subscription-relogin',
        'POST /subscription-relogin/configure',
        'POST /subscription-relogin/configure-pool',
        'POST /subscription-relogin/configure-with-mandate',
        'GET /subscription-relogin/:episodeId/events',
        'POST /subscription-relogin/repair-cell',
        'POST /subscription-relogin/:episodeId/approve',
        'POST /subscription-relogin/:episodeId/approve-with-mandate',
        'POST /subscription-relogin/:episodeId/cancel',
        'POST /subscription-relogin/:episodeId/retry',
        'POST /subscription-relogin/:episodeId/code',
      ],
      navigation: ctx.config.subscriptionPool?.assistedRelogin?.navigation ?? 'default',
    }),
  },
  {
    key: 'credentialRepointing',
    prefixes: ['/credentials'],
    description: 'Live credential re-pointing (WS5.2) — manual levers that MOVE a pool account\'s OAuth credential between config-home "slots" without restarting the sessions reading them (the staged §2.3 exchange), plus the ledger census + the single secret-scrub audit chokepoint. POST /credentials/swap exchanges two slots\' credentials live; POST /credentials/set-default flips which account ~/.claude serves (CMT-1337 zero-touch default flip); POST /credentials/restore-enrollment tears down to the enrollment layout, parking any identity-incoherent blob one-directionally (never exchanged into a healthy slot). GET /credentials/locations is the ledger read (slot ↔ account, since, lastVerifiedAt, quarantine, journal tail, mode); GET /credentials/rebalancer is the autonomous-balancer surface (503 in Increment A). All levers are DETECTIVE controls — operator notification + audit + param-validate + per-pair cooldown + a §0.g force budget on force:true. No token material ever exits any /credentials/* surface (the CredentialAuditEmit scrub chokepoint). Ships DARK behind subscriptionPool.credentialRepointing.enabled — every lever 503s/no-ops while disabled (byte-for-byte today\'s behavior).',
    build: ({ ctx }) => ({
      configured: !!ctx.credentialRepointing,
      enabled: resolveDevAgentGate(ctx.config.subscriptionPool?.credentialRepointing?.enabled, ctx.config),
      endpoints: [
        'GET /credentials/locations',
        'GET /credentials/rebalancer',
        'POST /credentials/swap',
        'POST /credentials/set-default',
        'POST /credentials/restore-enrollment',
      ],
    }),
  },
  {
    key: 'duplicateSessionStandDown',
    prefixes: ['/standdown'],
    description: 'Duplicate-session stand-down (docs/specs/duplicate-session-standdown.md) — when one conversation has live sessions on two machines, the losing copy is asked to go quiet instead of being killed: a PreToolUse hook blocks new tool calls (reads stay open), its sends to the conversation are refused 409 standing-down, and a bounded drained-close retires it once corroborated quiet. Registry First: "why did my tool call get blocked / my send get a 409 / my other copy go quiet?" → GET /standdown (?scope=pool merges machines); an expired (frozen) episode is released ONLY by the operator (dashboard-PIN route). Dev-gated dark on the fleet, dryRun-first even on dev (monitoring.standDown); single-machine agents are a strict no-op; 503 when dark.',
    build: ({ ctx }) => ({
      configured: !!ctx.standDownRegistry,
      endpoints: ['GET /standdown', 'GET /standdown?scope=pool', 'POST /standdown/evaluate', 'POST /standdown/:sessionName/operator-release'],
    }),
  },
  {
    key: 'remoteDesktop',
    prefixes: ['/desktop'],
    description: 'Native operator remote desktop on the registered machine pool. The operator opens the designated front at /dashboard/desktop.html, enters the existing dashboard PIN, chooses a ready target, and can Stop immediately. A target may be online even when its screen helper lacks a GUI session, display, or permission. The PIN proves dashboard credential possession, not independent human identity. Locked-screen access is off everywhere until a macOS version has recorded crash and Stop proofs: GET /desktop/locked/status reads it (?scope=pool for every machine; passwordReadiness names, per client, why a password could not be typed once locked, null meaning ready), POST /desktop/locked/settings is the PIN route, and POST /desktop/locked/disable stops it. Registry First: GET /desktop/diagnostics reports this machine’s own probe signals with Bearer auth, including whether a Mac permission belongs to the helper itself (screenGrant/inputGrant: own) or only to what started the process tree (inherited); POST /desktop/request-permission shows macOS’s prompts to a person at that Mac and grants nothing itself; GET /desktop/availability reports the designated front’s local admission, and the PIN-scoped front /desktop/targets lists the pool.',
    build: ({ ctx }) => ({
      configured: !!ctx.directDesktopAccess,
      endpoints: ['GET /desktop/setup', 'GET /desktop/setup/:machineId', 'POST /desktop/setup/:machineId',
        'GET /desktop/diagnostics', 'POST /desktop/request-permission', 'GET /desktop/availability', 'GET /desktop/targets', 'POST /desktop/requests',
        'GET /desktop/locked/status', 'POST /desktop/locked/settings', 'POST /desktop/locked/disable',
        'GET /desktop/requests/:id', 'GET /desktop/requests/:id/displays', 'POST /desktop/requests/:id/ticket',
        'POST /desktop/requests/:id/revoke', 'WebSocket /desktop-stream'],
    }),
  },
  {
    key: 'userIntentAlignment',
    // The top-level 'intent' prefix is already classified (INTERNAL_PREFIXES, the decision journal); the
    // discoverability lint reads top-level prefixes only, so this sub-feature lists its endpoints in build()
    // and claims no prefix (the empty-prefix precedent, as the /pool/* sub-feature entries do).
    prefixes: [],
    description: 'User Intent Alignment (docs/specs/user-intent-alignment.md): a request ledger filled by a model from every message the owner and team members send, with their words sealed, the agent\'s promises, and a standing review that checks each open request against real outcome reads (merged, released, switched on, delivered), not activity. Read it before saying a request is done or answering "what has my person asked for?". A message that came with a picture, a file or a bare link is judged with the agent\'s answer to it, at the latest after 30 minutes. No session sets a state or closes a request; one route has a filed message judged again. A scoped session sees only its own conversation\'s requests; a team member only their own.',
    build: () => {
      const rt = getIntentAlignmentRuntime();
      return {
        enabled: !!rt && rt.enabled(),
        endpoints: ['GET /intent/requests (?open=1, ?state=, ?project=, ?conversation=, ?includeMessages=1, ?limit=, ?offset=)', 'GET /intent/requests/:id', 'POST /intent/messages/judge-again {conversationKey, messageId} (X-Instar-Request: 1; the verdict before stays readable)', 'GET /intent/watchlist', 'GET /intent/review/latest'],
      };
    },
  },
  {
    key: 'guardPosture',
    prefixes: ['/guards'],
    description: 'Guard Posture (GUARD-POSTURE-ENDPOINT-SPEC) — read every machine\'s safety-guard flags with HONEST verification-graded states: on-confirmed (live runtime confirms) / on-unverified (config-on only, grey not green) / on-stale (dead tick loop) / on-dry-run (watching but toothless) / off classified dark-default vs diverged-from-default (the load-shed signature — the only off that alerts) / diverged-pending-restart (disk edit not yet live) / errored / missing (expected runtime never registered) / off-runtime-divergent (runtime contradicts an on-config — the in-memory load-shed class). ?scope=pool accounts for EVERY registered machine by name (classified failure rows, never silent omission); the Machines tab shows last-known posture with age even for a dark peer (heartbeat piggyback + durable store). Read-only, always-on (deliberately no enabled gate — an off-switch on the guard-visibility surface would itself be an invisible disabled guard). When asked "are my guards on?" / "why didn\'t the watchdog fire on machine X?" / after any incident load-shed → read this, never guess. To re-enable a guard via PATCH /config, send the guard\'s FULL config block (one-level-deep merge erases sibling tuning).',
    build: ({ ctx }) => ({
      configured: true,
      runtimeEnriched: !!ctx.guardRegistry,
      pool: !!ctx.listPoolMachines,
      endpoints: ['GET /guards', 'GET /guards?scope=pool'],
    }),
  },
  {
    key: 'agentIdentity',
    prefixes: ['/agent-identity'],
    description: 'Agent identity across machines (a2a-single-agent-identity §1–§2): one agent, one routing fingerprint, on every machine. A joined or rebuilt machine ADOPTS the identity its siblings publish (signed observe/request mesh verbs, sealed to its registry key, reachable-agree + local-memory pin) and never mints one; a paired machine with no identity boots identity-not-provisioned (relay not attempted, lease yielded only to a live provisioned sibling, ONE agent-identity-missing item naming the refusal and the lever). GET /agent-identity/audit is the key-free audit (?scope=pool merges every online machine); POST /agent-identity/reload re-reads THIS machine\'s own disk and rebuilds its relay client (local effect only, carries no key, 429 inside 60 s). The continuous coherence check (one formula, every 5 min, self = disk AND connectedAs) is read on GET /threadline/health → identityCoherence; the lease holder raises ONE agent-identity-split item per episode. Replacing an EXISTING identity is the agent\'s action after the operator\'s yes: `instar identity adopt --from <sibling>` on that machine. Always on; a single machine reads cannot-tell.',
    build: ({ ctx }) => ({
      configured: !!ctx.agentIdentity,
      posture: ctx.agentIdentity?.notProvisioned() ? 'identity-not-provisioned' : 'provisioned',
      endpoints: ['GET /agent-identity/audit', 'GET /agent-identity/audit?scope=pool', 'POST /agent-identity/reload', 'GET /threadline/health (identityCoherence)'],
    }),
  },
  {
    key: 'judgmentProvenance',
    prefixes: ['/judgment-provenance'],
    description: 'Judgment-call decision provenance (ownership-gated-spawn-and-judgment-within-floors §3.5 + llm-decision-quality-meter §5.2 — the Decision Provenance & Outcome Review standard). Every judgment call the ownership layer makes (SpawnAdmission verdicts, duplicate-reconciler intended-owner determinations) AND every ENROLLED LLM decision the router-settlement seam records (correlation-id-keyed, content-class-enveloped, volume-class-valved) is durably logged — machine-local under .instar/state/judgment-provenance/ (0700/0600, gitignored, backup-excluded, 14-day retention, NEVER HTTP-served raw: a hardcoded NEVER_SERVED_PREFIXES deny in the file routes covers read/download/edit/link incl. symlink evasion). GET /judgment-provenance serves REDACTED rows only (write-time credential-shape scrub + omission of the machine-local full context); ?limit / ?sinceHours filter; ?scope=pool merges peers\' redacted rows as clamped untrusted data. The log is constructed UNCONDITIONALLY at boot on every agent, single-machine included (FD9) — a 503 here means construction FAILED (see server log), never "single-machine so not built". When asked "why did the system decide machine X owns this conversation?" / "what did the duplicate healer see?" / "what context did that gate judge?" → read this, never guess.',
    build: ({ ctx }) => ({
      configured: !!ctx.judgmentProvenance,
      endpoints: ['GET /judgment-provenance', 'GET /pool/duplicate-reconciler', 'GET /pool/ownership-view'],
    }),
  },
  {
    key: 'decisionQuality',
    // P10: the /decision-quality routes are now registered in routes.ts
    // (GET /decision-quality + POST /decision-quality/grade-pass), so the
    // discoverability lint's "every declared prefix exists as a route" invariant
    // holds with this prefix present (structure, not memory, closed the gap).
    prefixes: ['/decision-quality'],
    description: 'LLM-Decision Quality Meter (llm-decision-quality-meter §5.5 — ACT-1193/ACT-1194): the QUALITY meter beside the cost meter — per LLM decision-point over a window: decisions made, outcomes known, grade distribution (right/wrong/unknown/expired), grade-by-rule/rung/evidence-strength breakdowns (proof-like vs heuristic never conflated; insufficient-evidence marker below the minimum sample), attribution columns (model/framework/prompt_id), census debt (wired/pending/exempt + pending-ref-dead + wired-but-silent + exempt-but-active + wired-but-no-grader flags), and the honest counters (orphanOutcomes/joinMiss/droppedByBudget + the four annotation-rejection classes). GET /decision-quality is the read surface (Bearer; pure indexed SQLite; ?sinceHours; ?scope=pool merges MACHINE-TAGGED rows — per-machine framework routing makes per-machine quality genuinely distinct data); its separate directJobSupervision section reports content-free per-call Jev/replacement records, missing script-run journal rows, and independent outcome grades from JobSupervisionStore, with routerEnrollment:pending. It does not enroll direct calls into the router meter or enable Jev decisions. POST /decision-quality/grade-pass runs ONE bounded deterministic grading pass (cursor keyset, idempotent, zero LLM spend — the hourly llm-decision-grading job template drives it, ships enabled:true). Both routes 503 when the seam is DARK on this agent (provenance.uniformSeam resolves off — dev-gated: LIVE on a development agent, DARK on the fleet; dryRun defaults TRUE even on dev) — say so honestly rather than guessing. When the operator asks "is this gate performing / does it need a bigger model or a prompt change?" → read the meter, never guess.',
    build: ({ ctx }) => ({
      configured: resolveDevAgentGate(ctx.config.provenance?.uniformSeam?.enabled, ctx.config),
      dryRun: ctx.config.provenance?.uniformSeam?.dryRun !== false,
      endpoints: ['GET /decision-quality', 'POST /decision-quality/grade-pass', 'POST /decision-quality/judged'],
    }),
  },
  {
    key: 'benchmarkDivergence',
    prefixes: ['/benchmark-divergence'],
    description: 'Benchmark-Divergence Detector (benchmark-divergence-detector — Increment A of the benchmark-feedback loop; parent standard Decision Provenance & Outcome Review): the observe-only detector comparing each enrolled decision point\'s REAL per-model grade-rate (quality-meter settled grades over a rolling matured-day window, pool-collected across every machine on the serving-lease holder) against the benchmark\'s PREDICTED pass-rate from the git-tracked mirror — CI-aware on BOTH sides (Wilson half-widths, so a 10-case battery cannot manufacture divergence), precondition-FIRST (a stale/missing mirror or a drifted/unverifiable prompt template suppresses divergent AND aligned — a stale benchmark never blames or credits a model), direction-split (divergent-better leads with "is the grade-rate inflated?", never "promote this model"). Every finding is advisory:true (Signal vs. Authority) and content-free (correlation-id POINTERS into the meter, never raw decision context). GET /benchmark-divergence is the read surface (Bearer; ?scope=pool merges peers\' clamped findings, questions regenerated locally); POST /benchmark-divergence/analyze triggers one lease-gated, rate-limited, idempotent pass (the daily benchmark-divergence-analysis job template drives it, ships enabled:false); GET /benchmark-divergence/rollup-aggregates is the peer collection route (serving peer clamps the range). All three 503 when the detector is DARK on this agent (benchmarkDivergence resolves off — dev-gated: LIVE-in-dryRun on a development agent, DARK on the fleet) — say so honestly rather than guessing. When the operator asks "is the benchmark still right about model X?" / "why does this gate underperform its bench score?" → read the findings, never guess.',
    build: ({ ctx }) => ({
      configured: resolveDevAgentGate(ctx.config.benchmarkDivergence?.enabled, ctx.config),
      dryRun: ctx.config.benchmarkDivergence?.dryRun !== false,
      endpoints: [
        'GET /benchmark-divergence',
        'POST /benchmark-divergence/analyze',
        'GET /benchmark-divergence/rollup-aggregates',
      ],
    }),
  },
  {
    key: 'conversationIdentity',
    prefixes: ['/conversations'],
    description: 'Durable Conversation Identity (durable-conversation-identity §8) — the read-only registry surface behind channel-agnostic conversation ids. Every conversation has ONE durable numeric identity: a Telegram topic IS its positive id (pass-through, never registered); a non-Telegram conversation (Slack channel/thread) is minted a stable NEGATIVE id at first inbound, so durable state (commitments, memory, notices) can attach to it and survive restarts. A negative topicId anywhere in state is a minted conversation id, not an error. GET /conversations lists entries + the alias table; GET /conversations/:id resolves one id (unknown negative → honest 404 "never minted on this machine"); GET /conversations/resolve?key=…|?sessionKey=… is the forward lookup that mints NOTHING; GET /conversations/health carries entry counts, origins, quarantine + snapshot-suspension state, and the growth tripwire. Recording is always-on foundation (kill-switch: conversationIdentity.recording.enabled=false degrades to legacy in-memory hashing); DELIVERY to minted ids is dev-gated (conversationIdentity.followThrough, dryRun-first). When asked "what is this negative topic id?" / "which Slack conversation is -N?" → read /conversations/:id, never guess.',
    build: () => ({
      configured: true,
      endpoints: [
        'GET /conversations',
        'GET /conversations/:id',
        'GET /conversations/resolve',
        'GET /conversations/health',
      ],
    }),
  },
  {
    key: 'doorwayRegistry',
    prefixes: ['/doorways'],
    description: 'Doorway/Model Knowledge Registry (DOORWAY-MODEL-KNOWLEDGE-REGISTRY-SPEC §D5) — the read-only merged map from each doorway (Claude Code, Codex, Gemini, a paid API key, …) to the top models it can currently reach: canonical topModels (git-tracked, with pricing — authoritative for routing) overlaid with this machine\'s read-validated live reachability. D5 two-state contract: 200 with scanState:"never-run" (registry present, no scan yet — live fields reachable:null/probeStatus:"never-scanned") then 200 merged once a scan runs; 503 code:"registry-unavailable-no-instar-source" (a non-instar-source install carries no manifest) or code:"registry-corrupt" (present but unparseable) — never a fabricated empty map. The recurring doorway-scan job that keeps it current ships OFF by default (job manifest enabled:false; maintenance.doorwayScan tunes it). When asked "what models can I reach?" / "is my model map current?" / "which doorways are live?" → read GET /doorways, don\'t guess.',
    build: () => ({
      configured: true,
      endpoints: ['GET /doorways'],
    }),
  },
  {
    key: 'documents',
    prefixes: ['/docs'],
    description: 'Instar Documents (docs/specs/instar-document-viewer.md) — commentable documents that live in a conversation: create (POST /docs), read (GET /docs/:id/data), list a conversation\'s documents (GET /docs?conversation=…), read the comments with their quotes (GET /docs/:id/comments), reply under one (POST /docs/:id/comments/:key/replies), revise (POST /docs/:id/versions), compare versions, links between documents and conversations (GET|POST /docs/:id/links) and the link graph (GET /docs/graph?from=<ref>&depth=1|2), the session-start list (GET /docs/session-context), and the document page people comment on (GET /docs/:id, writes signed by their own device; the owner moves a document with Face ID), and decisions (docs/specs/document-decisions.md): ask the owner with POST /docs/:id/decision-ask (or decision:{question} on create/revise), withdraw with POST /docs/:id/decision-ask/close, read the owner-signed answer with GET /docs/:id/decision, list what waits on the owner with GET /docs/decisions/waiting; the owner answers on their phone with Face ID. A team member without the app joins a computer from the owner\'s team invite (docs/specs/member-browser-any-computer.md): GET /docs/_join, POST /docs/_join/redeem, POST /docs/_join/confirm (the code shown on the owner\'s phone), POST /docs/_link/forget-self, GET /docs/_join/addresses; the agent lists computers with GET /team/computers, sets limits with POST /team/computer-limits and removes one with POST /team/people/:personKey/computers/:deviceId/forget; the owner\'s phone sees them in GET /mobile/team/people rows (computers) and removes one with POST /mobile/team/people/:personKey/computers/:deviceId/forget. A document is visible to exactly its conversation\'s audience. Dev-gated (documents.enabled); 503 documents-off when dark.',
    build: () => ({
      configured: true,
      endpoints: ['POST /docs', 'GET /docs', 'GET /docs/:id/data', 'GET /docs/:id/versions', 'POST /docs/:id/versions', 'GET /docs/:id/compare', 'GET /docs/:id/comments', 'POST /docs/:id/comments/:key/replies', 'GET /docs/:id/links', 'POST /docs/:id/links', 'GET /docs/session-context', 'GET /docs/health', 'GET /mobile/docs', 'GET /mobile/docs/:id/summary', 'POST /docs/:id/decision-ask', 'POST /docs/:id/decision-ask/close', 'GET /docs/:id/decision', 'GET /docs/decisions/waiting', 'GET /mobile/docs/:id/decision', 'POST /mobile/docs/:id/decision/challenge', 'POST /mobile/docs/:id/decision', 'POST /mobile/docs/:id/decision/delivered'],
    }),
  },
  {
    key: 'maturationLadder',
    prefixes: ['/maturation'],
    description: 'Maturation ladder (docs/specs/feature-maturation-ladder.md) — every switched-off feature with its rung, next rung and numbers now vs target. Numbers raise a feature to the recurring review, whose model decides; POST /maturation/moves applies that decision behind floors that can only refuse.',
    build: () => ({
      configured: true,
      endpoints: ['GET /maturation/ladder', 'GET /maturation/moves', 'POST /maturation/moves', 'POST /maturation/moves/:moveId/revert', 'POST /maturation/evidence'],
    }),
  },
  {
    key: 'neverSilent',
    prefixes: ['/never-silent'],
    description: 'Never-silent conversations (docs/specs/never-silent-conversation.md) — every inbound conversation message ends in a reply or a plain Instar notice. GET /never-silent/incidents (?open=1) lists each waiting message (and, under sendHolds, each reply this machine held at the send boundary for the lease, with its delivery time), the judged reason (from a judge on a different engine than the stuck one), the action and every notice sent; the waiting text itself is never served. A notice that could not be posted is retried a bounded number of times and then reaches the owner\'s phone once; the `delivery` block counts each notice once by outcome (posted, owner told, queued, handed to another machine, chat gone, nobody reachable). Dev-gated (monitoring.neverSilent.enabled); 503 when off. When asked "why did that conversation go quiet?" → read this, don\'t guess.',
    build: () => ({
      configured: true,
      endpoints: ['GET /never-silent/incidents'],
    }),
  },
  {
    key: 'queuePace',
    prefixes: ['/queue-pace'],
    description: 'Queue pace (docs/specs/queue-pace.md) — an hourly arrivals-vs-completions ledger for every work queue (feedback sorting, feedback fixes, maturation fixes, promises, self-improvement items) with a plain 7-day verdict (falling-behind / catching-up / holding / stands-still / shrinking-by-exits / unknown / owner-not-serving) and, for a queue that is behind, the named reason (person / quota / cap / worker / unknown). GET /queue-pace (?scope=pool merges every machine) returns per-queue inflowPerDay, outflowPerDay, exitedPerDay, open, daysToClear, bottleneck, coverage and tuner state. Measure-only, on for every agent (queuePace.enabled: false turns it off); 503 when switched off or when the ledger failed to start here (the error says which). The triage pace tuner has its own flag queuePace.tuner.enabled (default false, dry-run). When asked "are we keeping up with feedback / promises / action items?" → read this, don\'t guess.',
    build: () => ({
      configured: true,
      endpoints: ['GET /queue-pace'],
    }),
  },
  {
    key: 'quotaPacing',
    prefixes: ['/quota-pacing'],
    description: 'Quota pacing (docs/specs/quota-pacing-forecast.md) — a forecast, not an instruction: where each subscription account\'s weekly (and Claude Fable) window lands at its reset (central forecast plus a range from the slowest to the fastest recent pace) and whether each provider\'s group of accounts keeps weekly room for the next 7 days (runs-dry / tight / sustainable / cannot-tell, with account verdicts used-up / will-hit-limit / will-leave-unused / on-track / unknown). GET /quota-pacing merges every machine (?scope=local is this machine only; ?account=ID&history=1 returns this machine\'s rows). Lead with the pool ("9 of 14 accounts have room"), never one account\'s number; never hold, shed or add work because of it. Dev-gated (subscriptionPool.pacing.enabled); 503 quota-pacing-off when off. When asked "will an account\'s quota expire unused?" or "will Claude or Codex run out this week?" → read this, don\'t guess. GET /quota-pacing/account-choice (docs/specs/quota-pacing-account-choice.md, dev-gated subscriptionPool.pacing.windowAwareChoice, 503 window-aware-choice-off when off) is the shadow evidence for window-aware account choice: one row per spawn placement with the account picked, what the old rule would have picked and why; default is a per-machine per-day summary, ?scope=local or ?machine=ID pages raw rows (limit ≤ 500, cursor). When asked "why did this session land on that account?" → read it.',
    build: () => ({
      configured: true,
      endpoints: ['GET /quota-pacing', 'GET /quota-pacing/account-choice'],
    }),
  },
  {
    key: 'recommendedServices',
    prefixes: ['/recommended-services'],
    description: 'Recommended outside services (docs/specs/recommended-services.md) — the catalog (benefit, what leaves the machine, cost, account, backup and its status, whether it is available) and the saved yes or no for each service, replicated across machines where machine sync is on (the route reports `replicating`). Tailscale, Jev, Bitwarden and GitHub private backup are available on every agent: a yes is given on the dashboard confirm page (`/dashboard/service-yes?service=<id>`, PIN), which starts a setup session that owns the whole job; a no can also switch a working service off here (`shutdown: authorized`). The first list (the agent offering first) goes out unless `recommendedServices.offers.enabled` is false: after a delivered first result, one short message in the owner\'s private chat with at most three services that fit what the owner wrote, one line each, once per service, and nothing when nothing fits, except one general line after a quiet week; `POST /recommended-services/show` sends the details of one service with the ways to say yes or no, or without a service one line for each open one; the route reports `offersLive`, what offers wait for (`migrationComplete`, `firstResult`) and `offered` / `inUse` per row. An agent created before the offer shipped stays out of the first list until `recommendedServices.offers.existingAgents` is on (rollout step 5); then its owner is admitted at the next tick, once, for good. Rollout step 4: unless `recommendedServices.reoffers.enabled` is false, and only on an agent created with the first list (an older one needs the setting on true), a no (or an unanswered offer) is asked about once more only after a real problem the service fixes (today: a voice note nothing can transcribe, or a secret the config points at that is missing at start, or a restore from a local snapshot with no copy off the machine, or three address outages in a day that self-heal could not fix), one a day at most, 90/180/360-day cool-offs, never changing the choice. A no needs the dashboard PIN or the No button under the details.',
    build: () => ({
      configured: true,
      endpoints: ['GET /recommended-services', 'POST /recommended-services/show', 'POST /recommended-services/:id/no', 'GET /recommended-services/:id/confirm', 'POST /recommended-services/:id/confirm', 'POST /recommended-services/:id/verify'],
    }),
  },
  {
    key: 'email',
    prefixes: ['/email'],
    description: 'Sending email to the owner (docs/specs/backup-email-sending.md) — send only, to the owner only: the owner types the one address on the Services confirm page (`/dashboard/service-yes?service=email`, PIN) and confirms it with the proof email\'s code; no route takes a recipient. A job with `deliver: ["email"]` in jobs.json emails the report it would have sent to its topic (never a quiet one); a session sends a one-off with POST /email/send-to-owner {subject, text} (X-Instar-Request: 1 and its X-Instar-Bind-Token; refused from a conversation with other readers). Refused, unsure or not set up → the report goes to its topic with one plain line, so a copy may come twice. GET /email/outbox lists rows (hashes only); GET /recommended-services/email/status shows the state, shape, masked address and today\'s budget. When to use: the person asks to get something by email → set up email if it isn\'t, then POST /email/send-to-owner. It is HTTP, outside the MCP external-operation gate: the fixed recipient and the credential-exposure guard are its controls. 503 until the sender is built.',
    build: () => ({
      configured: true,
      endpoints: ['POST /email/send-to-owner', 'GET /email/outbox', 'GET /recommended-services/email/status', 'POST /recommended-services/email/code', 'POST /recommended-services/:id/prove'],
    }),
  },
  {
    key: 'voiceTranscription',
    prefixes: ['/voice-transcription'],
    description: 'Voice transcription (docs/specs/backup-on-machine-voice.md) — which transcriber a voice note on THIS machine uses: a paid provider (Groq or OpenAI key), else the free on-machine whisper.cpp, which is also the fallback when the paid one fails. GET /voice-transcription answers fresh: active, paid, local (state missing / installed-unproven / proven / failed, what is missing, paths), the machine, and a plain summary. When a voice note arrives "transcription unavailable" or the person asks "can you hear voice notes?" → read it; if local is missing, offer to install it (free, the person only says yes). Off switch: voiceTranscription.local false.',
    build: ({ ctx }) => {
      const d = describeVoiceTranscription({ cachedOnly: true, explicit: configuredVoiceProvider(ctx.config) });
      return {
        configured: d.active !== null,
        active: d.active,
        localState: d.local?.state ?? 'off',
        summary: d.summary,
        endpoints: ['GET /voice-transcription'],
      };
    },
  },
  {
    key: 'ecosystemIdeas',
    prefixes: ['/ecosystem-ideas'],
    description: 'Ecosystem idea pipeline (docs/specs/ecosystem-idea-pipeline.md) — a weekly review of similar projects: each idea checked against our source and goals, ranked into bands. Advice only. 503 when dark or with no source roots.',
    build: () => ({
      configured: true,
      endpoints: ['GET /ecosystem-ideas', 'GET /ecosystem-ideas/:id/evidence', 'POST /ecosystem-ideas/tick', 'POST /ecosystem-ideas/plan', 'POST /ecosystem-ideas/commit', 'POST /ecosystem-ideas/projects/retry', 'POST /ecosystem-ideas/:id/adoption', 'POST /ecosystem-ideas/:id/outcome'],
    }),
  },
  {
    key: 'mobilePairing',
    prefixes: ['/mobile'],
    description: 'Mobile pairing links and device keys (docs/specs/mobile-pairing-link.md, docs/specs/mobile-device-keys.md) — a one-time instar.sh link adds this agent to the Instar app (iPhone or Android). The phone registers its own Secure Enclave key; the owner receives a 6-digit code privately in Telegram and types it into the app; only then does the phone become active. Phones never receive the API token or an operator session and may only make a fixed list of signed requests. POST /mobile/pairing-codes (Bearer) mints the link (optional topicId: one plain line is posted in that Telegram topic when the phone pairs or fails, and GET /mobile/devices lists pairingOutcomes; docs/specs/mobile-pairing-outcome-notice.md); public POST /mobile/pairing-codes/redeem registers the pending phone over the named tunnel; POST /mobile/device/confirm and GET /mobile/device are device-signed; GET /mobile/devices (?scope=pool) lists phones; POST /mobile/devices/:id/revoke revokes one. POST /mobile/chat/:topicId (device-signed only, docs/specs/mobile-operator-chat.md) delivers an app message into a topic through the same inbound path as the owner\'s Telegram message, idempotent by requestId; GET /telegram/topics/:topicId/messages?scope=pool reads that topic across machines. Push (docs/specs/mobile-push.md, docs/specs/mobile-android-app.md): POST /mobile/device/push registers a phone\'s token with provider apns (iPhone, the default when absent) or fcm (Android) and answers ready (whether this machine can send to that kind of phone now); hub posts notify iPhones directly through Apple and Android phones through Google\'s Firebase Cloud Messaging (no item text either way; the Android key is the vault entry fcm_service_account_json), GET /mobile/attention/:id gives the phone the title, POST /mobile/push/notify carries the trigger between machines, GET /mobile/push is the status (fcmConfigured, pausedReasons {apns, fcm}, fcmTrials, each device\'s provider), and POST /mobile/push/recheck (Bearer, {provider: "fcm"}) re-arms the Android pause check on every machine after the agent fixed the cause. Without a Telegram owner (docs/specs/mobile-native-conversations.md §4.4, with native conversations on), redeem answers {status: pending, approval: dashboard} and the code is shown only to a dashboard PIN session on GET /mobile/pairing-approvals (POST /mobile/pairing-approvals/:id/decline declines); the phone is recorded approvedVia dashboard-pin. Approve instead of a code (docs/specs/mobile-pairing-approve.md): the owner taps Approve on the private Telegram message (verified owner tap, private chat only), or POST /mobile/pairing-approvals/:id/approve from a dashboard PIN session (dashboard-path phones only), or an owner phone uses GET /mobile/pairing-requests and POST /mobile/pairing-requests/:id/challenge|approve|decline with Face ID (approvedVia owner-phone); redeem and GET /mobile/device tell the waiting phone confirmWith, fingerprint and expiresAt; the code still works; off switch mobilePairing.approve.enabled. Every agent reply in an app conversation also sends one push ("New reply", §4.7), Telegram or not. Dev-gated (mobilePairing.enabled, chat also mobilePairing.chat.enabled); 503 when dark. Native Schedule, Promises and Machines (docs/specs/mobile-native-ops-screens.md): GET /mobile/jobs, GET /mobile/commitments, GET /mobile/machines — read-only trimmed summaries of the console\'s Schedule, Promises and Machines pages for an owner phone (device-signed) or the bearer token; an MSP phone gets 403 owner-phone-required.',
    build: () => ({
      configured: true,
      endpoints: ['POST /mobile/performance', 'GET /mobile/performance', 'POST /mobile/pairing-codes', 'POST /mobile/pairing-codes/redeem', 'GET /mobile/pairing-codes/ping', 'GET /mobile/devices', 'GET /mobile/device', 'POST /mobile/device/confirm', 'POST /mobile/devices/:id/revoke', 'POST /mobile/chat/:topicId', 'POST /mobile/device/push', 'GET /mobile/attention/:id', 'POST /mobile/push/notify', 'GET /mobile/push', 'POST /mobile/push/recheck', 'GET /mobile/pairing-approvals', 'POST /mobile/pairing-approvals/:id/decline', 'POST /mobile/pairing-approvals/:id/approve', 'GET /mobile/pairing-requests', 'POST /mobile/pairing-requests/:id/challenge', 'POST /mobile/pairing-requests/:id/approve', 'POST /mobile/pairing-requests/:id/decline', 'GET /mobile/jobs', 'GET /mobile/commitments', 'GET /mobile/machines'],
    }),
  },
  {
    key: 'appConversations',
    prefixes: ['/app'],
    description: 'Native app conversations (docs/specs/mobile-native-conversations.md) — the Instar iPhone app starts, lists, reads and writes conversations stored by Instar itself, with no messaging service configured. Dashboard browsers (docs/specs/dashboard-conversations-browser-device.md): a browser set up through POST /mobile/browser-devices (Bearer + dashboard PIN session, approved like a new phone) is a device of its own on Work > Conversations; it may use only the conversation and media routes and revoke itself, GET /mobile/browser-devices/status reports its state, and 💻 marks a message an approved browser key of the owner signed in the dashboard (gate mobilePairing.browser.enabled). Device-signed: POST/GET /mobile/conversations, PATCH/DELETE /mobile/conversations/:key, POST /mobile/chat/app/:key (idempotent by requestId; persisted with its device-signature fields before dispatch), GET /mobile/chat/app/:key/messages (browse backwards) and /events (sync). Open session: GET /mobile/conversations/session?ref=<app:<uuid> | telegram:<topicId> | Slack conversationKey> (device-signed only, read-only) answers {active, sessionName, startedAt, framework, machineNickname, dashboardUrl, reason, ownerMachine}: the session driving that conversation on this machine and a dashboard link (<pairing origin>/dashboard?session=<name>, no token or PIN; the dashboard asks for its PIN), or active:false with a plain reason (no session yet, or the machine that runs it). Native session screen (docs/specs/mobile-native-session-screen.md): an OWNER phone may also GET /sessions/:name/output (pane text, credentials redacted) and POST /sessions/:name/input {text} (plain text only, durable replay record, logged without text in logs/mobile-session-input.jsonl) for sessions running on this machine; Bearer requests to the same paths are unchanged. A session spawned for an app conversation sees messages tagged [app:<id> "<title>" from <owner>] and answers with app-reply.sh, which posts to POST /app/session-reply (bind-token scoped; 409 not-owner unless this machine owns the conversation). Each app message is stored with the phone\'s signature and this machine\'s signed receipt; history rows (and a device\'s read of GET /telegram/topics/:topicId/messages, joined by eventId) carry originVerified: verified / redacted / failed / unknown / none, checked against the device-key ledger (machine-signed, append-only, never pruned) and the machine signing-key history. The conversation store and the ledger replicate to every machine. Dev-gated (mobilePairing.native.enabled); 503 when dark. Media (docs/specs/mobile-native-chat-media.md, mobilePairing.native.media.enabled): POST /mobile/media/uploads, PUT .../chunks/:index, GET /mobile/media/uploads/:id, GET /mobile/media/:sha256?ref= (ref is app:<uuid>, telegram:<topicId>, or the conversationKey a Slack history read returns, served only by the machine that lists that conversation), POST /mobile/media/purge; sessions see [image:…], [document:…], [video:…], [voice:…] paths, open earlier files with GET /app/media-path/:attachmentId (app-media-path), and reply with files through app-reply.sh --file. Media off: every refusal (media-off, and media-target-unsupported when files are the reason) carries action {kind: team-switch-on, setting: files, path: /mobile/team/switches/turn-on}, the owner\'s one Face ID tap that turns files on for every machine. Every machine copies every file an event it holds references, over the signed app-media-pull mesh verb, keeping a copy only when its SHA-256 matches; a download of a file still copying answers 202 fetching, a dispatch waits up to 60 s and otherwise says [file still copying: …] then [file now available: …], and /health?scope=pool → appMediaPool shows every machine (singleCopyBlobs, unrecoverableBlobs). A reply notification carries only the message id; the phone fetches GET /mobile/chat/app/:key/preview/:messageId (device, its notification read token, or the agent token) for the first 100 characters or a "sent a photo" phrase. Slack from the app (§4.9): where Slack is configured and mobilePairing.slackOwnerUserId is set, GET /mobile/conversations also lists Slack channels and threads (platform slack, id = the negative durable conversation id); GET /mobile/chat/slack/:conversationId/messages reads their history (slack-messages.jsonl, the in-memory ring and app-sent messages from the store, with originVerified) and POST /mobile/chat/slack/:conversationId sends as the operator through the Slack inbound dispatch, stored first with a v2 machine receipt that signs the canonical Slack key, then mirrored into the channel as "📱 <owner> (from the app): …". Owner id unset ⇒ 503 slack-owner-unset; no Slack ⇒ 503 slack-not-configured. Files from the app into Telegram and Slack (chat-media §4.9, media on): an upload may name telegram:<topicId> or a Slack conversationKey as its conversationRef, and POST /mobile/chat/:topicId and POST /mobile/chat/slack/:conversationId accept the same signed attachments as an app conversation; the message is stored as a media-message under telegram:<topicId> or the Slack key, the session receives the file lines with paths, and the mirror uploads the files (Telegram: sendPhoto/sendVideo/sendVoice/sendDocument or one sendMediaGroup through the origin outbox, a file above 50,000,000 bytes mirrored as "📱 <owner> sent <name> (too large for Telegram; open it in the app)"; Slack: the v2 file upload into the channel or thread). A failed mirror answers mirror: "failed" and never repeats the dispatch. Media off ⇒ 400 media-target-unsupported as before. Unread (docs/specs/mobile-unread-messages.md, mobilePairing.native.unread.enabled, true when absent): for a phone, every row of GET /mobile/conversations carries hasUnread, unreadCount (absent when unknown), unreadMore (the count is a floor, shown as "N+") and readUpTo ({atMs, id}); the page carries unreadTotal, unreadTotalMore and unreadBeyondPage. The phone reports what it read with POST /mobile/conversations/read {marks:[{ref, id, atMs, machine?}]} (1-50 marks, own 60/min bucket) → {results:[{ref, ok, readUpTo?, unreadCount?, unreadMore?, error?}]}; history reads carry readUpTo for the divider; a reply push carries aps.badge = the phone\'s app-conversation unread. Read markers (one per person per conversation, forward-only) and a per-person baseline replicate through the conversation-read-marker kind; GET /mobile/conversations/read-markers?cursor= (Bearer only) is the catch-up between my machines. My own Bearer reads carry no read fields (a ?reader= key is the pool forwarding). Telegram and Slack expose no per-user read state to a bot: the marker here is the source, and a person\'s own reply counts everything before it as read. Pinned messages (docs/specs/conversation-pinned-messages.md, mobilePairing.native.pins.enabled, true when absent): any number per conversation, newest pin first, kept as pin events in the conversation store (replicated): GET /mobile/chat/app/:key/pins, GET /mobile/chat/:topicId/pins, GET /mobile/chat/slack/:conversationId/pins?machine= → {conversationKey, pins:[{messageId, pinnedAt, pinnedBy:{name, role}, preview, source}]}; every history read also carries pins. Device-signed POST to the same paths {messageId, pinned, requestId[, machine]} → {ok, pinned, changed, mirror: done|failed|unavailable|not-applicable, mirrorDetail?, pins} (the same access as sending; Telegram only on the machine serving it, Slack only on the machine holding the conversation). A Telegram pin is also made in Telegram (pinChatMessage, quietly) and a pin made in Telegram is recorded here; an unpin inside Telegram and pins inside Slack are not seen. Conversation-list pins (docs/specs/conversation-list-pins.md, mobilePairing.native.listPins.enabled, true when absent): a person pins whole conversations to the top of their list, at most 50, per person (the unread reader identity), replicated through the conversation-list-pin kind; the first page of GET /mobile/conversations carries pinnedRefs [{ref, atMs}] and pinnedRows (full list rows, newest pin first); POST /mobile/conversations/pins {ref, pinned} → {ok, changed, pinned:[{ref, atMs}]} (device or browser; a Bearer call names ?reader=; 409 pin-limit, 404 unknown-conversation, 503 list-pins-off). Keyword search (docs/specs/conversation-search.md, mobilePairing.native.search.enabled, true when absent; off ⇒ 503 search-off): GET /mobile/conversations/search?q=<1-200 chars>&ref=<optional conversation ref>&mode=keyword|meaning&limit=<1-50>&scope=pool → {query, mode, ref, results:[{ref, platform, machine?, title, messageId, at, fromUser, snippet, marks:[{start, length}], rank}], partial, failedMachines, capped, unsearched}, only from conversations the caller can list. Meaning search (mobilePairing.native.search.meaning.enabled, true when absent): mode=meaning ranks by similarity from a machine-local message embedding index (the shared local all-MiniLM-L6-v2 model, filled in the background in small CPU-throttled batches, state/conversation-embeddings.db) and adds coverage (0-1, the fraction of this machine\'s messages indexed; the pool answer gives the lowest); no index or model ⇒ 503 meaning-unavailable {reason: off | no-index | model-failed | index-failed}.',
    build: () => ({
      configured: true,
      endpoints: ['POST /mobile/browser-devices', 'GET /mobile/browser-devices/status', 'POST /mobile/conversations', 'GET /mobile/conversations', 'GET /mobile/conversations/search', 'PATCH /mobile/conversations/:key', 'DELETE /mobile/conversations/:key', 'POST /mobile/chat/app/:key', 'GET /mobile/chat/app/:key/messages', 'GET /mobile/chat/app/:key/events', 'GET /mobile/chat/app/:key/preview/:messageId', 'GET /mobile/chat/slack/:conversationId/messages', 'POST /mobile/chat/slack/:conversationId', 'POST /mobile/conversations/read', 'GET /mobile/conversations/read-markers', 'POST /app/session-reply', 'POST /mobile/media/uploads', 'PUT /mobile/media/uploads/:uploadId/chunks/:index', 'GET /mobile/media/uploads/:uploadId', 'GET /mobile/media/:sha256', 'POST /mobile/media/purge', 'GET /app/media-path/:attachmentId'],
    }),
  },
  {
    key: 'conversationMedia',
    prefixes: ['/conversation-media'],
    description: 'Telegram files on the machine that runs the session (docs/specs/native-conversation-base.md §3c). A photo, file, video or voice note travels by attachment id in a structured media field, never as a path in text: every path tag a person types ([image:…], [document:…], [video:…], [voice:…], [file:…]) is made inert ([typed image:…]) on Telegram, the lifeline, Slack and iMessage. The serving machine builds the file lines itself: a private copy when the file is here, [file still copying: <name>] then [file now available: <path>] when it arrives, and after 5 minutes one line saying it has not arrived yet (the wait goes on). A session on a machine without the file can fetch it: GET /conversation-media/path?conversationKey=telegram:<topicId>&platformMessageId=<id> (or &attachmentId=<id>), Bearer plus X-Instar-Bind-Token, returns {path} or 404 not-on-this-machine with the reason. GET /conversation-media/status shows this machine\'s waiting files and the observed event lag. With native media off (mobilePairing.native.media.enabled) sessions are told the file is stored on another machine.',
    build: () => ({
      configured: true,
      endpoints: ['GET /conversation-media/path', 'GET /conversation-media/status'],
    }),
  },
  {
    key: 'attribution',
    prefixes: ['/attribution'],
    description: 'Attribution paper trail (docs/specs/attribution-paper-trail.md) — a statement credited to a person points at the logged message it came from, or says it has no source. Answers "who said this, and how did it change?". A write gate on notes, a nudge on sends, a ledger of every wording and a daily report that writes nothing to any note. Live on development agents, dark on the fleet (503). `record` refuses nothing; `enforce` is opt-in.',
    build: () => ({
      configured: true,
      endpoints: ['POST /attribution/check', 'GET /attribution/resolve', 'GET /attribution/find', 'GET /attribution/trace', 'GET /attribution/status', 'POST /attribution/audit'],
    }),
  },
  {
    key: 'overloadShed',
    prefixes: ['/overload-shed'],
    description: 'Overload shed (docs/specs/trustworthy-machine-load-and-mesh-floor.md Part D) — moves EXISTING conversations off a machine that has stayed overloaded: once this machine has refused new work for 3 minutes it proposes moving one Telegram conversation at a time to a healthy machine (live evidence under 2 min, verdict ok, room after reservations), through the ownership reconciler; pinned topics and topics with a live autonomous run stay. Breaker 2 moves/hour, 2 tries per topic per episode. GET /overload-shed reports enabled/dryRun, overloadedSince, isSource, liveMove, reservations, movesLastHour and counters (proposed, wouldMove, claimed, expired, breakerHeld). Dev-gated + dry-run first (monitoring.overloadShed); 503 when dark. When asked "why did my conversation move machines / why is this overloaded machine still holding work?" → read this, don\'t guess.',
    build: () => ({
      configured: true,
      endpoints: ['GET /overload-shed', 'POST /session-pool/rebalance-proof', 'POST /session-pool/rebalance-proof/probe', 'GET /session-pool/rebalance-proof/:runId'],
    }),
  },
  {
    key: 'machineMaintenance',
    prefixes: ['/machine-maintenance'],
    description: 'Machine self-maintenance (docs/specs/machine-self-maintenance.md), WATCH-ONLY: every night a paper drain records what a scheduled restart would have done on this machine, which of the closed delays and safety holds read true, and how long each kind of work took to reach its own yield point. It cannot restart anything or stop any work (canRestart:false, canStopWork:false). GET /machine-maintenance reports uptime, due, the next window, the host drain record, delays, safety holds, declared work kinds, lastRehearsal and the evidence gate, plus browserCare: the normal-Chrome browsers this agent opened (ledger) and which of them the 15-minute sweep finds finished and why it kept the rest (macOS only, null elsewhere; canClose says whether it asks them to quit or only notes). GET /machine-maintenance/lock-state is the honest lock reading: lockState unlocked/locked/screensaver-or-display-sleep/unknown/not-applicable with every input (session flag, password policy, lock shield, screensaver, display sleep) beside it; unknown means unknown, never locked. Part E wedge detection, DRY-RUN, rides the same status as `wedge` (null where not wired): the evidence families (F1 GUI path, F2 process table, F3 stuck dialog, F4 agent symptoms) sampled every 10 min (2 min while any is positive) on the host maintainer only, the candidate window (same two families positive at 3+ observations over 20 min; a negative resets; a gap over 6 min restarts), the judge\'s proposal (leave/gentle/restart-next-window/restart-now) recorded only with the rungs it WOULD run, forcedDueAt, and brakes; actuation not-built, canRestart false; unknown families stay unknown; audit logs/machine-maintenance.jsonl. Both take ?scope=pool: every online machine\'s state tagged with machineId/machineNickname, unreadable machines in pool.failed with a reason (offline, not-enabled, route-missing, peer-unreachable, ...), read-only (authority none). On for every agent (the wedge sampler, enrolment and Restart now stay on the development agent until the live proofs, so wedge is null on the fleet); 503 when the requested reader is unavailable, for example if machineMaintenance.enabled is false, this is a throwaway agent, or startup is incomplete. When asked "what would a nightly restart do here?", "is this machine due?", "is this machine wedged?", "is that Mac really locked?" or "which browsers did you leave open?" read this, never guess.',
    build: () => ({
      configured: true,
      endpoints: ['POST /machine-maintenance/remote-control', 'GET /machine-maintenance', 'GET /machine-maintenance/lock-state'],
    }),
  },
  {
    key: 'ownedRepos',
    prefixes: ['/repos'],
    description: 'Owned-repository registry (docs/specs/no-data-loss-on-machine-death.md increment 1), READ-ONLY: every repository this agent creates or works in on this machine (its home, repositories registered at birth through SafeGitExecutor init/clone, repositories sessions worked in, and a budgeted scan of the home, project-map roots and declared roots that asks git for untracked and ignored folders instead of walking the disk), with class (owned / candidate), remotes (host and account only, never a URL), single-copy work (commits and branches no off-machine remote has, with the oldest age) and uncommitted work. GET /repos is this machine; GET /repos?scope=pool reads every machine live (5 s), else from its replicated owned-repo records, else names it unknown. `defects` are the loud items: a repository with no remote, or unpushed work, older than the 24 h grace window (1 h when the disk is below its warn line), one per machine per kind; they reach the Needs-you list and the Repositories page (#/capacity/repos). Nothing here fetches, pushes or creates a remote (homing is increment 2). 503 when off (noDataLoss.repos.enabled, development-agent gated). When asked "is anything on this machine only here?", "do all my repositories have a remote?" or "what unpushed work is there?" read this, never guess.',
    build: () => ({
      configured: true,
      endpoints: ['GET /repos', 'GET /repos?scope=pool'],
    }),
  },
  {
    key: 'workAdmission',
    prefixes: ['/work-admission'],
    description: 'Overload admission (docs/specs/trustworthy-machine-load-and-mesh-floor.md Part C) — each machine protects its own resources: when its own multi-signal load verdict is saturated/impaired it CLOSES to new automatic work (scheduled jobs, helper sessions, placement of new conversations; the work waits and retries, nothing is dropped, running conversations keep going), reopens after 5 consecutive good samples, and keeps ONE host-wide recovery slot free so an operator session can always start. GET /work-admission reports enabled/dryRun/enforced, acceptingWork, lastVerdict, the recovery slot (cap/inUse) and counters (closes, reopens, refused, wouldRefuse, recoverySlotGrants). Dev-gated + dry-run first (monitoring.workAdmission): in dry-run it logs would-refuse and refuses nothing; 503 when dark. When asked "why didn\'t a job run / is this machine taking work?" → read this, don\'t guess.',
    build: () => ({
      configured: true,
      endpoints: ['GET /work-admission'],
    }),
  },
  {
    key: 'spawnLimiter',
    prefixes: ['/spawn-limiter'],
    description: 'Fork-bomb prevention — host-wide concurrent-LLM-subprocess cap (the SIMPLE design, docs/specs/forkbomb-prevention-simple.md). A SAFETY FLOOR that ships ON for every agent (never dark): a host-local counting semaphore bounds how many `claude -p`/`codex exec` subprocesses run AT ONCE across every compliant Instar process on the host (default 8), the chokepoint for the 2026-06-20 OOM fork-bomb. GET /spawn-limiter reports the live holder count, the cap, available slots, saturation, the live concurrent-poller count (P3 bounded ingress), and the acquire budget. Tune via intelligence.spawnCap.* or env (INSTAR_HOST_SPAWN_MAX / INSTAR_SPAWN_ACQUIRE_MS / INSTAR_SPAWN_WAITERS_MAX). When asked "are we capped against a fork-bomb?" / "how many LLM spawns are running right now?" → read this.',
    build: () => ({
      configured: true,
      endpoints: ['GET /spawn-limiter'],
    }),
  },
  {
    key: 'selfActionGovernor',
    prefixes: ['/self-action-governor'],
    description: 'Unified self-action backpressure — the SelfActionGovernor (docs/specs/unified-self-action-backpressure.md, Increment B). ONE in-process admission chokepoint every registered self-triggered action (reaper age-kill, external-hog kill, proactive account-swap, beacon notify/liveness) rides via admit(), keyed on a controller id: per-target + census-scaled total count ceilings, rate buckets, P19 brakes, a bounded coalescing queue, durable admission state that survives restarts (a crash/bounce never refills a runaway loop\'s count budget), and an ALWAYS-ALLOW audited principal lane (a human action always wins). Ships OBSERVE-ONLY on every class (records would-deny verdicts, blocks nothing); the per-class enforce flip is the operator\'s later FD8 action. GET /self-action-governor is a lock-free scrubbed read of per-class mode/counters/deciding-sub-mechanism aggregates (`?scope=pool` merges pool-shared class counters across machines). Kill switch: intelligence.selfActionGovernor.emergencyDisable (read live; the flip itself is audited + surfaced). When asked "why did my respawn get held / my swap get queued / my notify get folded?" → read this route\'s per-class reasons.',
    build: ({ ctx }) => ({
      configured: !!ctx.selfActionGovernor,
      endpoints: ['GET /self-action-governor'],
    }),
  },
  {
    key: 'testRunnerLimiter',
    prefixes: ['/test-runner-limiter'],
    description: 'Test-Runner Concurrency Bound — the spawn cap\'s sibling for vitest roots (docs/specs/test-runner-concurrency-bound.md). A per-machine ticket counter bounds how many test SUITES run at once across every actor on the host (full suites one-at-a-time by default; small targeted runs get a roomier ≤6-slot lane, each clamped to ≤4 workers) — the structural answer to the 2026-07-02 test-storm load-stall kill cascade. Uses the host-resolved posture (dry-run or enforcing); GET reports the current mode. GET /test-runner-limiter reports cap/targetedCap/posture/ttlSignalArmed/mergeGatePriority.active, suiteWaiters (waiting full suites, next first — an ordinary suite that has waited 15 min goes ahead of merge-gate work), live holders per lane, per-lane saturation, admitted-open (lock-wedge) runs, the recent event tail, and a skip-reason histogram — cap + posture resolve through the SAME resolvers the chokepoint uses (env → host tuning file → code default), never from config (no-lie constraint). POST /test-runner-limiter/prune is the recovery lever: forces a full reclaim pass (dead/reused-pid + TTL-expired holders) instead of hand-editing the holders JSON. When asked "why is my test run waiting?" / "did the limiter block something?" / a git push rejected that might be CONTENTION not red tests → read the GET route first. Kill switch: env INSTAR_HOST_TEST_SEMAPHORE=off (config intelligence.testRunnerCap is NOT the chokepoint lever).',
    build: () => ({
      configured: true,
      endpoints: ['GET /test-runner-limiter', 'POST /test-runner-limiter/prune'],
    }),
  },
  {
    key: 'multiMachinePool',
    prefixes: ['/pool', '/machines'],
    description: 'Multi-Machine Session Pool status — which machine holds the router + every machine\'s nickname, hardware, online status, load, and clock-skew. Backs the Machines dashboard tab and "where is this running?" / "move this to <nickname>". Single-machine until >1 paired. When multiMachine.messageSessionGeneration.enabled is explicitly true, named cross-machine messages use POST /api/messages/session-generation (signed machine authentication) to bind the exact recipient before message creation.',
    build: ({ ctx }) => ({
      configured: !!ctx.machinePoolRegistry,
      sessionGenerationBinding: ctx.messageRouter?.isGenerationBindingEnabled() ?? false,
      endpoints: ['GET /pool', 'PATCH /pool/machines/:id', 'GET /machines/ssh-health', 'POST /api/messages/session-generation'],
    }),
  },
  {
    key: 'machineIdentityRecovery',
    prefixes: ['/identity-recovery', '/identity-changes'],
    description: 'Machine identity continuity after local key loss: keychain-escrowed recovery roots, bounded challenge/claim re-announcement, corroboration and quarantine, sticky revocation, non-authoritative endpoint telemetry, and an attributable identity-change ledger. First root establishment is pairing-code-only; later operator fanout requires a pinned recovery-root grant. Registry First: read GET /identity-recovery and GET /identity-changes before explaining a peer authentication failure or signing-key change.',
    build: ({ ctx }) => ({
      configured: !!ctx.identityStore && !!ctx.identityReannounce,
      endpoints: [
        'GET /identity-recovery',
        'GET /identity-changes',
        'GET /identity-recovery/waiting-machines',
        'POST /identity-recovery/waiting-machines/:machineId',
        'POST /identity-recovery/quarantines/:id/approve',
        'POST /identity-recovery/quarantines/:id/deny',
        'POST /identity-recovery/rotations/:machineId/:epoch/ack',
      ],
    }),
  },
  {
    key: 'singleMachineFailoverGap',
    // The route lives under the already-claimed '/pool' top-level prefix (owned
    // by the multiMachinePool entry), so this dedicated awareness entry claims
    // NO new top-level prefix — it surfaces GET /pool/failover-gap via endpoints
    // instead (mirrors the other /pool/* sub-feature entries + the empty-prefix
    // precedent). Claiming '/pool/failover-gap' trips capabilities-discoverability:
    // that test extracts TOP-LEVEL prefixes, so 'pool/failover-gap' is a dead entry.
    prefixes: [],
    description: 'Can another machine take over? Read on the leading machine: every other machine with ready yes / no / unknown and the reason (it may not lead, has no Telegram key, no record of the owner, no usable AI account, is offline). No ready one for fifteen minutes → ONE line to the owner, closed by itself. Dev-gated dark on the fleet (503 when off); signal-only.',
    build: ({ ctx }) => ({
      configured: !!(ctx.getSingleMachineFailoverGap?.() ?? null),
      endpoints: ['GET /pool/failover-gap'],
    }),
  },
  {
    key: 'missingLoginSession',
    // The route lives under the already-claimed '/pool' top-level prefix (owned
    // by the multiMachinePool entry), so this dedicated awareness entry claims
    // NO new top-level prefix — it surfaces GET /pool/missing-login via endpoints
    // instead (mirrors the other /pool/* sub-feature entries + the empty-prefix
    // precedent). Claiming '/pool/missing-login' trips capabilities-discoverability:
    // that test extracts TOP-LEVEL prefixes, so 'pool/missing-login' is a dead entry.
    prefixes: [],
    description: 'Missing-login-session detector — status snapshot for the "a live session is running on an account whose local login has gone missing" guard (drift under a live session → ONE deduped HIGH attention item). Dev-gated dark on the fleet (503 when off); signal-only.',
    build: ({ ctx }) => ({
      configured: !!(ctx.getMissingLoginSession?.() ?? null),
      endpoints: ['GET /pool/missing-login'],
    }),
  },
  {
    key: 'mobileConversationTree',
    // Under the '/mobile' prefix the mobilePairing entry already claims, so no new top-level prefix.
    prefixes: [],
    description: 'The phone tree of Conversations (docs/specs/work-front-doors.md stage 2; conversation-effort-hierarchy-v3 §7.4): GET /mobile/conversation-graph/tree (owner phone, device-signed) returns the owner\'s root groups with their conversations and nested groups in one read: each node has ref, routeRef (for GET /mobile/conversation-graph/nodes/:ref), title, kind, role (effort, front-door, worker), source (platform and conversation id, to open its history), frontDoor, visibleChildCount, children and childrenComplete (false when cut at 4 levels, 20 children a node or 400 nodes a response: open the node for the rest), proposed card conversations, and project {title, conversationKey} when the group holds a project the Chief of Staff tracks (projects: known|unknown says whether projects could be read). The Chief of Staff conversation comes first as root; nextCursor pages more root groups. Owner only, like the other hierarchy reads: a member or guest phone gets 403 hierarchy-owner-only and keeps the flat GET /mobile/conversations list; 503 conversation-graph-off while Conversations is off or not ready.',
    build: () => ({ configured: true, endpoints: ['GET /mobile/conversation-graph/tree (owner phone)', 'GET /mobile/conversation-graph/roots (owner phone)', 'GET /mobile/conversation-graph/nodes/:ref (owner phone)'] }),
  },
  {
    key: 'mobileCapacityScreens',
    // The routes live under the '/mobile' prefix already claimed by the mobilePairing entry, so this
    // awareness entry claims no new top-level prefix (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Accounts, What thinking costs and Resource usage screens for the Instar iPhone app (docs/specs/mobile-native-capacity-screens.md): GET /mobile/accounts (subscription accounts across the machines that answer: signed in or needing sign-in per machine, opaque machine grouping keys for present slots, usage windows with reset times), GET /mobile/spend?window=today|week|month (recorded pay-per-use cost across machines with its basis, this machine\'s paid-route limits, conversation token totals), GET /mobile/resources (CPU and memory for the agent, its server and sessions on this machine). Read-only trimmed summaries for an owner phone (device-signed, ownerOnly) or the bearer token; an MSP phone gets 403 owner-phone-required. POST /mobile/accounts/sign-in/start {accountId, machineId, challenge, presenceSig} starts a fresh sign-in for one account on one machine with a Face ID presence signature in place of the dashboard PIN (owner phone only; challenge action account-sign-in, target <accountId>@<machineId>; docs/specs/account-sign-in-face-id.md); it runs start-cell\'s own core and answers the same body. POST /mobile/accounts/add {provider: claude|codex, nickname?, email, challenge, presenceSig} (challenge action account-add, target the kind) adds a Claude or Codex account and starts its sign-in on this machine, answering start-cell\'s body; the account joins the pool only when the sign-in completes with that email, and no credential is ever accepted (docs/specs/account-add-face-id.md).',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/accounts', 'GET /mobile/spend', 'GET /mobile/resources', 'POST /mobile/accounts/sign-in/start', 'POST /mobile/accounts/add'],
    }),
  },
  {
    key: 'unifiedUsageLedger',
    prefixes: ['/usage'],
    description: 'Unified usage ledger (docs/specs/unified-usage-ledger.md) — one record of this agent\'s own token use per model request (Claude Code transcripts, Codex rollouts, every funnel one-shot; the same work seen twice is counted once), attributed to machine, engine, model, topic, job, run and feature, with list-equivalent API cost priced on read at the published price in force that UTC day (unpriced tokens shown as unpriced, never $0). Registry First: "where are my tokens going / what would this have cost at API prices / which topic or job costs most?" → GET /usage/summary (agent totals + per machine; not-reached and warming machines named), /usage/tree (agent → machine → engine/model → topic/job/feature → session), /usage/series (over time, split by model, framework or machine), /usage/top?dim=topic|job|session|feature, /usage/coverage (what is and is not measured: roots, unattributed/unpriced/null-token shares, dedupe pairs, snapshot, peer pulls). GET /usage/events?session= reads one session\'s raw rows on the machine that holds them. A standby proxies to the lease holder; GET /usage/rollup is the machine-to-machine replication page. GET /mobile/usage is the owner phone\'s trimmed view. Dev-gated (usage.ledger.enabled): 503 usage-ledger-off when dark. The older /tokens/* routes are unchanged. GET /usage/fleet/status indicates whether the owner-only cross-agent view is enabled. GET /usage/fleet requires a dashboard operator session and aggregates configured agent pools. It is off by default.',
    build: () => ({
      configured: true,
      endpoints: ['GET /usage/fleet/status', 'GET /usage/fleet', 'GET /usage/summary', 'GET /usage/tree', 'GET /usage/series', 'GET /usage/top', 'GET /usage/coverage', 'GET /usage/events', 'GET /usage/rollup', 'GET /mobile/usage'],
    }),
  },
  {
    key: 'usageServedAccount',
    // Under the '/usage' prefix already claimed by unifiedUsageLedger.
    prefixes: [],
    description: 'Spend by served account (docs/specs/quota-pacing-spend-by-account.md, quota pacing step 3) — each usage-ledger row records the account that ACTUALLY served it: the transcript folder (config home) gives the slot, and the credential ledger (verified before the row) or the recorded identity checks (at the row\'s time) give the login, each row carrying its basis; the session\'s tag is kept beside it. Registry First: "which account did this week\'s work come from / which sessions ran on a different account than they were tagged with / how much work is 1% of an account\'s week?" → GET /usage/accounts (spend per login pool-wide, unidentified spend apart), GET /usage/account-mismatches?limit=&cursor= (tagged vs served, paged, confirmed vs unconfirmed), GET /usage/accounts/size?account= (cost per point over closed cycles: a workload-dependent lower bound, or cannot-tell with the reason). Read-only; bearer only. Dev-gated (usage.ledger.servedAccount): 503 served-account-off when dark.',
    build: () => ({
      configured: true,
      endpoints: ['GET /usage/accounts', 'GET /usage/accounts/size', 'GET /usage/accounts/spend', 'GET /usage/account-mismatches'],
    }),
  },
  {
    key: 'mobilePlansPeopleScreens',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Plans, What I\'ve learned about you and Other agents screens for the Instar iPhone app (docs/specs/mobile-native-plans-people.md): GET /mobile/plans (projects and initiatives across the machines that answer: what needs the owner, what is moving, idle or finished), GET /mobile/learned (the learned preferences and the scrubbed corrections still being watched), GET /mobile/agents (other agents by claimed name with pairing state and delivery health, plus this machine\'s channel registry verdicts). Read-only trimmed summaries for an owner phone (device-signed, ownerOnly) or the bearer token; an MSP phone gets 403 owner-phone-required.',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/plans', 'GET /mobile/learned', 'GET /mobile/agents'],
    }),
  },
  {
    key: 'mobilePhonesMessagesScreens',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Messages to you and Insights screens for the Instar iPhone app (docs/specs/mobile-native-phones-messages.md): GET /mobile/messages (whether replies are held and why, grouped by conversation with fixed reason words, expired and unconfirmed sends, recording readiness, across the machines that answer) and GET /mobile/insights (each insight page\'s headline, lines and numbers, read cached-only so no model call is started). Read-only trimmed summaries for an owner phone (device-signed, ownerOnly) or the bearer token; ?scope=local answers this machine only. An active owner phone may also remove another phone on its machine through POST /mobile/devices/:id/revoke.',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/messages', 'GET /mobile/insights'],
    }),
  },
  {
    key: 'mobileSecretsScreen',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Passwords & keys screen for the Instar iPhone app (docs/specs/mobile-native-secrets.md): GET /mobile/secrets (what\'s waiting on each machine that answers, this machine\'s key names, vault and sync state; names only, never a value, length, token or Secret Drop link; owner phone or bearer).',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/secrets'],
    }),
  },
  {
    key: 'mobileSessionControls',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'The Instar iPhone app\'s session screen controls (docs/specs/mobile-native-session-controls.md): GET /mobile/sessions/controls (machine, door, model and why each can or cannot change), GET /mobile/sessions/new-options, GET /mobile/sessions/history (secrets removed), POST /sessions/:name/key (the keys tray and Stop) and POST /sessions/:name/attachments for owner phones; POST /mobile/sessions/door/:topic, /move/:topic, /close/:id, /new and /default, each with Face ID over a single-use challenge behind mobilePairing.permissionActions. Every control runs the dashboard\'s own route, so its rules stay in force. Sessions on another machine go through the machine the phone reached (pool-token /mobile/sessions/relay/:name/* routes), and typing obeys that machine\'s dashboard.poolStream.allowRemoteInput. Engine and model switching works for every conversation (docs/specs/session-swap-any-conversation.md): the door route takes a conversation reference (telegram:N, app:<key>, slack:<team>:<channel>[:<thread>], or a bare topic id), GET /sessions rows carry conversationRef, and /topic-profile/:key accepts app:<key>; moving machines is still Telegram-only, and a Slack conversation stays with the machine that holds the Slack connection (POST /pool/transfer refuses it, 409 slack-stays-with-connection).',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/sessions/controls', 'GET /mobile/sessions/new-options', 'GET /mobile/sessions/history', 'POST /sessions/:name/key', 'POST /sessions/:name/attachments', 'POST /mobile/sessions/door/:conversation', 'POST /mobile/sessions/move/:conversation', 'POST /mobile/sessions/bring-back/:conversation', 'POST /mobile/sessions/close/:id', 'POST /mobile/sessions/new', 'POST /mobile/sessions/default'],
    }),
  },
  {
    key: 'mobileSecretsWrites',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Ask for a password or key and cancel a request from the Instar iPhone app (docs/specs/mobile-native-secrets-writes.md): POST /mobile/secrets/requests and POST /mobile/secrets/requests/<key>/cancel. Owner phone only, each confirmed with Face ID over a single-use challenge, behind mobilePairing.permissionActions. The phone never receives the token or the Secret Drop link; the link is collected in the console.',
    build: () => ({
      configured: true,
      endpoints: ['POST /mobile/secrets/requests', 'POST /mobile/secrets/requests/:key/cancel'],
    }),
  },
  {
    key: 'mobileOwnerPresence',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Remote Desktop with Face ID and the Dashboard PIN page for the owner\'s phone (docs/specs/mobile-owner-presence-pin.md): POST /mobile/desktop-unlock/challenge and POST /mobile/desktop-unlock mint a desktop-only, phone-bound 15-minute session after a fresh presence-key (Face ID / passcode) signature; POST /mobile/dashboard-pin/challenge and POST /mobile/dashboard-pin/reveal show the dashboard PIN this machine compares against and tell the owner privately. Owner phone only; the bearer is refused. mobilePairing.ownerPresence.enabled: omitted, Remote Desktop is on for development agents and the PIN page wherever phone pairing is on; false turns both off.',
    build: () => ({
      configured: true,
      endpoints: ['POST /mobile/desktop-unlock/challenge', 'POST /mobile/desktop-unlock', 'POST /mobile/dashboard-pin/challenge', 'POST /mobile/dashboard-pin/reveal'],
    }),
  },
  {
    key: 'mobilePermissionsScreens',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Permission slips and What I\'m allowed to do screens for the Instar iPhone app (docs/specs/mobile-native-permissions.md): GET /mobile/permissions/slips (waiting authorization requests and active slips, across the machines that answer) and GET /mobile/permissions/features (feature switches, this machine\'s plus other machines read-only) for an owner phone or the bearer token. The owner phone alone may approve or decline a waiting request held on this machine and switch a feature, each with a fresh presence-key (Face ID / passcode) signature over a single-use challenge bound to the exact action: POST /mobile/permissions/challenge, /mobile/permissions/requests/:id/approve, /mobile/permissions/requests/:id/decline, /mobile/permissions/features/:id. The bearer is refused on every write. Writes are dev-gated (mobilePairing.permissionActions.enabled).',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/permissions/slips', 'GET /mobile/permissions/features', 'POST /mobile/permissions/challenge', 'POST /mobile/permissions/requests/:id/approve', 'POST /mobile/permissions/requests/:id/decline', 'POST /mobile/permissions/features/:id'],
    }),
  },
  {
    key: 'mobileTrustApproval',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Approving a trust raise from the Instar app (docs/specs/app-trust-approval.md), for a person with no Telegram or Slack owner chat. A paired device records a withdrawable acceptance once (the first one only for the device the Mac app paired on the agent\'s computer; a later one needs an approval from an accepted device; the Mac app replaces its own key locally). Then POST /trust/requests with no chat sends the request to the accepted devices (status sent, via device) instead of no-approver, and the person approves it on the device with a presence signature (Face ID / Touch ID) over a single-use challenge. Each approval counts once, for the exact proposal hash, and is refused after withdrawal or a key change. GET /trust/requests shows result applied / not-applied / unknown and how it was approved; POST /trust/acceptance/withdraw {adapter:"device"} turns device approvals off. The bearer token and the dashboard PIN can never approve or record an acceptance.',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/trust/requests', 'POST /mobile/trust/requests/:id/approve', 'POST /mobile/trust/requests/:id/decline', 'POST /mobile/trust/device-acceptance', 'POST /mobile/trust/device-acceptance/withdraw'],
    }),
  },
  {
    key: 'mobileProposalsInsideScreens',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Proposals and How I\'m doing inside screens for the Instar iPhone app (docs/specs/mobile-native-proposals-inside.md): GET /mobile/proposals (proposed fixes waiting, across the machines that answer; dismissing stays in the console) and GET /mobile/inside (recent records, repeating problems, checks on my own claims and correction reviews, for each machine that answers). Read-only; an owner phone or the bearer token.',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/proposals', 'GET /mobile/inside'],
    }),
  },
  {
    key: 'mobileConsolePagesScreens',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'Native Ideas, Pace, Development, Maturation and Files screens for the Instar iPhone app (docs/specs/mobile-native-console-pages.md): read-only, owner phone or bearer, each built from the console route it mirrors.',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/ideas', 'GET /mobile/pace', 'GET /mobile/development', 'GET /mobile/maturation', 'GET /mobile/files', 'GET /mobile/files/read'],
    }),
  },
  {
    key: 'mobileHealthIssues',
    // Under the '/mobile' prefix already claimed by mobilePairing (the empty-prefix precedent above).
    prefixes: [],
    description: 'What a degraded /health means for the person (docs/specs/mobile-health-issues.md): each reason sorted into user-affecting, internal or unclassified from a declared table, with plain words and a next step, and the quick actions on each one (docs/specs/health-quick-actions.md): hide for a while, hide from me, or ignore completely, undoable from the Hidden list. Owner phone or bearer. /health keeps its shape; only an ignored problem stops counting in it.',
    build: () => ({
      configured: true,
      endpoints: ['GET /mobile/health-issues', 'POST /mobile/health-issues/choices', 'POST /mobile/health-issues/choices/undo', 'POST /mobile/attention/:id/choice'],
    }),
  },
  {
    key: 'releaseReadiness',
    prefixes: ['/release-readiness'],
    description: 'Release-readiness watchdog (instar-dev / maintainer environments). Surfaces a stalled release as one deduped, age-escalating Attention item. Null on installs with no analyzable instar repo.',
    build: ({ ctx }) => ({
      configured: !!ctx.releaseReadinessSentinel,
      endpoints: [
        'GET /release-readiness',
        'POST /release-readiness/tick',
        'POST /release-readiness/rollback',
        'POST /release-readiness/enable',
      ],
    }),
  },
  {
    key: 'greenPrAutoMerge',
    prefixes: ['/green-pr-automerge'],
    description: 'Green-PR auto-merge watcher (green-pr-automerge-enforcement + mergerunner-auto-arm-handoff) — lands a green, mergeable, non-held PR this agent authored, surviving session death (Phase 7 becomes machinery). Default mergeStrategy:auto ARMS GitHub native auto-merge and hands the wait off to GitHub (confirmed on a later reconciliation tick); mergeStrategy:admin is the legacy synchronous poll+merge. On by default for every agent but merges only on the single development agent (Echo) armed with expectedGhLogin, repo-gated, until a scoped GitHub App credential exists; a merge at a head it did not arm sets a rollback stop by itself. Rollback kill-switch (holds on the machine that set it) (Bearer) that ALSO --disable-autos in-flight armed merges; PIN-gated re-arm + pool-disarm; an agent-class stop (claimed when pulled) is released by the agent through POST /release once a PR citing its marker is in the running release, while any other stop stays PIN-only; conversational-hold assist (a HOLD also disables an armed PR — a label alone does NOT). GET reports armedCount + armed[]. Null on installs with no analyzable instar repo + safe-merge, or when disabled.',
    build: ({ ctx }) => ({
      configured: !!ctx.greenPrAutoMerger,
      endpoints: [
        'GET /green-pr-automerge',
        'POST /green-pr-automerge/tick',
        'POST /green-pr-automerge/rollback',
        'POST /green-pr-automerge/enable',
        'POST /green-pr-automerge/release',
        'POST /green-pr-automerge/hold',
        'POST /green-pr-automerge/pool-disarm',
      ],
    }),
  },
  {
    key: 'parallelWork',
    prefixes: ['/parallel-work'],
    description: 'Parallel-Work Awareness — a cross-topic read index over the Topic-Intent layer PLUS action-derived activity notes (CMT-810): every topic, its current focus, high-specificity tags, its lastAction (the concrete action it last claimed or asked the operator to approve — written automatically by the action-claim observer the moment the turn finishes), and whether a session is live on it. Lets the agent see what all its hands are doing across topics/sessions before advising the operator (the overlap-councilor read surface; the proactive ParallelWorkSentinel is Phase B, dev-gated, with a verifiable runtime at /parallel-work/sentinel). Signal-only; never gates.',
    build: ({ ctx }) => ({
      configured: !!ctx.parallelActivityIndex,
      actionNotes: !!ctx.topicActionNotes,
      sentinelConstructed: !!ctx.parallelWorkSentinel,
      endpoints: ['GET /parallel-work/activities', 'GET /parallel-work/sentinel'],
    }),
  },
  {
    key: 'workQueue',
    prefixes: ['/work-queue'],
    description: 'Unified work-intake registry — deterministic ranked read of active work; dev-agent gated while fleet rollout is dark.',
    build: ({ ctx }) => ({ configured: !!ctx.workQueue, endpoints: ['GET /work-queue', 'POST /work-queue/rescore'] }),
  },
  {
    key: 'autonomousHeartbeat',
    prefixes: ['/autonomous-heartbeat'],
    description: 'Says once in a conversation that its autonomous run has stopped, when its session ended and no restart brought it back. Nothing is sent while the run works. Read-only status; monitoring.autonomousHeartbeat.enabled false turns it off, dryRun true only logs.',
    build: ({ ctx }) => ({
      enabled: ctx.config.monitoring?.autonomousHeartbeat?.enabled !== false,
      endpoints: ['GET /autonomous-heartbeat'],
    }),
  },
  {
    key: 'goalRealignment',
    prefixes: ['/goal-realignment'],
    description: 'Periodic Goal Re-Alignment Phase 1 ("see it") — sender-verified operator messages flow through a deterministic candidate inbox and checkpointed extraction outbox into an append-only durable priority ledger. A cadence-shaped, content-addressed reflector compares active-run focus with the durable digest and logs evidence-linked aligned/drifting/diverged/indeterminate verdicts. Dry-run only: no injection, attention, blocking, planner write, or state-file mutation. GET /goal-realignment exposes the ledger, aging candidates, counters, and last verdict; dev-gated dark on the fleet.',
    build: ({ ctx }) => ({
      enabled: resolveDevAgentGate(ctx.config.monitoring?.goalRealignment?.enabled, ctx.config),
      endpoints: ['GET /goal-realignment'],
    }),
  },
  {
    key: 'growthAnalyst',
    prefixes: ['/growth'],
    description: 'Growth & Milestone Analyst — composes InitiativeTracker rollout stages + staleness, ApprovalLedger approve-vs-change, and CorrectionLedger recurrence into one digest with explicit notify-rules (R1 promotion-ready, R2 incubation-expired-unproven, R3 initiative-stalling, R4 spec-pattern, R5 correction-pattern). A TIGHT incubation window whose expiry is itself the trigger, so a feature is never silently left behind; promotion requires real proof-of-life, never elapsed time alone. Ships dark (monitoring.growthAnalyst.enabled) and is compute + read-only — no Telegram sending in this slice. Null/503 when disabled.',
    build: ({ ctx }) => ({
      configured: !!ctx.growthMilestoneAnalyst,
      endpoints: [
        'GET /growth/digest',
        'GET /growth/findings',
        'GET /growth/status',
        'POST /growth/tick',
      ],
    }),
  },
  {
    key: 'blockerLedger',
    prefixes: ['/blockers'],
    description: 'Blocker Ledger — the resolution-workflow + memory layer completing Principle 1 ("almost every blocker is a false blocker — work it through"). Turns a detected blocker into a gated pipeline (candidate → authority-checked → access-requested → dry-run → live-run → resolved | true-blocker) with structural evidence-of-work at every terminal so it cannot be gamed into deferral-laundering. `resolved` requires a confined, id-referencing playbook + a successful live-run; `true-blocker` requires a closed-taxonomy reason + a recorded failed self-fetch/dry-run + a post-attempt access-request + a Tier-1 B17 LLM-authority PASS, and is stored as a decaying hypothesis re-tested on a cadence. Signal-only: it records/structures and never blocks a message (B16/B17 keep that authority); the one judgment (the true-blocker settle) routes through the B17 authority. Ships dark (monitoring.blockerLedger.enabled) → null/503 when disabled.',
    build: ({ ctx }) => ({
      configured: !!ctx.blockerLedger,
      endpoints: [
        'GET /blockers',
        'GET /blockers/:id',
        'POST /blockers',
        'POST /blockers/:id/advance',
        'POST /blockers/:id/settle',
      ],
    }),
  },
  {
    key: 'agentReadiness',
    prefixes: ['/agent-readiness'],
    description: 'Agent-Readiness Scoring (EXO 3.0 task-decomposition matrix) — score a task or workflow on its coordination-vs-judgment ratio to decide whether it is a good agent candidate. Coordination work (routing, approvals, scheduling, status-tracking) is agent-ready; judgment work (ambiguity, exceptions, relationships) stays human. Deterministic + advisory — answers a question, never gates.',
    build: () => ({
      configured: true, // pure scorer behind a dynamic import — no ctx dependency
      endpoints: ['POST /agent-readiness/score'],
    }),
  },
  {
    key: 'agentPassport',
    prefixes: ['/passport'],
    description: 'Agent Digital Passport (EXO 3.0) — the agent\'s identity (name + routing fingerprint), trust level, and ORG-INTENT constraints packaged into one portable passport, plus a deterministic peer compliance check ("is this action permitted for this passport?"). Advisory — the caller decides; never gates.',
    build: () => ({
      configured: true, // built from identity/trust/intent already on ctx paths — no hard ctx dependency
      endpoints: ['GET /passport', 'POST /passport/verify'],
    }),
  },
  {
    key: 'apprenticeshipProgram',
    prefixes: ['/apprenticeship'],
    description: 'Apprenticeship Program — instance registry, evidence-backed independence ladder, and lifecycle gates for onboarding agent frameworks. Each onboarding is a tracked instance (overseer / mentor / mentee). Ladder transitions are adjacent, require evidence, and retain append-only history. Gate and ladder verdicts are audited to logs/apprenticeship-decisions.jsonl.',
    build: ({ ctx }) => ({
      configured: !!ctx.apprenticeshipProgram || !!ctx.apprenticeshipCycleStore,
      endpoints: [
        'GET /apprenticeship/instances',
        'GET /apprenticeship/instances/:id',
        'GET /apprenticeship/instances/:id/role-coverage',
        'GET /apprenticeship/cycles',
        'GET /apprenticeship/cycles/overdue',
        'GET /apprenticeship/cycles/integrity',
        'GET /apprenticeship/cycles/:id',
        'POST /apprenticeship/instances',
        'POST /apprenticeship/instances/:id/transition',
        'POST /apprenticeship/instances/:id/rung-transition',
        'POST /apprenticeship/instances/:id/can-start',
        'POST /apprenticeship/instances/:id/can-complete',
        'POST /apprenticeship/instances/:id/matrix-acceptance/enumerate',
        'POST /apprenticeship/instances/:id/matrix-acceptance',
        'POST /apprenticeship/cycles',
        'POST /apprenticeship/cycles/:id/close',
      ],
    }),
  },
  {
    key: 'telegram',
    prefixes: ['/telegram'],
    description: 'Telegram messaging adapter (bidirectional)',
    build: ({ ctx, scripts }) => {
      const hasTelegramConfig = ctx.config.messaging.some(
        (m) => m.type === 'telegram' && m.enabled,
      );
      const hasTelegramReplyScript = scripts.includes('telegram-reply.sh');
      return {
        configured: hasTelegramConfig,
        replyScript: hasTelegramReplyScript,
        adapter: !!ctx.telegram,
        bidirectional:
          hasTelegramConfig && hasTelegramReplyScript && !!ctx.telegram,
      };
    },
  },
  {
    key: 'imessage',
    prefixes: ['/imessage'],
    description: 'iMessage adapter + AppleScript send pipeline',
    build: ({ ctx }) => {
      const hasIMessageConfig =
        ctx.config.messaging?.some((m) => m.type === 'imessage' && m.enabled) ??
        false;
      return {
        configured: hasIMessageConfig,
        adapter: !!ctx.imessage,
        connected: ctx.imessage?.getConnectionInfo().state === 'connected',
        endpoints: ctx.imessage
          ? [
              'GET /imessage/status',
              'POST /imessage/validate-send/:recipient — validate + get send token (Layer 3)',
              'POST /imessage/reply/:recipient — confirm delivery with token (called by imessage-reply.sh)',
              'GET /imessage/chats',
              'GET /imessage/chats/:chatId/history',
              'GET /imessage/search?q=...',
              'GET /imessage/log-stats',
            ]
          : [],
      };
    },
  },
  {
    key: 'scheduler',
    prefixes: ['/jobs'],
    description: 'Cron-based job scheduler. On Schedule the owner can run, enable or disable a job on a paired machine with POST /jobs/:slug/remote-action (machineId and action).',
    build: ({ ctx }) => {
      let jobCount = 0;
      let jobSlugs: string[] = [];
      if (ctx.scheduler) {
        const jobs = ctx.scheduler.getJobs();
        jobCount = jobs.length;
        jobSlugs = jobs.map((j) => j.slug);
      }
      return {
        enabled: ctx.config.scheduler.enabled,
        jobCount,
        jobSlugs,
      };
    },
  },
  {
    key: 'relationships',
    prefixes: ['/relationships'],
    description: 'Relationship registry — context for personalized interactions',
    build: ({ ctx }) => {
      const relationshipsDir = ctx.config.relationships?.relationshipsDir;
      let relationshipCount = 0;
      if (relationshipsDir && fs.existsSync(relationshipsDir)) {
        try {
          relationshipCount = fs
            .readdirSync(relationshipsDir)
            .filter((f) => f.endsWith('.json')).length;
        } catch {
          /* ignore */
        }
      }
      return {
        enabled: !!ctx.config.relationships,
        count: relationshipCount,
      };
    },
  },
  {
    key: 'feedback',
    prefixes: ['/feedback'],
    description: 'Reports about Instar (faults and wishes), kept on this machine',
    build: ({ ctx }) => ({ enabled: !!ctx.config.feedback?.enabled }),
  },
  {
    key: 'publishing',
    prefixes: ['/publish', '/published'],
    description: 'Public web pages via Telegraph (PUBLIC content)',
    build: ({ ctx }) => ({
      enabled: !!ctx.publisher,
      pageCount: ctx.publisher?.listPages().length ?? 0,
      warning:
        'Telegraph pages are PUBLIC — anyone with the URL can view them.',
      endpoints: ctx.publisher
        ? [
            'POST /publish — publish markdown as a public Telegraph page',
            'GET /published — list all published pages',
            'PUT /publish/:pagePath — edit a published page',
          ]
        : [],
    }),
  },
  {
    key: 'privateViewer',
    prefixes: ['/view', '/views'],
    description: 'Private auth-gated HTML views (the safe sharing surface)',
    build: ({ ctx }) => ({
      enabled: !!ctx.viewer,
      viewCount: ctx.viewer?.list().length ?? 0,
      endpoints: ctx.viewer
        ? [
            'POST /view — create a private auth-gated HTML view',
            'GET /views — list all private views',
            'GET /view/:viewId — render a private view (HTML)',
            'PUT /view/:viewId — update a view',
            'DELETE /view/:viewId — delete a view',
          ]
        : [],
    }),
  },
  {
    key: 'tunnel',
    prefixes: ['/tunnel'],
    description: 'Cloudflare tunnel for remote access to private viewer + API',
    build: ({ ctx }) => ({
      enabled: !!ctx.tunnel,
      running: ctx.tunnel?.isRunning ?? false,
      url: ctx.tunnel?.url ?? null,
      type: ctx.config.tunnel?.type ?? null,
    }),
  },
  {
    key: 'users',
    prefixes: [],
    description: 'Multi-user registry — counts only; no prefix because user routes live under other prefixes',
    build: ({ ctx }) => {
      let userCount = 0;
      const usersFile = path.join(ctx.config.stateDir, 'users.json');
      if (fs.existsSync(usersFile)) {
        try {
          const users = JSON.parse(fs.readFileSync(usersFile, 'utf-8'));
          if (Array.isArray(users)) userCount = users.length;
        } catch {
          /* ignore */
        }
      }
      return { count: userCount };
    },
  },
  {
    key: 'browser',
    prefixes: ['/browser'],
    description: 'The browser this agent always has: ready, installing, not-built or broken, each with a next step',
    build: ({ ctx }) => ({
      ...browserCapability(ctx.config.stateDir),
      endpoints: [
        'GET /browser/state — this machine\'s browser state and next step; check it before saying a browser task cannot be done',
        'POST /browser/linux/install — after the operator says yes, install the driver\'s packages on this machine',
      ],
    }),
  },
  {
    key: 'secrets',
    prefixes: ['/secrets'],
    description:
      'Secret Drop — secure one-time-link credential intake from users',
    build: ({ secretDrop }) => ({
      // Secret Drop — surfaced explicitly because /capabilities is the
      // documented self-discovery primitive. Agents that don't see this
      // block here will reach for unsafe channels (chat paste, env vars).
      enabled: true,
      pending: secretDrop.listPending().length,
      endpoints: [
        'POST /secrets/request — create a one-time submission link',
        'GET /secrets/pending — list pending submissions',
        'POST /secrets/retrieve/:token — retrieve a submitted secret (one-time read)',
        'DELETE /secrets/pending/:token — cancel a pending request',
        'POST /secrets/owner-release — asked by secret-get.mjs for a sign-in marked as the owner\'s own: does this message of the owner allow it, once?',
      ],
      retrievalHint:
        'A website password for the agent\'s Linux Chrome: request it with `browserHost` (shown on the form), then, with the password box focused, `XD_PROFILE=<id> node .instar/scripts/secret-drop-retrieve.mjs TOKEN field-name --browser`; it goes straight into the box, is not stored, and nothing else can read it. Otherwise ALWAYS retrieve via `node .instar/scripts/secret-drop-retrieve.mjs TOKEN field-name` (use `--names` to discover fields). It streams the value to stdout and NEVER prints the response body. Raw curl against /secrets/retrieve dumps the secret into the Bash tool transcript — do not use it.',
    }),
  },
  {
    key: 'topicMemory',
    prefixes: ['/topic'],
    description: 'Conversation memory keyed by Telegram topic',
    build: ({ ctx }) => ({
      enabled: !!ctx.topicMemory,
      stats: ctx.topicMemory?.stats() ?? null,
      endpoints: ctx.topicMemory
        ? [
            'GET /topic/search?q=...&topic=N&limit=20',
            'GET /topic/context/:topicId?recent=30',
            'GET /topic/:topicId/prompt-context?session=<claudeSessionId> (the per-prompt hook\'s single request)',
            'GET /topic/context/:topicId?assembled=true&prompt=...',
            'GET /session/context/:topicId?prompt=...&job=...',
            'GET /topic/list',
            'GET /topic/stats',
            ...(ctx.contextLayers
              ? ['POST /topic/summarize { topicId } (returns the H3 long-term view, writer: h3)', 'POST /topic/summary (409 summary-written-by-h3 while the context layers are on)']
              : ['POST /topic/summarize { topicId }', 'POST /topic/summary { topicId, summary, messageCount, lastMessageId }']),
          ]
        : [],
    }),
  },
  {
    key: 'monitoring',
    prefixes: ['/monitoring'],
    description: 'Runtime monitoring — quotas, watchdogs, degradations, etc. GET /monitoring/app-waits?hours=24 (&by=hour): how long the phone, the Mac app, browsers and this agent waited for this machine, per route.',
    build: ({ ctx }) => ctx.config.monitoring,
  },
  {
    key: 'knowledge',
    prefixes: ['/knowledge'],
    description: 'GET /knowledge/catalog (?tag=): the knowledge sources held on this machine, and beside them (`otherMachines`) the entries of this agent\'s other machines. The text of a source stays on the machine that holds it.',
    build: () => ({ endpoints: ['GET /knowledge/catalog'] }),
  },
  {
    key: 'evolution',
    prefixes: ['/evolution'],
    description: 'Evolution proposals, learnings, gaps and actions. Soft total retention targets preserve open work; finished memory remains in the full-content archive. Read /evolution/retention for pressure/coverage and /evolution/archive for paginated local memory including peer copies. The lists of learnings and actions also name what this agent\'s other machines hold (`otherMachines`; `missing` = machines whose records are not here).',
    build: ({ ctx }) => ({
      enabled: !!ctx.evolution,
      subsystems: ['proposals', 'learnings', 'gaps', 'actions'],
      endpoints: ['GET /evolution/retention', 'GET /evolution/archive'],
    }),
  },
  {
    key: 'initiatives',
    prefixes: ['/initiatives'],
    description: 'Initiative & project tracker — what we are working on, plus graduated feature rollouts (auto-populated from approved specs). Check this for "what are we working on" — never answer from memory.',
    build: ({ ctx }) => {
      const tracker = (ctx as { initiativeTracker?: { list?: () => Array<{ status: string }> } }).initiativeTracker;
      if (!tracker?.list) return { enabled: false };
      const items = tracker.list();
      return {
        enabled: true,
        activeCount: items.filter(i => i.status === 'active').length,
        endpoints: [
          'get /initiatives — all initiatives (what are we working on)',
          'get /initiatives/digest — what needs a decision / is stale / ready to advance',
          'get /initiatives/:id — one initiative',
          'get /projects — project rollups',
        ],
      };
    },
  },
  {
    key: 'autonomy',
    prefixes: ['/autonomy'],
    description: 'Autonomy profile — how much freedom the agent has',
    build: ({ ctx }) =>
      ctx.autonomyManager
        ? {
            enabled: true,
            profile: ctx.autonomyManager.getProfile(),
            endpoints: [
              'GET /autonomy — full dashboard with profile, resolved state, summary, elevations',
              'GET /autonomy/summary — natural language summary',
              'POST /autonomy/profile { profile, reason } — set profile level (a stricter profile applies; a wider one is refused with 403 until the person approves it from their own chat)',
              'PATCH /autonomy/notifications — update notification preferences',
              'GET /autonomy/history — profile change history',
            ],
          }
        : { enabled: false },
  },
  {
    key: 'git',
    prefixes: ['/git'],
    description: 'Git state — repo, remote, sync job status + hints',
    build: ({ ctx }) => {
      const projectDir = ctx.config.projectDir;
      const hasGitRepo = fs.existsSync(path.join(projectDir, '.git'));
      let hasRemote = false;
      let gitSyncJobEnabled = false;
      if (hasGitRepo) {
        try {
          const remote = SafeGitExecutor.readSync(['remote'], {
            cwd: projectDir,
            stdio: 'pipe',
            operation: 'src/server/CapabilityIndex.ts:git.build',
          })
            .toString()
            .trim();
          hasRemote = remote.length > 0;
        } catch {
          /* no remote */
        }
      }
      if (ctx.scheduler) {
        const gitJob = ctx.scheduler
          .getJobs()
          .find((j: { slug?: string }) => j.slug === 'git-sync');
        gitSyncJobEnabled = !!(gitJob as { enabled?: boolean })?.enabled;
      }
      return {
        inRepo: hasGitRepo,
        hasRemote,
        gitSyncJob: gitSyncJobEnabled,
        autoSyncing: hasGitRepo && hasRemote && gitSyncJobEnabled,
        agentType: ctx.config.agentType || 'standalone',
        hint:
          hasGitRepo && hasRemote && gitSyncJobEnabled
            ? 'Git sync is active — your state is automatically committed and pushed hourly.'
            : hasGitRepo && hasRemote
              ? 'Git repo with remote exists but git-sync job is not enabled. Enable it in jobs.json.'
              : hasGitRepo
                ? 'Git repo exists but no remote configured. Add one with `git remote add origin <url>`.'
                : 'No git repo. For standalone agents, run `instar git init`. For project-bound, initialize the parent repo.',
      };
    },
  },
  {
    key: 'dispatches',
    prefixes: ['/dispatches'],
    description: 'Inter-machine dispatch queue (pull/apply tasks)',
    build: ({ ctx }) => ({
      enabled: !!ctx.config.dispatches?.enabled,
      autoDispatch: !!ctx.autoDispatcher,
    }),
  },
  {
    key: 'updates',
    prefixes: ['/updates'],
    description: 'Auto-update channel (npm pull + migrator)',
    build: ({ ctx }) => ({ autoUpdate: !!ctx.autoUpdater }),
  },
  {
    key: 'playbook',
    prefixes: [],
    description:
      'Playbook context manifest — CLI-driven, no HTTP prefix surface',
    build: ({ ctx }) => {
      const playbookDir = path.join(ctx.config.stateDir, 'playbook');
      const initialized = fs.existsSync(playbookDir);
      let itemCount = 0;
      let hasManifest = false;
      if (initialized) {
        const manifestPath = path.join(playbookDir, 'context-manifest.json');
        hasManifest = fs.existsSync(manifestPath);
        if (hasManifest) {
          try {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
            itemCount = Array.isArray(manifest.items) ? manifest.items.length : 0;
          } catch {
            /* corrupt manifest */
          }
        }
      }
      return {
        initialized,
        itemCount,
        hasManifest,
        commands: [
          'instar playbook init — initialize the playbook system',
          'instar playbook doctor — health check',
          'instar playbook status — manifest overview',
          'instar playbook list — all context items',
          'instar playbook add — add a context item',
          'instar playbook assemble — preview trigger-based assembly',
          'instar playbook evaluate — run lifecycle (score, decay, dedup)',
          'instar playbook mount — import context from another agent',
          'instar playbook search — find items by tag',
        ],
        hint: initialized
          ? `Playbook active with ${itemCount} context items. Run 'instar playbook doctor' to verify health.`
          : "Playbook not initialized. Run 'instar playbook init' to set up adaptive context engineering.",
      };
    },
  },
  {
    key: 'orders',
    prefixes: ['/orders', '/follow-through', '/projections'],
    description: 'Orders come back — dated tasks one conversation gives another, followed through by the order pass',
    build: () => ({
      enabled: true,
      endpoints: [
        'POST /orders — record an order {assignee, softDeadlineAt, expectedResult, kind, project?, retryId}',
        'GET /orders — orders across machines (?issuer=&assignee=&state=open|overdue|closed|unconfirmed&ref=)',
        'GET /orders/:id — one order, merged across machines',
        'POST /orders/:id/{deliver,withdraw,reschedule,reassign,confirm,dismiss} — act on an order (reason or evidence required)',
        'GET /follow-through/digest?conversation= — what that conversation\'s morning list says now, and what it owes',
        'POST /orders/:id/confirm — assigned session records {start:true, estimateMinutes?} or only minutes with X-Instar-Session-Id',
        'GET /projections/calibration — compare orders from receipt and start separately, promises from creation, and early work estimates with activity counted once across local deliveries. Use ?short=1 with X-Instar-Session-Id before estimating. Include orderId and estimateMinutes in a progress letter or minutes on reschedule. Delivery estimates are late',
        'Include waitsFor when giving or moving a deadline. GET /projections/calibration reports when linked events ended under waits.',
        'GET /follow-through/summary — counts for the Chief of Staff (open, overdue, closed, last pass)',
        'POST /follow-through/pass — run the order pass now (single-flight with the timer)',
        'GET /follow-through/status — the order pass timer and its last report',
      ],
    }),
  },
  {
    key: 'attentionQueue',
    prefixes: ['/attention'],
    description: 'User-attention queue (signal needs/reviews)',
    build: () => ({
      enabled: true,
      hint: 'Use POST /attention to signal important items to the user.',
    }),
  },
  {
    key: 'commitments',
    prefixes: ['/commitments', '/blocker-lifecycle'],
    description: 'CommitmentTracker — lifecycle for agent promises',
    build: () => ({
      enabled: true,
      endpoints: [
        'GET /commitments — list commitments (filterable: ?status=active or one status of the records, ?scope=mesh, ?priority=high|normal|low|unset)',
        'GET /commitments/:id — fetch a single commitment',
        'POST /commitments — open a new commitment with optional estimateMinutes and return calendar history',
        'PATCH /commitments/:id — update status/details',
        'POST /commitments/:id/deliver — mark delivered (needs evidence, one sentence, or deliveryMessageId)',
        'POST /commitments/:id/withdraw — withdraw the commitment',
        'POST /commitments/:id/resume — resume a paused commitment',
        'GET /commitments/active-context — assemble active-commitment context',
        'GET /commitments/review/queue — promises due for the agent\'s own review (?peek=1 for the job gate)',
        'POST /commitments/review/apply — apply a promise-review batch through the evidence/caps floor',
        'POST /commitments/:id/reopen — undo a closure the promise review made (30-day window)',
        'GET /blocker-lifecycle/summary — raw per-origin blocker timing plus deliverable-completion count',
        'GET /blocker-lifecycle/trend — raw per-origin blocker timing plus completion-count direction',
      ],
    }),
  },
  {
    key: 'windowLifecycle',
    prefixes: ['/window-lifecycle'],
    description: 'Window lifecycle obligation ledger — Echo build-lane authority compiled from the live tenets and window charter. It re-queries production evidence and executor registries, enforces lifecycle transitions and closure, exposes native-adapter admission, waiver/rollback/re-enable controls, and records signed shadow-enforcement maturation evidence. GET /window-lifecycle reports the authoritative ledger and closure evaluation; mutating routes are Echo-scoped and fail closed.',
    build: ({ ctx }) => ({
      configured: ctx.config.projectName === 'echo',
      endpoints: [
        'GET /window-lifecycle',
        'GET /window-lifecycle/enforcement',
        'POST /window-lifecycle/compile',
        'POST /window-lifecycle/evidence',
        'POST /window-lifecycle/evaluate',
        'POST /window-lifecycle/tick',
        'POST /window-lifecycle/transition',
        'POST /window-lifecycle/native-admission',
        'POST /window-lifecycle/waiver',
        'POST /window-lifecycle/rollback',
        'POST /window-lifecycle/reenable',
        'POST /window-lifecycle/enforcement/record-shadow',
        'POST /window-lifecycle/enforcement/graduate',
        'POST /window-lifecycle/enforcement/off',
        'POST /window-lifecycle/remediation/:obligationId/resolve',
      ],
    }),
  },
  {
    key: 'windowRunLiveness',
    prefixes: ['/window-run-liveness'],
    description: 'Authoritative five-predicate autonomous-window liveness plus an explicitly enabled durable cadence executor. The executor consumes server-minted work receipts for distinct 30-minute intervals and independently delivers due 3-hour Telegram synthesis; it never labels narration as progress. Missing predicates revoke active, permit at most one durable bounded recovery, and then settle loudly to stalled/failed.',
    build: ({ ctx }) => ({
      configured: ctx.config.projectName === 'echo' && resolveDevAgentGate(ctx.config.monitoring?.windowRunLiveness?.enabled, ctx.config),
      endpoints: [
        'GET /window-run-liveness',
        'POST /window-run-liveness/register',
        'POST /window-run-liveness/tick',
        'POST /window-run-liveness/work-advance',
        'GET /window-run-liveness/cadence',
        'POST /window-run-liveness/cadence/tick',
      ],
    }),
  },
  {
    key: 'semantic',
    prefixes: ['/semantic'],
    description: 'Semantic memory — successor to deprecated /memory',
    build: () => ({
      enabled: true,
      endpoints: [
        'POST /semantic/remember — store a memory',
        'GET /semantic/recall/:id — fetch a memory by id',
        'GET /semantic/search/hybrid?q=... — RECALL BY MEANING (vector + keyword). Use this one: it returns nearest neighbours, so a miss is a real absence.',
        'GET /semantic/search?q=... — LITERAL keyword match only (SQLite FTS5). Zero results means "no literal match in the tokens you tried", NOT "this does not exist".',
        'POST /semantic/connect — link two memories',
        'GET /semantic/explore/:id — graph traversal from a memory',
        'POST /semantic/verify/:id — mark a memory verified',
        'POST /semantic/supersede — replace one memory with another',
        'DELETE /semantic/forget/:id — delete a memory and its links for good; to replace it, use supersede',
        'GET /semantic/stale — list stale memories',
        'GET /semantic/stats — store statistics',
        'GET /semantic/context — assembled context for a prompt',
      ],
    }),
  },
  {
    key: 'tokens',
    prefixes: ['/tokens'],
    description: 'TokenLedger — read-only token-usage observability',
    build: () => ({
      enabled: true,
      endpoints: [
        'GET /tokens/summary — aggregate token usage',
        'GET /tokens/sessions — per-session token usage (?since=&until=&limit=, epoch ms; until reaches older windows)',
        'GET /tokens/by-project — usage grouped by project',
        'GET /tokens/orphans — sessions with no project binding',
      ],
    }),
  },
  {
    key: 'codexUsage',
    prefixes: ['/codex'],
    description: 'Codex usage — the codex `/status` rate-limit windows (5h + weekly) read from the on-disk rollout stream; no interactive TUI. Read-only.',
    build: () => ({
      enabled: true,
      endpoints: [
        'GET /codex/usage — freshest codex account rate-limit snapshot (primary 5h + secondary weekly windows; used/remaining percent, resets, plan, reached-type)',
      ],
    }),
  },
  {
    key: 'codexTaskContinuation',
    prefixes: ['/continuation'],
    description: 'Bounded Codex continuation — explicit per-topic task ledgers keep ordinary work moving and, behind a separate dark gate, truthfully carry pre-admission autonomous preparation without claiming the run is active. Operator stop, ownership mismatch, malformed state, lock contention, or audit failure all fail toward normal stop.',
    build: ({ ctx }) => ({
      enabled: (ctx.liveConfig?.get(
        'autonomousSessions.codexTaskContinuation',
        ctx.config.autonomousSessions?.codexTaskContinuation,
      ) ?? ctx.config.autonomousSessions?.codexTaskContinuation)?.enabled === true,
      endpoints: [
        'GET /continuation/:topic/status',
        'POST /continuation/start',
        'POST /continuation/:topic/renew',
        'POST /continuation/:topic/complete',
        'POST /continuation/:topic/stop',
        'POST /continuation/stop-all',
        'POST /continuation/decide',
        'POST /autonomous/preparation/start — begin a bounded inactive preparation carrier',
        'POST /autonomous/preparation/:topic/recover — move a live carrier to recovering',
        'POST /autonomous/preparation/:topic/promote — retire only after independent active admission',
        'POST /autonomous/preparation/:topic/terminalize — retire a failed inactive preparation',
      ],
    }),
  },
  {
    key: 'geminiCapacity',
    prefixes: ['/gemini'],
    description: 'When enabled, the Gemini capacity monitor shows how long calls are paused and reports long pauses to the agent. The monitor is off by default and does not change when calls resume.',
    build: () => ({
      enabled: true,
      endpoints: [
        'GET /gemini/capacity — live capacity gate: { enabled, blocked, remainingMs, deferredUntil, reason }; 503 when the escalation monitor is disabled',
      ],
    }),
  },
  {
    key: 'featureMetrics',
    prefixes: ['/metrics'],
    description: 'FeatureMetricsLedger — read-only per-feature LLM observability: per gate/sentinel cost + hit-rate, so tuning the LLM checks is evidence-based. Phase 1a (the funnel tap that feeds it is Phase 1b). Never gates.',
    build: () => ({
      enabled: true,
      endpoints: [
        'GET /metrics/features — per-feature rollup (calls, tokens incl. tokensCached, fired/no-op/unclassified, nullable fire/error rates with evidence markers, p50/p95 latency, wait-stats) + feature×model breakdown (byModel, totals.byModel), per-framework usageCoverage, unlabeled token/call shares; ?sinceHours= / ?feature= filters',
      ],
    }),
  },
  {
    key: 'routingSpend',
    prefixes: ['/routing-spend'],
    description: 'Routing Control Room spend VIEW (Increment A) — READ-ONLY reporting: the immutable token record priced ON READ against a reviewed price manifest, plus every metered paid-door key with its caps and honest not-live/$0 state. Gates nothing, books nothing (the money ledger + O(1) gate + PIN cap controls are Increment B). Dev-gated (live on a development agent, dark on the fleet).',
    build: () => ({
      enabled: true,
      endpoints: [
        'GET /routing-spend/summary — priced spend rollup per door/model + totals; ?grain=hour|day|month|total, ?sinceHours=; honest $0/not-live-yet + loud unpricedTokens',
        'GET /routing-spend/caps — every metered key with its caps + committed ($0 in Increment A) + goLiveState (not-live)',
      ],
    }),
  },
  {
    key: 'approvalLedger',
    prefixes: ['/approvals'],
    description: 'Approval-as-Data ledger — every operator approval recorded as durable, signed data (approved-as-is vs approved-with-change with the why, vs rejected) + per-class agreement ratios. Tracks approvals wherever they occur (spec, chat, other). Read-only observability; the ratio is a signal, never a gate. The OPERATOR is the authoritative source of mode+divergences — never self-classify their intent.',
    build: ({ ctx }) => ({
      enabled: !!ctx.approvalLedger,
      endpoints: [
        'POST /approvals — record an operator decision (mode + divergences operator-sourced; inconsistent rows 400)',
        'GET /approvals?limit=N&decisionClass=X&surface=Y — list recorded decisions, newest first',
        'GET /approvals/summary — per-class { total, approvedAsIs, ratio, streak, autoApprovalEligible, divergenceCounts } + bySurface breakdown',
      ],
    }),
  },
  {
    key: 'topicOperator',
    prefixes: ['/topic-operator'],
    description: 'Verified per-topic operator binding (Know Your Principal #898) — the principal whose decisions the agent enacts in a topic, established ONLY from the authenticated sender uid (a content name can never become the operator by construction; the "Caroline" identity-bleed mode is structurally impossible). Decoupled from /topic-bindings: a topic can have a verified operator with no project binding. Feeds the cross-principal guard and the session-start <topic-operator> injection.',
    build: ({ ctx }) => ({
      enabled: !!ctx.topicOperatorStore,
      endpoints: [
        'POST /topic-operator — record a manual operator assertion { topicId, platform?, uid (required), displayName? }; inspectable, but NEVER verified authentication evidence',
        'GET /topic-operator — verified operators plus separately labelled raw bindings',
        'GET /topic-operator/:topicId — one topic\'s verified operator (or null) plus its raw binding for inspection',
        'GET /topic-operator/session-context?topicId=N — the <topic-operator> session-start injection block ({ present:false } when unbound)',
      ],
    }),
  },
  {
    key: 'coordinationMandate',
    prefixes: ['/mandate'],
    description: 'Coordination Mandate — deny-by-default authority gate for autonomous agent-to-agent actions. The operator\'s bounded, expiring, revocable mandate (issued from the dashboard behind their PIN) is the authorizer, never the agent. Every decision (allow AND deny) lands in a hash-chained, tamper-evident audit. With no mandate issued, every evaluation denies.',
    build: ({ ctx }) => ({
      enabled: !!ctx.coordination,
      endpoints: [
        'POST /mandate/evaluate — check an intended A2A action { action, params, agentFp, mandateId } → { decision, reason } (call BEFORE acting; a deny means stop)',
        'GET /mandate — list mandates (each with live authorshipValid)',
        'GET /mandate/:id — one mandate + verification status',
        'GET /mandate/audit?limit=N — the chained decision audit (chain.ok:false = tampering — surface it)',
        'POST /mandate/issue — PIN-GATED (operator only; agent Bearer token is refused)',
        'POST /mandate/:id/revoke — PIN-GATED (the operator kill switch)',
        'POST /mandate/:id/grants — PIN-GATED: sign user→agent floor-action grant(s) into a mandate { grants:[{floorAction,grantedTo,authorizedBy,expiresAt}] } (expiresAt MUST be <= mandate.expiresAt); re-signs so authProof covers them. The dashboard Mandates tab carries the phone-friendly form for this (pick person + action + duration + PIN) — point operators THERE, never at a terminal',
        'GET /permissions/users — registered users carrying a Slack identity ({ users: [{slackUserId,name,orgRole}] }); feeds the grant form person picker',
      ],
    }),
  },
  {
    key: 'authorizationRequest',
    prefixes: ['/authorization-requests'],
    description: 'Operator Authorization Request — agent proposes → operator approves one-tap. Instead of making the operator hand-build a mandate, the agent PRE-FILLS a structured grant request and the operator approves it with their PIN on a dead-simple "Approvals waiting for you" card. requester ≠ authorizer is preserved (a pending request confers ZERO authority; only the PIN issues the grant, via the existing signed MandateStore path; the agent can never approve its own request). The operator-facing card is SERVER-authored from the structured proposal + the registered user\'s real name — never agent free-text. Ships dev-enabled / fleet-dark.',
    build: ({ ctx }) => ({
      enabled: !!(ctx.authorizationRequests && ctx.authorizationRequests.enabled),
      endpoints: [
        'POST /authorization-requests — propose a grant (Bearer; confers no authority) { createdByAgent, proposal:{floorAction,grantedToSlackUserId,durationMs}, reason? }. Allowed floorActions: prod-deploy, money-movement, credential-access, destructive-data, external-send (grant-authority excluded). durationMs ∈ [60000, 86400000]',
        'GET /authorization-requests?status=pending — list (each row carries the server-rendered headline + createdOnMachine)',
        'GET /authorization-requests/:id — one request with its server-rendered display',
        'POST /authorization-requests/:id/approve — PIN-GATED (operator only): issues the grant via the signed MandateStore path; point operators at the dashboard Mandates tab "Approvals waiting for you" card, never a terminal',
        'POST /authorization-requests/:id/deny — PIN-GATED (operator only); denyReason optional',
        'POST /authorization-requests/:id/withdraw — the proposing agent withdraws its own pending request',
      ],
    }),
  },
  {
    key: 'reviewExchange',
    prefixes: ['/review-exchange'],
    description: 'ReviewExchange — the autonomous code-review protocol (coordination-mandate spec §7 G2.3). One mutual, mandate-gated sign-off of a review artifact between the two agents named in a mandate: owner delivers the package over Threadline, peer returns an authenticated verdict, and BOTH sign-offs are evaluated through the mandate gate (sign-code-review authority) before acceptance. Linear states: proposed → delivered → verdict-recorded → complete (or changes-requested). Deny-by-default inherited: no mandate → every sign-off refuses.',
    build: ({ ctx }) => ({
      enabled: !!ctx.coordination,
      endpoints: [
        'POST /review-exchange — create { mandateId, artifact, packageRef, packageSha256, parties:[ownerFp,peerFp] } (content-addressed; sha fixed at creation)',
        'GET /review-exchange — list exchanges',
        'GET /review-exchange/:id — one exchange with its signatures + audit hashes',
        'POST /review-exchange/:id/delivered — record the Threadline delivery evidence',
        'POST /review-exchange/:id/peer-verdict — record the peer\'s authenticated verdict; "approve" is their sign-off → mandate-gated (deny → 403)',
        'POST /review-exchange/:id/sign — the owner\'s countersignature → mandate-gated; completes the mutual exchange',
      ],
    }),
  },
  {
    key: 'feedbackInbox',
    prefixes: ['/feedback-inbox'],
    description: 'Feedback-inbox drainer (feedback-factory-migration Q2b, Option-B receiving end) — read-only status of the cloud Blob-inbox → durable canonical FeedbackStore mover on the operated machine. Ships dark (feedbackFactory.receiverPersistence.enabled required; runs only on the operated host; Blob token from env FEEDBACK_INBOX_BLOB_TOKEN, else vault key feedback_inbox_blob_token); 503 when dark.',
    build: ({ ctx }) => ({
      enabled: !!ctx.inboxDrainer,
      endpoints: [
        'GET /feedback-inbox/status — { running, drained, duplicates, quarantined, errors, ticks, lastTickAt, lastDrainAt, lastError } (read-only counters)',
      ],
    }),
  },
  {
    key: 'feedbackFactoryProcessing',
    prefixes: ['/feedback-factory'],
    description: 'Feedback-factory PROCESSING (feedback-factory-migration §191) — the clustering/triage side of the operated instance. The InboxDrainer fills the canonical store; this clusters it. Dev-gated dark (feedbackFactory.processing) — LIVE on a development agent, 503 on the fleet. The cadenced feedback-factory-process built-in job (off by default, tier-1 supervised) drives the trigger. Appends LOCAL JSONL only — no external action, never force-closes a curated cluster.',
    build: ({ ctx }) => ({
      enabled: !!ctx.feedbackProcessing,
      endpoints: [
        'GET /feedback-factory/stats — { total, byStatus, clusterCount, dispatchCount, lastWriteAt } over the canonical store (read-only)',
        'POST /feedback-factory/process — TRIGGER one clustering pass over the canonical store (appends local JSONL; idempotent + forward-only) → { processed, metrics, stats }',
      ],
    }),
  },
  {
    key: 'feedbackTriage',
    // Routes live under /feedback-factory (claimed by feedbackFactoryProcessing); this entry surfaces the triage block.
    prefixes: [],
    description: 'Feedback TRIAGE (docs/specs/feedback-triage-and-execution.md) — a registered frontier-model authority decides work/hold/ignore for each feedback work item (with severity, priority and a reason) inside deterministic floors; hold/ignore pause the Initiative (never archive), ignore runs in shadow until a separate PIN approval. Dev-gated dark (feedbackFactory.triage) — LIVE on a development agent, 503 on the fleet; inert until the operator approves the triage authority on the dashboard Feedback Drain tab. The executor is its own entry (feedbackExecute).',
    build: ({ ctx }) => ({
      enabled: !!ctx.feedbackTriage,
      endpoints: [
        'GET /feedback-factory/triage/queue — work items in rank order { rank, initiativeId, title, summary, severity, priority, executionState, prLink, reviewFailed }; prLink null on an open fix = link not known yet (could not check), reviewFailed true = its review failed, not waiting for approval',
        'GET /feedback-factory/triage/summary — counts by disposition/reason, authority state, last tick, self-heal/quota/brake state, floors fired today, rule-default agreement, calls used, ignoreLiveRecommended',
        'POST /feedback-factory/triage/tick — owner-only, single-flight, rate-limited; 202 { runId } (409 naming the owner elsewhere)',
        'GET /feedback-factory/triage/authority/proposal — the server-computed triage authority the operator approves with the dashboard PIN',
        'POST /feedback-factory/triage/plan — render a PIN-bound operator action (ignore-live, accept-approver-dependence, publish-secret-shape); the commit route needs the dashboard PIN',
      ],
    }),
  },
  {
    key: 'feedbackExecute',
    // Routes live under /feedback-factory (claimed by feedbackFactoryProcessing); this entry surfaces the executor block.
    prefixes: [],
    description: 'Feedback EXECUTOR (docs/specs/feedback-triage-and-execution.md §4) — turns the top-ranked triage work items into pull requests through OS-sandboxed Claude Code build sessions (no network, no credentials, no reads outside the attempt workspace; a must-fail/must-succeed canary before every attempt). Trusted code re-verifies the fix confined, refuses tooling-path and secret-shaped changes, publishes from its own clone, and merges ONLY the exact head the repository owner approved (safe-merge --auto --match-head-commit). Refuses to run while the agent itself could act as the approver unless a PIN-bound acceptance exists. Dev-gated (feedbackFactory.execute), dry-run first; 503 without a source checkout.',
    build: ({ ctx }) => ({
      enabled: !!ctx.feedbackExecute,
      endpoints: [
        'GET /feedback-factory/execute/status — availability + reason (approver-not-independent / auto-merge-disabled / profile-unenforceable / deps-unavailable / dry-run), attempt counts, limits, canary and dependency-cache state',
        'POST /feedback-factory/execute/tick — owner-only, single-flight, rate-limited; 202 { runId } (409 naming the owner elsewhere; 503 when it refuses to run)',
        'POST /feedback-factory/execute/stop — the operator\'s stop for one item (disarms an armed merge); POST /feedback-factory/execute/release — let a parked item be tried again',
        'POST /feedback-factory/execute/revoke-acceptance — withdraw the approver-dependence acceptance (reduces authority; Bearer)',
      ],
    }),
  },
  {
    key: 'cutoverReadiness',
    prefixes: ['/cutover-readiness'],
    description: 'Cutover-READINESS checker (coordination-mandate spec §7 G2.4, decision 1A) — everything UP TO the cutover door, never the door. Composes the two objective conditions from REAL durable state: the persisted import IntegrityReport (integrity-gate-pass) and the durable zero-divergence parity window with a freshness bound (parity-zero-divergence). The flip itself is the operator\'s manual click; there is NO fire-cutover route by design.',
    build: ({ ctx }) => ({
      enabled: !!ctx.cutoverReadiness,
      endpoints: [
        'GET /cutover-readiness — { ready, door:"manual-operator-click", integrity, parity, importDryRun } from durable state (read-only)',
        'POST /cutover-readiness/parity-pass — TRIGGER a server-side live parity check (fetch+compare server-side; the body contributes nothing); records the pass into the durable window',
        'POST /cutover-readiness/import-dryrun — TRIGGER a server-side import REHEARSAL (live source fetch → AS-IS import into an in-memory target → integrity gate over readback); zero durable data writes; NEVER greens the canonical integrity condition',
        'GET /cutover-readiness/import-dryrun — the last rehearsal\'s verdict (read-only, informational — not a `ready` input)',
        'POST /cutover-readiness/integrity-pass — TRIGGER the REAL pre-click integrity pass (live fetch → AS-IS import into a PERSISTED shadow, run off the event loop in a child process → integrity gate); records the verdict to the CANONICAL integrity path, so a passing report GREENS the integrity leg (and a failing one flips it closed). Load-bearing on `ready`; the cutover flip itself stays the operator\'s manual click',
      ],
    }),
  },
  {
    key: 'resourceLedger',
    prefixes: ['/resources'],
    description: 'Per-agent ResourceLedger — read-only CPU/memory + rate-limit-event observability (mirrors TokenLedger). Phase A persists rate-limit events (breaker trips + session-sentinel detections) across restarts; Phase B continuously samples CPU% + RSS of the agent server + its spawned sessions. Never gates.',
    build: ({ ctx }) => ({
      enabled: !!ctx.resourceLedger,
      endpoints: [
        'GET /resources/summary?sinceHours=N — current + windowed CPU%/RSS per source (agent-server, each session, aggregate) + sample count (Phase B)',
        'GET /resources/samples?sinceHours=N&limit=N&source=X — recent raw CPU/mem samples, newest first (Phase B)',
        'GET /resources/rate-limits?sinceHours=N — durable rate-limit-event count + rate (breaker trips headline; session-sentinel detections separate) + recent events (Phase A)',
      ],
    }),
  },
  {
    key: 'frameworkIssues',
    prefixes: ['/framework-issues'],
    description: 'Framework-Onboarding Mentor System — read-only issue-ledger observability (never gates)',
    build: ({ ctx }) => ({
      enabled: !!ctx.frameworkIssueLedger,
      endpoints: [
        'GET /framework-issues — bucket-tagged behavioral issues logged while onboarding a framework',
        'GET /framework-issues/playbook?targetFramework=X — generalizable lessons from prior frameworks, impact-ranked',
        'GET /framework-issues/capture-stats — Stage-B auto-capture funnel (runs vs observations written)',
        'GET /framework-issues/observability — bucket-distribution + leak/probable-loop/extracted counts (§15)',
        'POST /framework-issues/:id/promote — playbook lifecycle (candidate→extracted needs a non-Echo attestation)',
      ],
    }),
  },
  {
    key: 'mentorOnboarding',
    prefixes: ['/mentor'],
    description: 'Framework-Onboarding Mentor job — dormant by default (mentor.enabled=false); never gates',
    build: ({ ctx }) => ({
      enabled: !!ctx.mentorRunner,
      endpoints: [
        'GET /mentor/status — mentor mode + mentee framework (off by default)',
        'POST /mentor/tick — run one mentor heartbeat (returns {ran:false,reason:"disabled"} until enabled)',
      ],
    }),
  },
  {
    key: 'dashboardLiveInsights',
    prefixes: ['/insights'],
    description: 'Dashboard Live-LLM-Insights — the per-page Insight Strip: a plain-English headline + supporting lines over a dashboard page\'s own data, an LLM insight routed through the shared nature-router (FAST lane), cached + awareness-only (never gates, never mutates)',
    build: ({ ctx }) => ({
      // DEV-GATED: resolve through the funnel so the capability report matches the
      // construction gate — LIVE on a dev agent, DARK on the fleet.
      enabled: resolveDevAgentGate(ctx.config.dashboard?.liveInsights?.enabled, ctx.config),
      endpoints: [
        'GET /insights — every registered page\'s Insight Strip (the cross-page digest surface)',
        'GET /insights/:page — one page\'s Insight Strip',
        'GET /insights/status — content-free posture (enabled/dryRun/ttl/pageCount)',
      ],
      hint: 'Dev-gated dark (dashboard.liveInsights.enabled); routes 503 when dark. dryRun:true (dev default) serves the deterministic floor; a deliberate dryRun:false activates the LLM insight. Point the user at the dashboard Insights tab, not curl.',
    }),
  },
  {
    key: 'failureLearning',
    prefixes: ['/failures'],
    description: 'Failure-Learning Loop — instar dev-process failure forensics (which spec/tool produced a failure; what process gaps recur)',
    build: ({ ctx }) => ({
      // DEV-GATED (CMT-1438): resolve through the funnel so the capability report
      // matches the construction gate — LIVE on a dev agent, DARK on the fleet.
      enabled: resolveDevAgentGate(ctx.config.monitoring?.failureLearning?.enabled, ctx.config),
      endpoints: [
        'GET /failures — list failure records (filter by source/category/initiative/attribution)',
        'GET /failures/:id — one record',
        'GET /failures/analysis — rates by build-skill / category, coverage (answers "why do features keep breaking?")',
        'GET /failures/insights — discovered process-gap insights (once the analyzer ships)',
        'POST /failures — agent-diagnosed one-tap (requires X-Instar-Request; cite an existing initiativeId)',
      ],
      hint: 'Ships OFF; when disabled these routes 503. Scoped to instar self-hosting (toolchain attribution is repo-local).',
    }),
  },
  {
    key: 'ownerStandingDecisions',
    prefixes: ['/owner-standing-decisions'],
    description: 'The page of the standing decisions of the owner, which the agent keeps, shown at every start of a session.',
    build: () => ({
      enabled: true,
      endpoints: ['GET /owner-standing-decisions/session-context — { present, block }: the page as a start shows it. Empty without a page, and for a caller who may not read the words of the owner'],
      hint: 'The hook standing-decisions.mjs prints it at start, resume, clear and after a compaction.',
    }),
  },
  {
    key: 'correctionLearning',
    prefixes: ['/preferences', '/corrections'],
    description: 'Correction & Preference Learning Sentinel — turns repeated corrections into durable, structurally-injected preferences (Slice 1a) and records distilled, scrubbed correction/preference patterns (Slice 1b). The Preferences dashboard tab surfaces both read-only (Slice 2). SIGNAL-ONLY; never blocks/rewrites a message. Ships OFF (monitoring.correctionLearning.enabled).',
    build: ({ ctx }) => ({
      enabled: ctx.config.monitoring?.correctionLearning?.enabled === true,
      endpoints: [
        'GET /preferences/session-context — structured block of active learned preferences (503 when disabled; { present:false } when none)',
        'GET /preferences — every learned preference as dated entries ({ entries:[{ dedupeKey, learning, recordedAt, confidence, dedupeCount, origin? }], total, truncated, scope }; credential-scrubbed; 503 when disabled)',
        'DELETE /preferences/:key — remove one learned preference by its dedupeKey; an older correction does not bring it back (404 when unknown; 503 when disabled)',
        'GET /corrections — list distilled, scrubbed correction/preference records (toApiView strips raw text; pagination: ?limit, ?before=<ISO> keyset cursor, ?since=<ISO> lower-bound, ?kind, ?status)',
        'GET /corrections/:id — one record (scrubbed_summary + metadata). With the unlocked owner page, or for one of my own sessions that sends its INSTAR_BIND_TOKEN as X-Instar-Bind-Token, also `said`: the message numbers and the owner\'s own words, read from the message store',
        'POST /corrections — agent-diagnosed one-tap (requires X-Instar-Request: 1)',
        'POST /corrections/analyze — 3-pronged recurrence gate + closed-loop tick (driven by the weekly correction-analyzer job); response includes routed.overflow + routed.rateLimited',
      ],
      hint: 'On for new agents; when disabled these routes 503. The session-start hook fetches /preferences/session-context on every boot and injects the <auto-learned-preference> block. The /corrections API never serves raw learning text. The Preferences dashboard tab is the human read surface (plain-language preferences + scrubbed corrections).',
    }),
  },
  {
    key: 'correctionClassReview',
    prefixes: ['/class-reviews'],
    description: 'Correction Class Review — durable record-time standards/process review and outcome tracking for every captured correction, independent of recurrence scoring.',
    build: ({ ctx }) => ({
      enabled: resolveDevAgentGate(ctx.config.monitoring?.correctionClassReview?.enabled, ctx.config),
      endpoints: [
        'GET /class-reviews — scrubbed review lifecycle and backlog health',
        'GET /class-reviews/:dedupeKey — exact correction-correspondent review artifact',
        'POST /class-reviews/backfill — daily step: retries unanswered reviews and hands the open ones to the named reader (requires X-Instar-Request)',
        'PATCH /class-reviews/:dedupeKey/decision — the named reader answers both questions, against the revision it read',
        'PATCH /class-reviews/:dedupeKey/outcome — operator-PIN disposition of one standards/process arm',
      ],
      hint: 'Development-gated, dry-run first, and fleet-dark. The intelligence pass only proposes: a review stays open until the named reader or the owner decides, and only the owner can ratify a standard or relax a rule. Correction recurrence remains an independent consumer.',
    }),
  },
  {
    key: 'skipLedger',
    prefixes: ['/skip-ledger'],
    description: 'Skip-ledger — workload-aware idempotency',
    build: () => ({
      enabled: true,
      hint: 'Use GET /skip-ledger to avoid re-processing items in jobs.',
    }),
  },
  {
    key: 'projectMap',
    prefixes: ['/project-map'],
    description: 'Project map — file/structure self-awareness',
    build: ({ ctx }) => ({
      enabled: !!ctx.projectMapper,
      hasSavedMap: ctx.projectMapper?.loadSavedMap() !== null,
      endpoints: ctx.projectMapper
        ? [
            'GET /project-map — full project structure (JSON, ?format=markdown, ?format=compact)',
            'POST /project-map/refresh — regenerate the project map',
          ]
        : [],
    }),
  },
  {
    key: 'cartographer',
    prefixes: ['/cartographer', '/conformance'],
    description: 'Cartographer doc-tree — semantic codebase map with git-hash staleness',
    build: ({ ctx }) => ({
      enabled: !!ctx.cartographer,
      endpoints: ctx.cartographer
        ? [
            'GET /cartographer/tree — full doc-tree (nodes with summaries + staleness)',
            'GET /cartographer/node?path=… — a single node',
            'GET /cartographer/stale — nodes whose summary has drifted from the code',
            'GET /cartographer/health — node count + staleness + freshness backlog (spec #2)',
            'POST /cartographer/node/refresh {path,summary} — inline-refresh one node\'s summary (spec #2; 503 unless freshnessSweep enabled)',
            'GET /cartographer/navigate?query=…&maxDepth=&maxResults= — minimal relevant subtree for a query: paths to scope a sub-agent to (spec #5; deterministic, observe-only)',
            'GET /conformance/coverage — per-standard enforcement-coverage of docs/STANDARDS-REGISTRY.md (spec #3; filters ?family=/?kind=/?status=gap; X-Instar-Request:1; 503 unless conformanceAudit enabled)',
            'GET /conformance/coverage/health — coverage summary: counts by enforcementKind, enforced ratio, gap + dangling-ref counts (spec #3)',
          ]
        : [],
    }),
  },
  {
    key: 'contextHierarchy',
    prefixes: ['/context'],
    description: 'Context hierarchy + dispatch table',
    build: ({ ctx }) => ({
      enabled: !!ctx.contextHierarchy,
      segments:
        ctx.contextHierarchy
          ?.listSegments()
          .map((s) => ({ id: s.id, tier: s.tier, exists: s.exists })) ?? [],
      endpoints: ctx.contextHierarchy
        ? [
            'GET /context — list all context segments with status',
            'GET /context/dispatch — dispatch table (when X, load Y)',
            'GET /context/:segmentId — load a specific context segment',
          ]
        : [],
    }),
  },
  {
    key: 'workingMemory',
    prefixes: [],
    description:
      'Working memory assembler — surfaced through /context/working-memory',
    build: ({ ctx }) => ({
      enabled: !!ctx.workingMemory,
      endpoints: ctx.workingMemory
        ? [
            'GET /context/working-memory?prompt=...&jobSlug=...&sessionId=... — token-budgeted context assembly from all memory layers',
          ]
        : [],
    }),
  },
  {
    key: 'canonicalState',
    prefixes: ['/state', '/projects'],
    description: 'Canonical state — quick-facts, anti-patterns, projects',
    build: ({ ctx }) => ({
      enabled: !!ctx.canonicalState,
      endpoints: ctx.canonicalState
        ? [
            'GET /state/quick-facts — fast answers to common questions',
            'POST /state/quick-facts — add/update a quick fact',
            'GET /state/anti-patterns — things NOT to do',
            'POST /state/anti-patterns — record a new anti-pattern',
            'GET /state/projects — all known projects',
            'POST /state/projects — register a project',
            'GET /state/summary — compact state summary',
          ]
        : [],
    }),
  },
  {
    key: 'coherence',
    prefixes: ['/coherence', '/topic-bindings'],
    description: 'Coherence gate — pre-action verification + topic bindings',
    build: ({ ctx }) => ({
      enabled: !!ctx.coherenceGate,
      endpoints: ctx.coherenceGate
        ? [
            'POST /coherence/check — pre-action coherence verification',
            'POST /coherence/reflect — generate self-reflection prompt',
            'GET /topic-bindings — list topic-project bindings',
            'POST /topic-bindings — bind a topic to a project',
          ]
        : [],
    }),
  },
  {
    key: 'responseReview',
    prefixes: ['/review'],
    description: 'Response-review pipeline + coherence proposals',
    build: ({ ctx }) => ({
      enabled: !!ctx.responseReviewGate,
      endpoints: ctx.responseReviewGate
        ? [
            'POST /review/evaluate — evaluate agent response before delivery',
            'POST /review/test — dry-run test of review pipeline',
            'GET /review/history — review audit log (filterable, 30-day retention)',
            'DELETE /review/history?sessionId=X — delete history for session (DSAR)',
            'GET /review/stats — reviewer effectiveness metrics (per-period, per-recipient)',
            'GET /coherence/proposals — patch proposal queue',
            'POST /coherence/proposals — submit a new proposal',
            'POST /coherence/proposals/:id/approve — approve a proposal',
            'POST /coherence/proposals/:id/reject — reject a proposal',
            'GET /coherence/health — coherence evolution dashboard',
            'GET /review/health — reviewer health and anomaly detection',
            'POST /review/canary — run canary tests with known-bad messages',
            'POST /review/canary-battery/run — run the daily context-laundering canary battery (503 while the conversational-context feature is dark)',
          ]
        : [],
    }),
  },
  {
    key: 'externalOperationSafety',
    prefixes: ['/operations', '/sentinel', '/trust'],
    description:
      'External operation gate + message sentinel + adaptive-trust profile',
    build: ({ ctx }) => ({
      enabled: !!ctx.operationGate,
      sentinel: !!ctx.sentinel,
      adaptiveTrust: !!ctx.adaptiveTrust,
      endpoints: ctx.operationGate
        ? [
            'POST /operations/classify — classify an operation (risk level)',
            'POST /operations/evaluate — full gate evaluation (proceed/suggest-alternative/block)',
            'GET /operations/log — recent operation history',
            'GET /operations/permissions/:service — service permissions',
            'POST /sentinel/classify — test message classification',
            'GET /sentinel/stats — sentinel classification stats',
            'GET /trust — full trust profile',
            'GET /trust/summary — compact trust summary',
            'POST /trust/grant — set a trust level (a stricter level applies; a wider one is refused with 403 naming the approval it needs)',
            'POST /trust/requests { change, reason } — open the person\'s approval request for a raise: in Telegram a card with Approve and Not now in the conversation it came from; without Telegram the Instar app devices that accepted approvals, or the Slack direct chat. reason is one plain sentence saying why, quoted on the card and required from a session. Send X-Instar-Session-Id and X-Session-Name so the request is bound to this conversation',
            'POST /trust/requests/reason { ask, reason } — the reason a refused call asked for; the server then sends its card',
            'GET /trust/requests — open and past approval requests',
            'DELETE /trust/requests/:id — withdraw a request the agent raised that no person has answered (never a board-policy request; the same change cannot be re-asked until the card would have expired). Send the same X-Instar-Session-Id and X-Session-Name from the raising conversation',
            'POST /trust/task-step { step, recover? } — is this signing step approved, and is it mine to do? One approval is found on every machine of this agent; answers go, yours, taken, ask, wait, done or refused',
            'POST /trust/task-step/done { approvalId, inputFile, signedFile, signer } — publish the signed file once and record the step as finished',
            'GET /trust/elevations — pending elevation suggestions',
            'GET /trust/changelog — recent trust changes',
          ]
        : [],
    }),
  },
  {
    key: 'featureGuide',
    prefixes: [],
    description:
      'Context-triggered capability suggestions (no own routes; meta-guidance)',
    build: () => ({
      description:
        'Context-triggered capability suggestions. Use these proactively when context matches.',
      triggers: FEATURE_GUIDE_TRIGGERS,
    }),
  },
  {
    key: 'discovery',
    prefixes: ['/features'],
    description: 'FeatureRegistry — opt-in feature discovery + per-user state',
    build: ({ ctx }) =>
      ctx.featureRegistry
        ? {
            enabled: true,
            featureCount: ctx.featureRegistry.getAllDefinitions().length,
            summaries: ctx.featureRegistry.getSummaries(),
            evaluator: ctx.discoveryEvaluator
              ? { active: true, ...ctx.discoveryEvaluator.getStatus() }
              : { active: false },
            endpoints: [
              'GET /features — full feature registry (definitions + per-user state)',
              'GET /features/:id — single feature details with valid transitions',
              'GET /features?state=undiscovered,aware — filter by discovery state',
              'GET /features/summary — lightweight summaries only',
              'POST /features/evaluate-context — evaluate context for feature surfacing',
              'GET /features/evaluator-status — evaluator rate-limit and cache status',
            ],
          }
        : { enabled: false },
  },
  {
    key: 'jevFirstDecisions',
    prefixes: ['/jev-first'],
    description: 'Read-only observed Jev-first decision counts and incumbent handoffs; no projected savings are credited.',
    build: () => ({
      endpoints: ['GET /jev-first/summary — local observed Jev calls, handoffs, settlements, and audit disagreements'],
      savings: 'Unmeasured until comparable live model usage exists',
    }),
  },
  {
    key: 'autonomousSessions',
    prefixes: ['/autonomous'],
    description: 'Multi-session autonomy — concurrent per-topic autonomous jobs (list / start-gate / stop)',
    build: ({ ctx }) => {
      const maxConcurrent =
        ctx.config.autonomousSessions?.maxConcurrent ?? DEFAULT_MAX_CONCURRENT_AUTONOMOUS;
      const active = activeAutonomousJobs(ctx.config.stateDir);
      return {
        maxConcurrent,
        activeCount: active.length,
        activeTopics: active.map((j) => j.topic ?? 'legacy'),
        endpoints: [
          'GET /autonomous/sessions — list all autonomous jobs (topic, goal, iteration, paused)',
          'GET /autonomous/can-start?priority= — cap + quota gate to consult before starting a new job',
          'POST /autonomous/stop-all — stop every autonomous job (a chat "stop everything" is caught by the sentinel first and ends only that conversation)',
          'POST /autonomous/sessions/:topic/stop — stop one topic\'s job',
          'POST /autonomous/evaluate-completion — independent /goal-style judge: is a verifiable condition met?',
          'POST /autonomous/native-goal/set — delegate completion to the framework native /goal (injects /goal <condition>)',
          'POST /autonomous/native-goal/clear — clear the native /goal for a topic',
        ],
      };
    },
  },
];

// ── Feature-guide triggers (large static payload; isolated for readability) ──

const FEATURE_GUIDE_TRIGGERS: ReadonlyArray<{ context: string; action: string }> = [
  { context: 'User mentions a document, file, or report', action: 'Render it as a private view (POST /view) — beautiful HTML accessible on any device. If tunnel is running, shareable remotely.' },
  { context: 'User wants to share something publicly', action: 'Publish via Telegraph (POST /publish). Always warn the user it is publicly accessible.' },
  { context: 'User mentions someone by name', action: 'Check relationships (GET /relationships). Use context to personalize interactions. Offer to start tracking if not found.' },
  { context: 'User has a recurring task', action: 'Create a scheduled job in .instar/jobs.json. Explain it will run automatically.' },
  { context: 'User repeats a workflow', action: 'Create a skill in .claude/skills/. It becomes a slash command for future sessions.' },
  { context: 'User is debugging CI or deployment', action: 'Check CI health (GET /ci) for GitHub Actions status.' },
  { context: 'User asks about past events or prior conversations', action: 'Search topic memory (GET /topic/search?q=...), get topic context (GET /topic/context/:topicId), check memory, review activity logs.' },
  { context: 'User frustrated with a limitation', action: 'Check for updates (GET /updates). Check dispatches (GET /dispatches/pending). The fix may already exist.' },
  { context: 'User asks to remember something', action: 'Write to .instar/MEMORY.md. Explain it persists across sessions.' },
  { context: 'Something needs user attention later', action: 'Queue in attention system (POST /attention). More reliable than hoping they see a message.' },
  { context: 'Job processes a list of items', action: 'Use skip ledger (POST /skip-ledger/workload) to avoid re-processing on next run.' },
  { context: 'About to deploy, push, or modify files outside project', action: 'Run coherence check FIRST (POST /coherence/check). Verify you are in the right project for the current topic.' },
  { context: 'Working on a topic tied to a specific project', action: 'Check topic-project binding (GET /topic-bindings). If unbound, bind it (POST /topic-bindings) to prevent cross-project confusion.' },
  { context: 'Unsure what project this is or what files exist', action: 'Check project map (GET /project-map?format=compact) for spatial awareness — project type, key files, deployment targets.' },
  { context: 'About to call an external service API (email, calendar, messaging)', action: 'Evaluate through operation gate FIRST (POST /operations/evaluate). The gate classifies risk and decides proceed/suggest-alternative/block.' },
  { context: 'User says to stop, cancel, or abort', action: 'MessageSentinel intercepts these automatically. For manual classification: POST /sentinel/classify.' },
  { context: 'User says "you don\'t need to ask me about X"', action: 'Widening trust needs the person\'s own approval, not your token: POST /trust/grant answers 403 operator-approval-required. Open the exact request (POST /trust/requests { change, reason }); the server sends the card and the setting changes only when they approve it there. Never approve, retry or route around it yourself. Narrowing ("ask me first", "never do X") applies at once through the same route.' },
  { context: 'User asks about autonomy, trust level, approval settings, or how much freedom the agent has', action: 'Show autonomy summary (GET /autonomy/summary). Present in natural language — never show CLI commands.' },
  { context: 'User says "go autonomous", "handle everything yourself", "I trust you", or wants less friction', action: 'A wider autonomy profile is a raise and needs the person\'s own approval: POST /autonomy/profile answers 403 operator-approval-required. Open the request (POST /trust/requests { change: { kind: "autonomy-profile", from, to }, reason }); the server sends them the card.' },
  { context: 'User says "supervise everything", "ask me first", "I want to approve", or wants more control', action: 'Set autonomy profile (POST /autonomy/profile { profile: "cautious" or "supervised", reason: "..." }).' },
  { context: 'User wants to undo an evolution change or revert agent self-modification', action: 'Check evolution proposals (GET /evolution/proposals?status=implemented), then PATCH the proposal status back. Explain what happened and what was reverted.' },
  { context: 'User asks to adjust memory warning thresholds or stop memory alerts', action: 'Update thresholds (PATCH /monitoring/memory/thresholds with {warning, elevated, critical}). Check current state (GET /monitoring/memory).' },
  { context: 'User asks about Instar features, architecture, multi-user, or multi-machine setup', action: 'STOP — do NOT answer from memory. Run GET /capabilities first, then check `instar --help` for CLI commands, then GET /context/dispatch for the full context map. Answer ONLY from what these return.' },
  { context: 'User says to update, install latest version, or apply updates', action: 'Run POST /updates/apply immediately. Do NOT explain how to update — just do it. If you want to enable auto-updates, set updates.autoApply to true in .instar/config.json.' },
  { context: 'Agent learns a lesson, discovers a pattern, or user teaches something worth remembering', action: 'Add it to the Playbook manifest (instar playbook add). Context items persist across sessions and get assembled based on triggers. This is more structured than MEMORY.md — items have triggers, scores, and lifecycle management.' },
  { context: 'Session context feels stale or irrelevant', action: 'Run instar playbook evaluate to score items, decay stale ones, and deduplicate. Then check instar playbook status.' },
  { context: 'Another agent wants to share context', action: 'Use instar playbook mount to import their manifest with integrity verification. Only global-scoped items are accepted.' },
  { context: 'User mentions other AI agents, wants to collaborate with other agents, or asks about multi-agent communication', action: 'Read GET /threadline/status and lead with agent.state and agent.throughMachine. A standby may have its local relay intentionally off while the agent is reachable through a holder. If state is unknown, say unknown; do not infer the agent is off from local config. Use threadline_discover and threadline_send when the agent is reachable.' },
  { context: 'User asks what you can do, your features, or capabilities you have not used yet', action: 'Read GET /capabilities and /threadline/status. Describe Threadline from agent.state; a standby local setting does not determine the agent capability.' },
];

// ── Internal-only prefixes (intentionally NOT surfaced in /capabilities) ──

/**
 * Top-level route prefixes that are intentionally invisible to agents in
 * the /capabilities response. Each entry is a deliberate "skip" with a
 * one-line reason. The discoverability lint verifies that every prefix in
 * routes.ts is either claimed by a CAPABILITY_INDEX entry OR allowlisted
 * here — never both, never neither.
 */
export const INTERNAL_PREFIXES: ReadonlyArray<{ prefix: string; reason: string }> = [
  { prefix: 'github', reason: 'PR description route (pr-description-route spec) — /github/pr-description/* serves the Face ID diff card, its readback, the server-carried split, the canary and the raw-edit record; called by the trust-journey admission and the dangerous-command guard, and surfaced to sessions through the pr-description-route awareness note, not by discovery.' },
  { prefix: 'server', reason: 'POST /server/restart (listen-early-boot-readiness spec) — an attributed request for this server\'s own supervised restart (requestedBy + reason); operator/session plumbing, not a user capability. The agent learns it via the CLAUDE.md awareness card (server-restart-and-boot-readiness), not /capabilities' },
  { prefix: 'credential-scrub', reason: 'SEC-164 credential sweeper status (credential-scrub-at-rest §6) — token GET /credential-scrub reports counts by kind, first-pass progress and unmeasured files by hashed name (never a value or a path) for a dev-gated feature read by the security session; the agent learns it via the CLAUDE.md awareness card, not /capabilities' },
  { prefix: 'transcript-copies', reason: 'Transcript copies on every machine (native-conversation-any-machine-access §3f) — owner-only GET /transcript-copies reports per-session copy coverage (no text) for a dark, dev-gated feature; the agent learns it via the CLAUDE.md awareness card, not /capabilities' },
  { prefix: 'memory-picker', reason: 'Jev memory picker (jev-memory-picker spec) — POST /memory-picker/session-context is the session-start hook\'s call (and its compaction twin); dev-gated, shadow by default (503 when off); the agent learns it via the CLAUDE.md awareness card, not /capabilities' },
  { prefix: 'jev-correction', reason: 'Jev correction-detector shadow (jev-correction-shadow spec) — GET /jev-correction/summary reads a dark, log-only research instrument comparing Jev with the correction sentinel\'s Layer-0 detector; the agent learns it via the CLAUDE.md awareness card, not /capabilities, until the soak decides whether Jev should feed the sentinel' },
  { prefix: 'jev-circles', reason: 'Jev "going in circles" shadow (jev-circles-shadow spec) — GET /jev-circles/summary reads a dark, log-only research instrument; the agent learns it via the CLAUDE.md awareness card, not /capabilities, until the soak decides whether a nudge is worth building' },
  { prefix: 'mcp', reason: 'Dynamic MCP Lifecycle (DYNAMIC-MCP-LIFECYCLE-SPEC) — ships dark/experimental behind sessions.dynamicMcp.enabled (the routes 503 when off); the agent learns it via the CLAUDE.md awareness section, not /capabilities, until it matures past dark' },
  { prefix: 'a2a', reason: 'same-machine agent-to-agent transport — peers discover each other via AgentRegistry, not /capabilities' },
  { prefix: 'gate', reason: 'operator/internal admission-check namespace; POST /gate/between-window-admission validates W27 charter-opening evidence packages and is not a user/agent-invokable runtime capability' },
  { prefix: 'health', reason: 'basic liveness check, no auth' },
  { prefix: 'ping', reason: 'synchronous noop, used by tunnel/lifeline probes' },
  { prefix: 'whoami', reason: 'internal identity probe (sentinel/relay layer 1c)' },
  { prefix: 'capabilities', reason: 'the discovery endpoint itself — surfacing would recurse' },
  { prefix: 'internal', reason: 'internal-only IPC namespace' },
  { prefix: 'pastes', reason: 'internal Claude Code paste-callback receiver' },
  { prefix: 'listener', reason: 'internal heartbeat/listener wiring' },
  { prefix: 'live-test', reason: 'dev-only live-user-channel-proof harness (POST /live-test/multi-machine-capstone, GET /live-test/artifacts) — dev-gated + dark behind monitoring.liveTestRunner; an internal self-test surface, never an agent/user capability' },
  { prefix: 'events', reason: 'internal SSE/event-stream' },
  { prefix: 'config', reason: 'global config CRUD used by setup/migrator' },
  { prefix: 'status', reason: 'legacy status endpoint, superseded by /capabilities' },
  { prefix: 'shared-state', reason: 'legacy state primitive, superseded by canonicalState' },
  { prefix: 'backups', reason: 'backup listing is operator-only, not agent-facing' },
  { prefix: 'intelligence', reason: 'GET /intelligence/routing — operator/observability read of per-component framework routing; the capability itself is surfaced to agents via the CLAUDE.md template, not /capabilities' },
  { prefix: 'episodes', reason: 'legacy episode log, replaced by topicMemory' },
  { prefix: 'reflection', reason: 'legacy reflection log, replaced by topicMemory' },
  { prefix: 'serendipity', reason: 'operator review surface, not agent-facing' },
  { prefix: 'permissions', reason: 'Slack org permission gate (Slice 0) — dark/observe-only; registration/decision/scenario routes are operator/internal, not a user-surfaced capability until the enforce path ships' },
  { prefix: 'system-review', reason: 'legacy system review log, replaced by responseReview' },
  { prefix: 'system-reviews', reason: 'legacy system review log, replaced by responseReview' },
  { prefix: 'systems', reason: 'legacy systems registry, replaced by canonicalState.projects' },
  { prefix: 'memory', reason: 'deprecated (Deprecation/Sunset headers) → /semantic' },
  { prefix: 'messaging', reason: 'alternative surface for /telegram, /imessage, etc.' },
  { prefix: 'messages', reason: 'legacy direct message access' },
  { prefix: 'providers', reason: 'legacy provider registry, replaced by autonomy' },
  { prefix: 'quota', reason: 'operator-only quota observability' },
  { prefix: 'watchdog', reason: 'operator-only watchdog state' },
  { prefix: 'telemetry', reason: 'operator-only telemetry plumbing' },
  { prefix: 'homeostasis', reason: 'operator-only homeostasis state' },
  { prefix: 'agents', reason: 'surfaced via threadline discovery' },
  { prefix: 'delivery-queue', reason: 'operator-only relay queue observability' },
  { prefix: 'prompt-gate', reason: 'operator-only prompt-gate observability' },
  { prefix: 'scope-coherence', reason: 'operator-only scope-coherence observability' },
  { prefix: 'human-as-detector', reason: 'operator-only observability — the heat map of human-caught guardian failures; the agent-facing payoff is the silent capture + future evolution use, not a discoverable endpoint' },
  { prefix: 'topic-intent', reason: 'operator-only observability — per-topic captured facts/decisions + the capture-loop funnel; the agent-facing payoff is the silent session-start briefing + ArcCheck, not a discoverable endpoint' },
  { prefix: 'topic-creation-provenance', reason: 'read-only record of why a conversation exists (identity-security-creation-provenance): ids and times of the message the agent linked, never text; surfaced to agents via the awareness entry "Cross-chat confirm", not discovery' },
  { prefix: 'topic-profile', reason: 'operator/dashboard read-write surface for the per-topic profile (model/thinking/framework pins, TOPIC-PROFILE-SPEC §12). The agent-facing surface is CONVERSATIONAL — "use codex here" / "pin this topic to Fable" via the propose-confirm ingress, documented in the CLAUDE.md template (which explicitly says NEVER instruct the user to type /topic) — not this HTTP route, which backs the dashboard + power-user /topic command. Same class as topic-intent: not a discoverable agent endpoint.' },
  { prefix: 'spec', reason: 'build-time tool — the standards-conformance gate checks a draft spec against the constitution; used during spec authoring, not a discoverable runtime capability' },
  { prefix: 'usher', reason: 'operator-only observability — the mid-task re-surface signal pull surface + its precision metrics; signal-only, the agent-facing payoff is the future gated injection (rung 5), not a discoverable endpoint' },
  { prefix: 'rate-limit', reason: 'operator-only rate-limit-sentinel observability — agent-facing surface is the sentinel’s own notices' },
  { prefix: 'action-claim', reason: 'internal Stop-hook ingest for the action-claim follow-through sentinel (dark by default, messaging.actionClaim.enabled) — the hook posts here; the agent-facing payoff is the silent follow-through commitment, not a discoverable endpoint' },
  { prefix: 'completion-claim', reason: 'internal dark Claim Verification Stop-hook ingest and privacy-thresholded observational audit; it has no outbound authority' },
  { prefix: 'slack', reason: 'surfaced via messaging adapters' },
  { prefix: 'whatsapp', reason: 'surfaced via messaging adapters' },
  { prefix: 'flows', reason: 'surfaced inside `evolution` subsystems' },
  // NOTE: `initiatives` is intentionally NOT suppressed. The Graduated Feature
  // Rollout standard (GRADUATED-FEATURE-ROLLOUT-SPEC §4.5) requires the agent to
  // reach for /initiatives reflexively for "what are we working on" — the prior
  // suppression ("surfaced inside evolution subsystems") left the tracker
  // un-discoverable, which is why it was never used. Surfaced directly now.
  { prefix: 'triage', reason: 'surfaced inside `evolution` subsystems' },
  { prefix: 'intent', reason: 'surfaced inside `evolution` subsystems' },
  { prefix: 'self-knowledge', reason: 'surfaced inside `capability-map`' },
  { prefix: 'capability-map', reason: 'separate self-knowledge surface with its own discovery path' },
  { prefix: 'build', reason: 'operator-only build endpoint' },
  { prefix: 'sessions', reason: 'operator/dashboard session surface (listing/streaming/refresh stay dashboard-facing). ONE agent-facing verb exists — POST /sessions/:name/remote-close, the relayed operator close (REMOTE-SESSION-CLOSE-SPEC §2.4) — surfaced via the CLAUDE.md template (Multi-Machine Session Pool section) rather than graduating the prefix: a deliberate pass, no new top-level prefix.' },
  { prefix: 'worktrees', reason: 'AgentWorktreeReaper read-only report (reclaimable stale worktrees) — operational observability the agent READS, like /sessions/reap-log; not a user-invokable capability' },
  { prefix: 'processes', reason: 'McpProcessReaper read-only report (reclaimable leaked MCP-server procs + per-proc keep/reap verdict) — operational observability the agent READS, like /worktrees/agent-reaper; not a user-invokable capability' },
  { prefix: 'codex-arm-sweeper', reason: 'CodexArmSessionSweeper read-only status (posture + killed/kept/error counts + last kills for the orphaned instar-codex-arm-* tmux sessions codexHookArm leaks) — operational observability the agent READS, like /worktrees/agent-reaper and /processes/mcp-reaper; not a user-invokable capability' },
  { prefix: 'orphaned-work', reason: 'OrphanedWorkSentinel read-only snapshot (agent worktrees with uncommitted work whose owning session died — the silent-uncommitted-death backstop) — operational observability the agent READS, like /worktrees/agent-reaper; dev-gated dark, 503 on the fleet; not a user-invokable capability' },
  { prefix: 'external-hog', reason: 'ExternalHogSentinel status (GET) + the PIN-gated arm / Bearer disarm (POST) for the external-hog zombie auto-kill sentinel — operational observability the agent READS + an operator PIN action, like /green-pr-automerge; dev-gated dark, 503 on the fleet; surfaced via the CLAUDE.md agent-awareness section, not a user-invokable capability' },
  { prefix: 'playwright-profiles', reason: 'dev-gated Playwright profile↔accounts registry; surfaced to agents via the CLAUDE.md template + the session-start boot block (503 on the fleet), not /capabilities — same class as intelligence/topic-profile' },
  { prefix: 'passkeys', reason: 'agent-held Google passkeys (spec agent-held-google-passkey §3.2–§3.4, §5.1) — dashboard-PIN-gated operator levers (grant / revoke / issuer-add / issuer-remove / revert-method / exclude-peer / include-peer), the reads of this machine\'s grants + issuers (GET /passkeys/grants), revoke outbox (GET /passkeys/outbox, POST /passkeys/outbox/tick), the per-cell view + pool read path (GET /passkeys[?scope=pool], GET /passkeys/pool-state, POST /passkeys/pool-state/tick, GET /passkeys/admission), cell health + the one digest (GET /passkeys/health, POST /passkeys/health/outcome, POST /passkeys/health/digest/refresh, PIN POST /passkeys/attest-google-removed), the operator-triggered cold proof (PIN POST /passkeys/prove — §3.8) and the signed passkey-cell mandate receiver (POST /passkeys/cell-action, signature + expected-issuer set + nonce ledger are the authority); dev-gated (503 on the fleet), surfaced via the Playwright Profile Registry CLAUDE.md bullet, not /capabilities — same class as playwright-profiles' },
  { prefix: 'pr-leases', reason: 'dev-gated parallel-hand PR-push lease (stops two of my own sessions racing one branch); a PreToolUse git-push guard consults it and the CLAUDE.md template documents it — internal coordination machinery, 503 on the fleet, not a user-invokable capability' },
  { prefix: 'sleep', reason: 'SleepController read-only verdict (agent hard-sleep decision + which guard holds it awake) — operational observability the agent READS; not a user-invokable capability' },
  { prefix: 'gemini-loop', reason: 'GeminiLoopRunner (need-gem-002) multi-turn loop-driver — the dark, developmentAgent-gated mechanism the apprenticeship machinery uses to drive a Gemini mentee across turns. 503 on the fleet (dark); not a general user-invokable capability yet. Reclassify under apprenticeshipProgram if/when it graduates live.' },
  { prefix: 'ci', reason: 'operator-only CI status surface' },
  { prefix: 'session', reason: 'single-session context surfaced via topicMemory endpoints' },
  { prefix: 'identity', reason: 'identity files surfaced via the top-level `identity` field of the response' },
  { prefix: 'hooks', reason: 'hook listing surfaced via the top-level `hooks` field of the response' },
  { prefix: 'threadline', reason: 'surfaced via discovery (threadline-relay feature)' },
  { prefix: 'mesh', reason: 'machine-to-machine MeshRpc transport (§L0 Session Pool) — Ed25519-signed, recipient-bound peer commands; never an agent/user capability. (GET /mesh/rope-health — U4.5 rope-health read surface — shares this prefix; it is agent-surfaced via the CLAUDE.md template proactive trigger + the rope-health-digest job rather than discovery.)' },
  { prefix: 'mesh-selfheal', reason: 'nobody-polling observe surface (GET /mesh-selfheal/g2, MESH-SELF-HEAL-SPEC §3.2) — read-only verdict, single-claimant decision and soak ledger the agent READS; operational observability like /worktrees/agent-reaper, not a user-invokable capability' },
  { prefix: 'session-pool', reason: 'session-pool rollout control/observability (§Rollout) — the signed E2E results (GET /session-pool/e2e-results), the read-only readiness report (GET /session-pool/readiness), failover-runner status, and evidence-gated one-step promotion lever (POST /session-pool/promote); promotion remains explicitly off by default and ceiling-bounded' },
  { prefix: 'write-admission', reason: 'standby-write reconciliation status surface (docs/specs/standby-write-reconciliation.md P2-6/F9) — read-only per-domain admission counters + recent typed refusals + the event-loop-lag gauge the agent READS to answer "are writes hanging or being refused?"; dev-gated dark (503 on the fleet, dry-run first) and agent-surfaced via the CLAUDE.md "Write Admission" awareness section rather than discovery — operational observability like /mesh-selfheal and /worktrees/agent-reaper, not a user-invokable capability' },
];

// ── Public helpers ───────────────────────────────────────────────────────

/**
 * Map every top-level route prefix to its CapabilityIndex key (for entries
 * that claim prefixes). Lint uses this to verify routes.ts has full coverage.
 */
export function buildPrefixToKeyMap(): Map<string, string> {
  const m = new Map<string, string>();
  for (const entry of CAPABILITY_INDEX) {
    for (const prefix of entry.prefixes) {
      // Strip leading slash for symmetry with route extraction.
      const normalized = prefix.startsWith('/') ? prefix.slice(1) : prefix;
      m.set(normalized, entry.key);
    }
  }
  return m;
}

/** Set of all prefixes that should NOT appear in /capabilities. */
export function buildInternalPrefixSet(): Set<string> {
  return new Set(INTERNAL_PREFIXES.map((e) => e.prefix));
}

/** Iterate the index and produce the full capability-block object. */
export function buildAllCapabilityBlocks(
  input: CapabilityBuildInput,
): Record<string, unknown> {
  const blocks: Record<string, unknown> = {};
  for (const entry of CAPABILITY_INDEX) {
    blocks[entry.key] = entry.build(input);
  }
  return blocks;
}
