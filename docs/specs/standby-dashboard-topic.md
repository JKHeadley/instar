---
title: "Only the lead machine creates the Telegram Dashboard topic; a missing bot token is named at boot"
date: 2026-12-08
author: echo (Small Failures, Big Delays; CMT-3103)
review-convergence: abbreviated-internal-2026-12-08 (one independent code reviewer on the staged change)
approved: true
approved-by: "echo (agent approval under Rule 82: neither file is a CODEOWNERS path), on the Chief of Staff assignment b2b3ed07 (agent message)"
approved-via: "The Chief of Staff assigned the M5 Dashboard 404 to Small Failures for a fix through the normal car, and added that the fix must prove no standby creates a topic once a credential is present (b0a6c557). Identity accepted the diagnosis (4d67b0c9)."
eli16-overview: standby-dashboard-topic.eli16.md
parent-principle: Structure beats Willpower
related-work-review-sha256: be0a6076d35688c5fb17ed02eacd11f96cee120f2ffb1d2ba0534a97aa4a006b
---

# Only the lead machine creates the Dashboard topic

## Problem (M5 boot, 2026-12-08 03:41:40 UTC; diagnosed read-only)

The M5 is a standby: another machine holds the lead and owns Telegram polling. At boot it
reported `TelegramAdapter.ensureDashboardTopic`: "Failed to create Dashboard topic:
Telegram API error .../createForumTopic (404)". Reading its files showed two causes acting
together:

1. **A standby runs the Dashboard topic step.** server.ts calls `ensureDashboardTopic()`
   whenever a Telegram adapter exists, including the send-only adapter a standby builds.
   The M5's config has no `dashboardTopicId` (the lead's is 5), so the step tried to create
   a new topic. With a working token that creates a second Dashboard topic in the group,
   and the posting that follows pins the standby's own tunnel link over the lead's.
2. **No token.** The M5's Telegram token is an empty string. Nothing stopped the step from
   calling Telegram, so it sent `createForumTopic` with no token, and Telegram answered 404.

The empty token matters beyond the dashboard. A standby's sends go through the lead, so
today it is invisible; if the M5 took the lead, it could not send a single Telegram
message, and nothing would have said so until then.

## Design

1. `TelegramAdapter.ensureDashboardTopic(opts: { leadMachine: boolean })`. The argument has
   no default, so every caller states the lead.
   - `leadMachine: false`: returns null and makes no Telegram call. It does not create,
     verify, rename or recreate the topic.
   - no usable bot token (missing or empty string): reports
     `TelegramAdapter.ensureDashboardTopic` with reason `no-usable-bot-token`, returns null,
     and makes no Telegram call.
   - otherwise: unchanged (create on first run, verify, rename, recreate if deleted).
2. server.ts reads `coordinator.isAwake` once at the boot step (marker
   `awake-boot-ingress: dashboard-topic`, a new non-actor entry in
   src/core/awakeBootIngress.ts) and passes it as `leadMachine`. Lead, not polling, is the
   right test: on the lead machine the lifeline can own polling, which also puts the server
   in send-only mode. A single-machine agent is always awake.
3. Every place that pins the Dashboard link is lead-only:
   - the boot step pins only when `ensureDashboardTopic` returned an id, which a standby
     never gets;
   - the sleep/wake tunnel recovery re-pins only when `coordinator.isAwake` holds at that
     moment (marker `live-role-check`);
   - `POST /telegram/dashboard-refresh` answers `{ action: 'skipped' }` on a standby of an
     enabled multi-machine coordinator, before it can pin.
4. The tunnel notifier (group status notices, owner-DM credential messages) keeps the
   availability it had: the lead attaches it after ensuring the topic, and a standby attaches
   it when it already holds the shared topic id, exactly as before. A standby with no topic
   id did not get it before either.
5. At boot, when Telegram is enabled and its token is missing or an empty string, server.ts
   reports `TelegramAdapter.token` with reason `no-usable-bot-token` and the impact "If this
   machine takes the lead it cannot send any Telegram message until its bot token is stored
   here". It fires on the lead too, where it is worse. An unresolved secret placeholder (an
   object) is left to the existing config check that already fails the boot for it.

## What this does not change

- How the token reaches a machine. That is a credential question for Identity and
  Stewardship; this change only makes a missing token visible.
- The Dashboard step stays a boot-time step. A standby promoted to lead normally restarts
  through the role-follow restart and runs it then. On a multi-machine agent with the
  scheduler disabled, that restart does not apply, so a promoted standby runs the step at
  its next restart; before this change it had already run it at boot (and could have made a
  duplicate topic doing so). The wake-path and refresh-route pins follow the live role in
  every configuration.

## Tests

tests/unit/telegram-dashboard-topic-lead.test.ts:
- a standby with a real token and no topic id: null, no create call, no Telegram call;
- a standby with a real token and the shared topic id: null, no verify, rename or Telegram call;
- the lead with an empty token: null, no Telegram call, reason no-usable-bot-token;
- the lead with a real token and no topic id: creates the topic (the other side of the boundary);
- server.ts reads the lead with its awake-boot-ingress marker, and it is the only call;
- the wake path and the refresh route pin only on the lead, and there are no other telegram pin sites;
- server.ts names a missing token at boot.

tests/unit/TelegramAdapter.test.ts: the existing not-a-forum case passes `{ leadMachine: true }`.

## Rollout

Ships with the next update on every machine. No config, migration or state change.

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T12:44:26Z",
  "paths": [
    "src/messaging/TelegramAdapter.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "ensureDashboardTopic",
    "dashboard"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the agent server at 2026-12-08T12:44:26Z; no registered project covers the Telegram Dashboard topic.",
      "locator": "evidence:agent-server-GET-projects-2026-12-08T12:44:26Z",
      "matches": [],
      "matchCount": 0
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep of docs and specs for ensureDashboardTopic names docs/specs/DASHBOARD_ACCESS_SPEC.md, specs/dev-infrastructure/tunnel-failure-resilience.md, codex-only-lifeline-topic.md and telegram-privacy-topics-intros.md. The tunnel spec wires the tunnel notifier to the Dashboard topic; this change keeps that on the lead only. None of them is about which machine owns the topic.",
      "locator": "repo:specs/dev-infrastructure/tunnel-failure-resilience.md",
      "matches": [
        {
          "ref": "repo:specs/dev-infrastructure/tunnel-failure-resilience.md",
          "decision": "extend",
          "reason": "Its Dashboard-topic notifier now runs on the lead machine only, so a standby never posts its tunnel link to the group."
        }
      ],
      "matchCount": 1
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check on both paths at 2026-12-08T12:44:26Z lists 18 open PRs touching server.ts or TelegramAdapter.ts; gh pr diff of the six touching TelegramAdapter.ts (#4354, #4331, #4308, #4298, #4291, #4236) has no change to ensureDashboardTopic, the Dashboard topic or the boot token read.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matches": [],
      "matchCount": 0
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check default merged lookback on both paths listed no merged pull request changing the Dashboard topic step.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matches": [],
      "matchCount": 0
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "The registry was read through GET /projects only; per-project specs were not opened.",
      "evidence": "Same read as open-projects.",
      "locator": "evidence:agent-server-GET-projects-2026-12-08T12:44:26Z",
      "matches": [],
      "matchCount": 0
    }
  }
}
```
