---
slug: telegram-privacy-launch-recheck
parent-principle: "Structure beats Willpower"
review-convergence: "2026-12-04T20:58:15.097Z"
review-iterations: 3
review-completed-at: "2026-12-04T20:58:15.097Z"
review-report: "docs/specs/reports/telegram-privacy-launch-recheck-convergence.md"
related-work-review-sha256: ff8c7c00920d12da4511f9216f057fa4d0fac1038d3d0ab4a6eefaad38ded0bf
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Echo, within the December 4 release coordinator’s decision"
approved-date: "2026-12-04"
---
# Recheck Telegram group privacy when starting a session

Implementation: 192 focused tests passed on tree c30e44d3ab9563dcb1cd7703116f2c86909a7d22. Base: JKHeadley/instar main at 41df458a4960c947eb4f2da8b844fa51a3b95c25.

## Problem

An owner’s Telegram session started with limited access after the group lost recent evidence that only its owner could read it. The installed administrator lookup also omitted other administrator bots by default. Using synthetic members, the installed adapter reported two apparent readers for a group with one person and two administrator bots.

## Tonight's change

1. Ask Telegram to include administrator bots. Deduplicate only present administrator bots whose IDs match bots provisioned by Instar. Preserve unknown accounts as possible readers. If none of the administrator bots match, a positive check of the serving bot's own membership can supply one exclusion. The estimate can still count a non-admin peer or a non-admin serving bot alongside a known administrator bot. Keep the separate Chief of Staff private-message rule.
2. Recheck a Telegram group's current reader count before a launch when its temporary proof has expired, including restarts without a new message. A clean one-reader result can restore proof only for the verified owner, whose current Telegram membership is checked. An inconclusive result, including a changed total across reads, can leave already verified proof in force until its original five-minute expiry. It cannot create or extend that proof. Conclusive conflict clears it. The automatic confirmation inherited from the earlier upgrade cannot substitute for proof. Assign each observation its order before any provider wait. A clean lookup that began before a verified sender conflict cannot clear that newer conflict even if it finishes later.
3. Send the fixed line “This session started with limited access.” when the saved session actually uses the Telegram privacy sandbox. The ordinary path starts the notice before initial injection. The operation uses a stable ID and a three-second waiting limit. An unsuccessful or delayed notice must not restart the session, falsely mark a user message answered, or indefinitely hold the user turn. Telegram may accept a notice after the limit.
4. Recheck a group explicitly marked private. A valid estimate above one possible human makes its privacy setting ineligible for an unrestricted launch and ends incompatible sessions through the existing audience change rule. A live verified Telegram sender with an ID different from the known owner's supplies independent evidence when they speak in that exact forum, even without a local user profile. Preserve the conflict across restarts and timeouts on the machine that saved it. A result can include an unclassified account, so the announcement does not claim a second person was identified. Positive evidence that the owner has left also invalidates an owner-only proof. A clean one-reader count can clear the restriction when the owner’s membership is verified. Keep the owner's configured entry intact.

## Privacy boundary and rollout

The Telegram adapter reports membership facts to the existing MemoryPrivacy resolver. A missing, unusable or mismatched result cannot widen an audience. An explicit owner setting remains useful when Telegram is temporarily unavailable unless earlier evidence has already contradicted it. Revalidate the selected audience before opening the process and again before delivering its first prompt. If the server restarts before delivery, recover a queued Telegram prompt only after checking the forum and matching the recorded session and its current audience. Older pending records that lack this binding fail closed through the existing recovery reporting. Telegram uses reduced profile context in its prepared bootstrap while privacy is enabled. A limited Telegram session uses the topic bootstrap for its conversation and starts a fresh engine transcript until that transcript can be bound to its original audience.

## Multi-machine posture

Session startup and queued-prompt recovery make the privacy decision on the machine that owns that run, using the current Telegram forum mapping and the existing memory privacy state. The serving process refreshes provider evidence. Telegram access remains tied to the provisioned bot identity. The existing origin delivery path coordinates which machine can send the startup notice.

## Governing standards

Signal vs. Authority keeps Telegram membership evidence separate from the resolver's authority to choose a session audience. Verify the State, Not Its Symbol requires tying provider facts to the actual forum and owner. Security Fixes Keep the Experience Whole favors retaining the existing topic bootstrap while withholding an unverified engine transcript from a limited session. The release review tracks verified Telegram behavior under Live-User-Channel Proof Before Done.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Use exact forum and owner-bound facts to interpret a one-reader result. Subtract only verified known bots. | invariant | basis: enumerable-domain | evidence: A group with two possible people does not meet the one-reader policy, and the provider exposes separate identities and counts. |
| Save a conflict when current evidence contradicts a configured private-group setting. Clear it only after a clean owner-bound observation. | invariant | basis: irreversible-consequence | evidence: An unrestricted session may expose owner memory to a new reader before access can be revoked again. |
| Check session incarnation and audience before handing off the first prompt. | invariant | basis: irreversible-consequence | evidence: Telling the wrong process its first prompt can disclose information before recovery can undo it. |
| Bound waiting for provider observations and the startup notice. | judgment-candidate | The startup scheduler and provider delivery own the waits. MemoryPrivacy owns the access decision. The release reviewer owns changes to these defaults. | The launch refresh skips a provider read if a conclusive observation finished in the preceding second. It does not join concurrent reads. Five seconds bounds foreground observation, so a slower provider can leave a legitimate owner scoped. The limit does not cancel provider work or bound the retirement sweep. Three seconds bounds the notice wait, after which prompt delivery continues with a potentially indeterminate notice receipt. The first reply can overtake a late notice. These are deterministic operating defaults because waiting cannot confer access. Measure cold and warm startup, rate limits and notice receipt ordering during the live check. |

## Frontloaded Decisions

- The release keeps the current tested scope. Conflict state lives on the serving machine. If a successor cannot see the earlier conflict and cannot reach Telegram, the explicit private-group setting can still apply. Carrying that evidence through takeover is assigned to the December 7 roster review.
- The repeated count detects a changed total between observations. Neither an equal total nor the administrator response proves an atomic roster. Complete roster evidence is reviewed separately.
- A limited Telegram session starts a fresh engine transcript and retains the existing topic bootstrap with a reduced profile preamble. A stored engine resume ID has no audience binding, and a forum-wide previous audience does not prove who could read a particular transcript. Reopening owner-only material for more readers is irreversible. Engine-only state and full profile detail can be lost. The December 8 review covers audience binding for stored transcripts and existing bootstrap inputs, including direct-spawn briefs.
- Live verification checks an owner-only forum without an explicit override after proof expires, then a shared forum with an explicit setting and a verified conflict. Driven by an authorized Telegram user, it verifies both ingress paths, the scope, the visible startup notice, and the first reply. A late or failed notice must leave the user's request pending until the real reply. On cold restart check records with and without a matching prompt binding. Stop rollout for an incorrect scope, a missing or duplicate startup notice, or a first reply that goes missing or reaches the wrong session. Record Telegram rate limits and launch latency before expanding. Provider requests still use the existing transport timeouts and bounded rate-limit retries. Foreground waiting does not cap total concurrent provider calls.
- Before rollback, review conflicts on the current serving machine. If a conflicting private-group setting is still in configuration, prepare the exact removal for the operator to authorize. Keep starts for that forum stopped while the authorized change is applied and scope is verified. An older release does not enforce the saved conflict.

## Open questions

*(none)*

## Maturation plan

- **ladder:** memoryPrivacy
- **test-agent-live:** Verify the exact candidate with an isolated test installation and authorized Telegram user. Capture saved audience, notice receipt, and first reply across owner-only and shared forum cases.
- **dev-agent-live:** Use the existing opt-in on a development agent after test-agent evidence and shared verification pass. Check cold and warm startup and any Telegram rate limiting.
- **fleet:** Use the existing memory privacy rollout. The change adds no new flag and does not enable memory privacy for an agent that has it turned off.
- **graduation criterion:** The first prompt and reply use the intended audience in all live cases. A timely limited-access notice appears once, and a late or failed notice leaves the request pending until the real reply. Complete the normal release checks and report the verified version.
- **dark-window:** No new dark state. The candidate remains unpublished until the normal publication gates and will not be treated as verified in use without the live check.

## Separately tracked work

- December 7 at 3 p.m. Pacific. Review reliable roster evidence, residual non-admin bot cases, and conflict transfer during takeover. Test a known non-admin peer, a non-admin serving bot alongside a known administrator bot, and a successor whose predecessor recorded a conflict while Telegram is unreachable.
- December 8 at 4 p.m. Pacific. Review binding cached transcripts and file-backed bootstraps to their original audience. Include sibling topics and failed startup.

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T20:46:59Z",
  "paths": [
    "src/users/MemoryPrivacy.ts",
    "src/users/MemoryInboundTracker.ts",
    "src/messaging/TelegramAdapter.ts",
    "src/core/SessionManager.ts"
  ],
  "keywords": [
    "Telegram",
    "memory privacy",
    "reader proof",
    "session ownership",
    "handoff"
  ],
  "semanticScope": "Forum membership evidence and privacy classification before session startup, with related ownership handoff and access revocation.",
  "mergedLookbackHours": 744,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "locator": "evidence:open-project-inventory-dec4",
      "evidence": "Searched live project titles for Telegram, Memory Privacy, and Session Ownership.",
      "matches": [
        {
          "ref": "telegram-parity",
          "decision": "set-aside",
          "reason": "The project covers chat and interaction parity. It does not replace the reader privacy policy."
        }
      ],
      "matchCount": 1
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs",
      "evidence": "Searched the pinned repository design paths and read the relevant privacy design.",
      "matches": [
        {
          "ref": "docs/specs/memory-privacy.md",
          "decision": "extend",
          "reason": "Use its audience resolver and retirement policy. Refresh Telegram reader evidence before launch."
        },
        {
          "ref": "docs/specs/memory-privacy-agent-places.md",
          "decision": "reuse",
          "reason": "Keep the existing place model and fail-closed session behavior."
        },
        {
          "ref": "docs/specs/same-agent-session-handoff.eli16.md",
          "decision": "set-aside",
          "reason": "It routes messages between sessions and does not own Telegram audience decisions."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "coverage": "checked",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "Searched open pull requests for memory privacy in Telegram and reader work.",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4232",
          "decision": "set-aside",
          "reason": "Reads device and Telegram proof for level-one endorsement. It does not establish a forum reader roster."
        }
      ],
      "matchCount": 1
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr+is%3Amerged",
      "evidence": "Checked matched privacy changes merged in November.",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/2933",
          "decision": "set-aside",
          "reason": "Signed team access propagation is relevant to the December 7 takeover review. It does not transfer the private-forum reader-conflict record."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/2916",
          "decision": "reuse",
          "reason": "Keep the team confinement and membership authority already used by MemoryPrivacy."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/2766",
          "decision": "reuse",
          "reason": "Keep the existing limited-session reply path."
        }
      ],
      "matchCount": 3
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:live-project-registry-dec4",
      "evidence": "Read the native project inventory and project map for matching names.",
      "matches": [],
      "matchCount": 0,
      "limit": "The project map lists worktrees, and this check cannot establish the purpose of every unregistered checkout."
    }
  }
}
```
