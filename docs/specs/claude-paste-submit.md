---
title: "Submit a bracketed paste to Claude Code"
slug: "claude-paste-submit"
author: "echo (token-pacing)"
eli16-overview: "claude-paste-submit.eli16.md"
parent-principle: "The User Experience Is the Product — Reachability, Responsiveness, and Coherence Are Sacred"
status: "draft"
approved: true
approved-by: "Chief of Staff, message 3a186819-6344-4ba8-a0c2-0efc6b2d2a68 (22:29:20 PT 19 Dec 2026), on the condition that the integration and end-to-end tests pass on the final bytes; both passed (integration 22:27 PT 19 Dec, end-to-end 02:28 PT 20 Dec)"
review-convergence: "2026-12-20T06:30:01.683Z"
review-iterations: 1
review-completed-at: "2026-12-20T06:30:01.683Z"
review-report: "docs/specs/reports/claude-paste-submit-convergence.md"
related-work-review-sha256: fedbec8d838df1ce430bb0fcc2daf72ebdca585c2abd7a5ed95359b07db6d6b8
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "codex-cli gpt-6.3-astra timeout on both attempts (120 s, 420 s); gemini-cli not signed in"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 1
---

# Submit a bracketed paste to Claude Code

## Problem statement

The approved cluster contains 14 reports from several agents, Echo among them. In fb-3675796e-061, the initial Enter sometimes leaves pasted text in the composer on Claude Code v2.1.105+. The later recovery Enter usually succeeds. Echo also saw an unsubmitted verdict after Claude answered a first message. These observations supply neither a pane capture nor a measured paste-commit threshold.

This change was first written against origin/main 40c6df6c1 (PR #3903, head b6fa24a62148) and is refreshed onto JKHeadley/main dc108dfdb0. On current main:

- `performTmuxInjectionEffect` pastes multiline or tab-bearing text inside `\x1b[200~`…`\x1b[201~`, then waits `postPasteDelayMs` before the submit Enter. The wait is an awaited timer, not a synchronous sleep (CMT-2537), and the per-pane `InjectionSequencer` holds the next write to the same pane until the Enter lands. The Claude wait is 500 ms, Codex 1500 ms followed by two Enters 300 ms apart, and any other framework 500 ms. A single-line message is typed literally and submitted at once.
- After the submit, `verifyInjection` polls at 500/1500/3500/6500 ms from the Enter, with a verify-only pass at 9000 ms. It escalates through `fireStuckInputRecovery` rungs, skips recovery while the pane shows active work, and abandons the ladder when the session's native id rotates.
- `isMarkerStuckAtPrompt` already reads only the live prompt (CMT-2795): the last line that starts with a prompt glyph, plus the run of non-blank lines that joins it. `extractInjectionMarker` skips a leading banner of rule characters.

Two gaps remain for Claude Code panes:

1. The 500 ms settle can precede Claude's paste commit, so the first Enter is lost and recovery has to fire.
2. The generic matcher compares the marker line by line. A 40-character marker that contains a newline (a multiline paste) never matches one rendered line, so a stranded multiline draft can read as submitted. Claude also renders submitted turns with the same `❯` as its composer, and the generic reading has no notion of a Claude answer (`⏺`) ending the current turn.

## Proposed design

- **Settle time.** For a pane positively identified as Claude Code (`CLAUDE_CODE_FRAMEWORK`), `postPasteDelayMs` becomes 1000 ms, the time the first recovery key used to land. Codex keeps 1500 ms and two Enters; unknown frameworks keep 500 ms. Literal single-line typing keeps its immediate Enter. The wait stays an awaited timer inside the existing sequencer.
- **Claude composer reading.** `isMarkerStuckAtPrompt(pane, marker, framework?)` gains an optional framework argument. For Claude Code it reads up from the footer. A left-edge `⏺` (a later answer) means the marker is not stranded. The first left-edge `❯` is the current composer: its text plus following two-space-indented continuation rows (stopping at a rule or the `⏵⏵` status row) is assembled into the draft. An empty row is accepted only where the marker itself expects a newline, because capture-pane drops the padding on an empty composer row. The draft is compared after the same leading-noise strip `extractInjectionMarker` applies to the marker (spaces, newlines, box rules, `━` banners and `-`), so a message that opens with an agent-message banner or a `- ` bullet still matches. Spaces before a line break are ignored on both sides, because capture-pane drops trailing spaces on each row. The marker is normalized once and that form is used in every comparison. A blank row is part of the draft where the marker expects a newline, or right after a banner-only first line. The marker is stranded only when the normalized draft starts with it. A visibly empty composer means nothing is stranded. Indented glyphs are pasted content and never identify a composer or an answer. If a bordered composer line (`│ ❯ …`) is reached before any answer, or the composer shows only banner characters, main's generic live-prompt reading decides, but only over the current composer and the lines below it, so an old echo of the same marker above the newest answer can never make it read as stuck. Known limit: in a bordered composer, the generic reading matches only a single-line marker, so a stranded multi-line draft in a bordered composer is missed, as it is on main. If no left-edge Claude glyph is visible at all, the generic reading covers the whole pane, as on main. A collapsed paste (`❯ [Pasted text #N +K lines]`) shows no marker text, so this reader cannot see it, exactly as main's reader cannot; the monitor tick's "Pasted text stuck" retry remains its recovery path.
- **Callers pass the framework.** `verifyInjection(tmuxSession, text, framework?)` receives the framework from the post-submit hook in `injectMessage` and from `afterDrainedSubmit`. `injectPasteNotificationObserved` and `watchQueuedInjection` pass the cached framework for the session (`sessionFrameworkCache`). `StuckInputSentinel` keeps its two-argument call, so its Codex marker path is unchanged.

Pane evidence is a signal in two places. It decides whether `verifyInjection` sends a recovery key, and it decides the `submitted` verdict of `injectPasteNotificationObserved` and `watchQueuedInjection`, whose callers do not retry a `submitted` message. A reader that cannot tell therefore errs toward fewer keys and toward `submitted`, which is the existing behaviour of main's reader. It grants no new authority to accept input, admit a message or claim a reply. The longer settle is per message inside the per-pane sequencer, so a burst of N pasted messages to one pane drains up to N × 0.5 s later; other panes are unaffected. The recovery ladder keeps its busy, incarnation, in-flight and physical-key fences.

## Related work

```related-work-json
{
  "observedAt": "2026-12-20T06:00:37Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/core/InjectionSequencer.ts",
    "src/core/StuckInputSentinel.ts"
  ],
  "keywords": [
    "paste",
    "verifyInjection",
    "submit Enter",
    "stuck input",
    "isMarkerStuckAtPrompt"
  ],
  "semanticScope": "Submitting a bracketed paste into a Claude Code pane and recognising whether the injected text is still stranded in the composer.",
  "mergedLookbackHours": 1440,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Echo agent (35 projects) searched for paste, inject, submit and stuck-input terms; only telegram-parity matched, on image paste.",
      "locator": "evidence:echo-server/projects-2026-12-20T06:00Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "telegram-parity",
          "decision": "set-aside",
          "reason": "Concerns pasting images into chat surfaces, not terminal paste submission."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs on JKHeadley/main 5c0486fc55 listed for paste, inject, stuck and submit names.",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/async-injection-submit.md",
          "decision": "extend",
          "reason": "CMT-2537 made the post-paste wait an awaited timer behind the per-pane sequencer; this change keeps that mechanism and only lengthens the Claude wait."
        },
        {
          "ref": "docs/specs/gemini-stuck-input-prompt-detection.md",
          "decision": "reuse",
          "reason": "Its Gemini and pi prompt branches stay in the generic reader, which this change falls back to unchanged."
        },
        {
          "ref": "docs/specs/console-native-paste-sheet.md",
          "decision": "set-aside",
          "reason": "Console paste UI for people; no tmux injection path."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Open pull requests on JKHeadley/instar searched for paste, verifyInjection, submit Enter, injection and stuck input; only #3903 itself matched. #3856 and #3634 touch SessionManager in unrelated functions.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3903",
          "decision": "extend",
          "reason": "This spec is the refresh of #3903 onto current main."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Landed pull requests touching injection, paste and verification read for overlap with the submit timing and composer reading.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Aclosed",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4174",
          "decision": "extend",
          "reason": "Awaited submit timers and the per-pane sequencer (CMT-2537); kept, Claude wait lengthened."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4708",
          "decision": "reuse",
          "reason": "Stuck-paste recovery path; untouched and still the backstop."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/2288",
          "decision": "reuse",
          "reason": "Incarnation-scoped verification ladder; kept unchanged."
        },
        {
          "ref": "repo:tests/unit/injection-marker-live-line-cmt2795.test.ts",
          "decision": "extend",
          "reason": "CMT-2795 live-prompt reading and banner skip; the Claude reader normalizes the draft with the same banner strip and falls back to this reader."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives on the Echo agent searched for the same terms; the matching feedback clusters report the exact symptoms this change addresses.",
      "locator": "evidence:echo-server/initiatives-2026-12-20T06:00Z",
      "matchCount": 2,
      "matches": [
        {
          "ref": "feedback cluster: SessionManager.verifyInjection Enter after bracketed paste does not submit",
          "decision": "extend",
          "reason": "The longer Claude settle targets this reported missed-Enter symptom."
        },
        {
          "ref": "feedback: verifyInjection reports unsubmitted for a first message that was actually answered",
          "decision": "extend",
          "reason": "The Claude composer reader targets this false unsubmitted verdict."
        }
      ]
    }
  }
}
```

Existing code paths this change touches or relies on:

- `src/core/SessionManager.ts` `performTmuxInjectionEffect`: the paste, settle and submit body (CMT-2537 awaited timers, SEC-137 tab-in-paste).
- `src/core/InjectionSequencer.ts`: per-pane ordering and `injectionDelay`.
- `src/core/SessionManager.ts` `verifyInjection` and `fireStuckInputRecovery`: the bounded in-process recovery ladder, including the incarnation fence (2026-10-21) and the verify-only final pass.
- `src/core/SessionManager.ts` `isMarkerStuckAtPrompt` and `extractInjectionMarker`: the live-prompt reading and banner skip from CMT-2795 (`tests/unit/injection-marker-live-line-cmt2795.test.ts`).
- `src/core/SessionManager.ts` `injectPasteNotificationObserved` and `watchQueuedInjection`: observed delivery verdicts for paste notifications and queued deliveries.
- `src/core/SessionManager.ts` monitoring tick "Pasted text stuck" paste-retry, and `src/core/StuckInputSentinel.ts`: the persistent backstop after the in-process ladder (`tests/unit/paste-stuck-detection.test.ts`).
- `tests/unit/session-inject-async-submit.test.ts`: the CMT-2537 ordering guarantees, updated here for the 1000 ms Claude settle.

## Decision points touched

| Decision | Classification | Floor, arbiter and rationale |
|---|---|---|
| How long to wait after a Claude bracketed paste before the submit Enter (`postPasteDelayMs`, now 1000 ms) | judgment-candidate | Argued exemption from a live arbiter: a fixed settle time chosen from the old first-recovery time. The floor is the existing bounded recovery ladder (`verifyInjection` rungs, then `StuckInputSentinel`), which catches an Enter that still lands early; a too-long wait only delays submission by half a second. Live Claude timing is unmeasured, so the value stays a tunable constant, not a claimed invariant. |
| Whether the injected marker is still stranded in a Claude composer (`isMarkerStuckAtPrompt` Claude branch) | judgment-candidate | Pane evidence is a signal only. Floor: an unreadable or unfamiliar layout falls through to main's generic reader; recovery keys stay behind the busy, incarnation, in-flight and shutdown fences; at most four recovery actions, then a verify-only pass and the persistent sentinel. Conservative default: a visibly empty composer or a later answer means not stranded, so no extra key is sent. |

## Multi-machine posture

- Paste submission and composer reading act on the local tmux pane of the machine that hosts the session. machine-local-justification: hardware-bound-resource — the tmux server and its pane exist only on that machine; a session moved to another machine is injected and verified there by that machine's own SessionManager. No durable state, replication or cross-machine action is added.

## Maturation plan

- **dark-window:** none. This is a bounded fix on a delivery path that already runs on every agent; there is no flag to flip.
- **test-agent-live:** the fixture tests drive the real `injectMessage`, the `/pastes` route and `AgentServer` against a simulated Claude composer, including a dropped Enter, answered history, banner and bullet markers, and session rotation.
- **dev-agent-live:** Echo's machines from release. Read the `SessionManager.verifyInjection` and `SessionManager.verifyInjection.unsubmitted` degradation records after 24 hours.
- **graduation criterion:** over 24 hours on development agents, the `SessionManager.verifyInjection` recovery count for Claude panes does not rise against the previous 24 hours, the monitor tick's paste retries and `SessionManager.verifyInjection.unsubmitted` reports do not rise either (so a reader that stopped seeing drafts cannot pass), and no new unsubmitted report names a message that the transcript shows was answered.
- **fleet:** ships to the fleet with the next release; rollback is a revert.
- **ladder:** not applicable: a bug fix to the existing injection path with no feature flag or ladder entry.

## Open questions

*(none)*

## Testing

A private fixture (`tests/helpers/claudePasteSubmit.ts`) drives a simulated Claude composer from the real send-keys argv under fake timers, counting submit keys and degradation reports. It covers a paste that commits 750 ms after paste-end (submitted by the first Enter), an answered first message (no recovery keys, no report), a dropped first Enter on three multiline drafts (exactly one recovery key), three history and quoted-glyph frames (no recovery key), the per-framework submit sequences, and a busy draft followed by a session rotation. The same fixture runs through the authenticated `/pastes` route (integration) and through `AgentServer` (e2e). Further cases cover a banner-led agent message, a `- ` bullet, a trailing space dropped by capture-pane, a bordered composer under an answered turn, and an empty composer after an answer. Adjacent injection, verify, incarnation, CMT-2795 and observed-delivery tests run unchanged. The fixture's layout was checked against the line shapes of live Claude panes on the Studio (left-edge `❯` and `⏺`, unindented rules, a two-space status row, and a non-breaking space after an empty `❯`); no message content was read. A live paste into a real Claude pane has not been captured.

How often the extra half-second prevents a missed Enter on a live Claude installation remains unmeasured. A revert suffices for rollback; there is no migration or state change.
