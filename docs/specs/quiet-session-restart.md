---
title: "A session that goes quiet with a message waiting is restarted once"
slug: "quiet-session-restart"
author: "Echo (Small Failures)"
parent-principle: "Judgment Within Floors"
review-convergence: "2026-12-30T02:34:45.497Z"
review-iterations: 1
review-completed-at: "2026-12-30T02:34:45.497Z"
review-report: "docs/specs/reports/quiet-session-restart-convergence.md"
related-work-review-sha256: 6379f8c6eb0918b0dd3143aa92f10fec273b5d07ab16cce7170f367af7fe171b
cross-model-review: "codex-cli:gpt-6.3-astra"
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Echo (Small Failures) as the author agent, after reading the convergence report. Basis: one design round with six inside lenses, an outside reading by Codex and a second reading by Claude, every design finding answered; the code read and passed by Machine Stewardship, who built none of it. The spec changes neither the constitution nor the protected list."
---

# A session that goes quiet with a message waiting is restarted once

**Status:** draft for review. Tier 2: the change ends and continues a live session by itself.

## Problem statement

A person writes, the session takes the message and then stops. No answer comes, and nobody does anything about it.

Measured on 29 December 2026 on a test agent, on Telegram, with invented sentences and a stand-in for the session program: six conversations of this kind were watched for 30 minutes or longer, and none was started again. SessionMonitor called each of them "unresponsive" after ten minutes and then had only one action, a triage that is switched off on an ordinary install. The ordinary refresh, called by hand on four of them, kept the conversation in all four, handed the waiting message over exactly once, and an answer came after 15 to 33 seconds. So the repair existed and nobody called it.

## Proposed design

SessionMonitor already looks at every bound conversation once a minute and marks it "unresponsive" when a person's message has had no answer for ten minutes. At that point it now asks whether the session has gone quiet. If so, it calls the ordinary refresh, once for that message.

The question is answered in three steps. Each step can only end the matter in favour of leaving the session alone.

1. **Is a restart still wanted?** The message is younger than a day. This machine owns the conversation. The session is the one bound to it and is not just starting. The person has not stopped it since the message. No answer has gone out since the message. This message has not had its restart.
2. **Does everything stand still?** The session is not protected. The screen has not changed for five minutes. The session has not written to its own record (its transcript) for five minutes. It runs no program at that moment. No menu is open on its screen. A fact that cannot be read counts as "not still".
3. **Has it stopped?** The model that already judges silent conversations reads the last 40 lines of the screen, is told that it sees only these, and is told each measurement by itself: how long the screen has stood still, when the session last wrote to its record, and that no program runs right now. It has one new answer, `gone-quiet`, which is meant only for a message that calls for an answer or for work, not for a mere thank-you. Only `gone-quiet` or the older `message-not-delivered`, with a confidence of at least 0.8, counts as yes.

After a yes, steps 1 and 2 are asked again, and the screen must be the same text as before. Then the message's time is written to a small file, and only after that the refresh is called. The refresh gets step 1 and the look at the session's record once more as its `beforeKill` check, so a stop, an answer or new work that arrives in between still wins. It gets no force and no caller class. Where its own check for running work is switched on, it refuses a busy session as well; where that is off, the checks here are the only ones.

The refresh continues the same conversation. On Telegram it brings the waiting message with the history by itself, and the message is not typed a second time. On Slack the refresh brings no message. There the person's unanswered messages are written into the first text of the new session, by the part that already does this after a repaired sign-in (`buildKeyRecoveryPrompt`). If none is found there, nothing is restarted.

For one message the model answers at most three times, at least ten minutes apart. A call without an answer does not count and is repeated after ten minutes, at the longest until the message is a day old. The count is kept in memory and starts again with the server. In one pass of the monitor only one conversation is put to the model, so a slow or absent model holds up the look at the others by one question at most.

Continuing the same conversation is the reason why this may act although work can already have been done for the message: the new session has the whole record of what was done and goes on from there. Nothing is run again by the program itself. This departs on purpose from two rules of the design it extends: that nothing is repeated by itself when it is unknown what was done, and that an action waits until each class of answer has been measured. The reason for the first is the record. The reason for the second is that a stopped session is never started again otherwise, and that the only act is the ordinary refresh, once.

### Files

- `src/monitoring/quietSession.ts` (new): the facts of step 2 and the reading of the model's answer.
- `src/monitoring/SessionMonitor.ts`: steps 1 to 3, the note, the call.
- `src/monitoring/neverSilent/ConversationSilenceJudge.ts`, `NeverSilentStore.ts`: the answer `gone-quiet`.
- `src/monitoring/neverSilent/neverSilentWiring.ts`: the judge can be asked about one session.
- `src/core/claudeKeyRecovery.ts`: the text with the unanswered messages gets a third reason, and `quietRestartPrompt` says when it is needed.
- `src/commands/server.ts`: connects them with the ordinary refresh.

### What the check reads (symbol and state)

- **Symbol:** a screen and a record that have not changed for five minutes, and no program running at the moment of the look, while a message waits.
- **State it stands for:** nobody is working on an answer.
- **Can the symbol be there without the state?** Yes: a session that waits for the model's first words, or for a helper it has started, shows little. This is why the symbol alone never restarts: the model reads the screen, and the record is read again right before the end.
- **Can the state be there without the symbol?** Yes: a screen that stands still while it still shows the sign of work. It is left alone. This is a known gap.
- **Corroboration:** the record is written by the session program, the list of running programs by the operating system, the screen by the terminal. They are read separately.
- **Unmeasurable:** a missing screen, record or program state, an unreachable model, an unsure answer and a damaged note all mean that nothing is restarted. A damaged note is said in the log at every look, once a minute at most and only while a message younger than a day waits; it is written in one piece, so damage needs a fault of the disk.

### Brakes

- Once for a message. The note is written before the refresh, whole or not at all, and is read after a restart of the server. If it cannot be written, nothing is restarted.
- If the refresh refuses, no new session was started and the note is taken back. The message keeps its one restart, and the three answers of the model are the limit.
- The refresh keeps its own limit on how often a conversation may be started again.
- A new message of the person opens the question anew. So a session that goes quiet on every message is restarted once for each message, inside the limit of the refresh.

### What the person sees

No new sentence. The answer comes late instead of never. The line after five minutes that an answer is still missing comes as before. This is a repair before a notice: the notice parts are unchanged and still speak when the repair does not help.

## Decision points touched

- Has the session stopped with the message unanswered? — judgment-candidate; floor: only a session on which every fact of steps 1 and 2 holds is ever put to the model, and the only possible act is one ordinary refresh; arbiter: the existing silence judge, which reads the screen; fallback: no model or an unsure answer means the session is left alone, as today.
- How long must everything stand still before the model is asked (ten minutes without an answer, five without a change)? — judgment-candidate; floor: the time decides nothing about the session, it only opens the question; arbiter: the silence judge, which is told the measured minutes; fallback: a session that changes anything starts the time again.
- How sure must the model be (0.8)? — judgment-candidate; floor: 0.8, the mark the design it extends sets for acting, higher than the 0.7 for telling; arbiter: the silence judge; fallback: below it, the session is left alone.
- How often is a session restarted for one message (one restart that happened)? — invariant; basis: irreversible-consequence; evidence: a restart ends whatever the session still had in work, which no later step brings back, and a second silence on the same message shows that a restart does not help there.
- How often does the model answer for one message (three times, ten minutes apart)? — judgment-candidate; floor: each question is allowed only while every fact still holds; arbiter: the silence judge, asked again because a screen can become clearer; fallback: after the third answer the notice parts go on as today. A model that cannot be reached uses up none of them.
- Is the restart written down before it happens? — invariant; basis: irreversible-consequence; evidence: a restart that is not written down is repeated after a restart of the server, and each repetition ends work again.
- How old may the message be (a day)? — judgment-candidate; floor: the same age at which SessionMonitor's repair for ended sessions stops (`DEAD_RECOVERY_MAX_AGE_MS`), so both agree on which messages are still open; arbiter: the person, whose next message opens the question anew; fallback: an older message is left as today.

## Multi-machine posture

- The restart — machine-local-justification: hardware-bound-resource. The screen, the programs and the record of a session can be read only on the computer that runs it. A conversation that belongs to another computer is left to that computer, which runs the same part.
- The note "restarted for this message" — machine-local-justification: hardware-bound-resource. It records a restart of a session process that can exist only on that computer. When a conversation moves, the new computer starts a new session, so the old note concerns nothing there. At worst one more restart follows for a message that had one on the other computer: that session is another one, on another computer, and its silence is a new fact.
- Words, links and notices to a person: none are added.

## Frontloaded Decisions

- One restart for a message, by the ordinary refresh, never fresh and never forced: decided before the build.
- Without a model nothing is restarted: decided before the build. An agent whose only account is the one that is stuck, and which has no second way to ask a model, therefore does not get this repair.
- Monitor passes never overlap (a pass that is still running makes the next one be skipped), so two looks cannot claim the same restart. In one pass only one conversation is put to the model.
- A receipt ("I'm looking into it") counts as an answer here. A receipt followed by 30 minutes of silence was looked for in four weeks of records and is rare. It gets no part of its own; the count is repeated weekly.
- A screen that stands still with the sign of work on it is left alone: it is rare in the same records and cannot be told apart from real work safely.
- A timer that a session has set only inside itself ends with the restart, as with every restart today. Such a timer cannot be read from outside, so it cannot be carried over. It is accepted because the session has then left a person without an answer for ten minutes; the conversation itself, which says what was planned, is kept.
- Rollback: revert the commit. The note file stays behind, unused and harmless. No setting, hook or template changes, so no migration.

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** the mute conversation and the 33-minute worker of the trial of 29 December 2026 are run again on the test agent with this change, before it lands: the mute one is restarted once and answers, the worker is not touched.
- **dev-agent-live:** the agent that develops the program runs it first. Every restart of this kind is recorded with the reason `quiet-with-message-waiting` and is read by hand for seven days.
- **fleet:** the next release carries it; nothing is switched on separately.
- **graduation criterion:** in seven days no restart ended a session that was working, no message was handed over twice, and an answer followed at least one of these restarts. The count of each is kept: restarts, answers after them, refusals. Seven days without a single restart prove nothing; then the look goes on until there was one, at the latest 30 days after the landing. If there was none by then, it is decided whether the part is still needed.
- **dark-window:** none. The part acts only on a conversation that is already silent.
- **ladder:** not applicable: a repair with no switch to climb.

## Tests

- Unit (`session-monitor-quiet-restart.test.ts`, 10 cases): restarted once and not again, also after a server restart; four signs of work over 33 minutes; no clear answer of the model; a model that cannot be reached; two quiet conversations, one question in one pass; a refused restart; five kinds of conversation that are left alone; a stop or a moving screen while the model reads; a record that is written again right before the restart; a note that cannot be written.
- Unit (`claudeKeyRecovery.test.ts`, 1 case): what Slack is handed, that nothing found means no restart, and that Telegram gets no second copy.
- End to end (`never-silent-alive.test.ts`): the judge behind the real wiring is asked about one session.
- Without the change ten cases fail.
- Not tried live: the restart of a Slack conversation. The trial covered Telegram.

## Related work

```related-work-json
{
  "observedAt": "2026-12-30T02:07:34Z",
  "paths": [
    "src/monitoring/SessionMonitor.ts",
    "src/monitoring/quietSession.ts",
    "src/monitoring/neverSilent/ConversationSilenceJudge.ts",
    "src/monitoring/neverSilent/neverSilentWiring.ts",
    "src/core/claudeKeyRecovery.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "SessionMonitor",
    "unresponsive",
    "refreshSession",
    "ConversationSilenceJudge",
    "silent conversation",
    "went quiet"
  ],
  "semanticScope": "What notices that a living session has stopped with a person's message unanswered, and whether anything already starts it again.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "GET /projects on the developing agent returned no entry on 29 December 2026.",
      "locator": "evidence:studio-get-projects-20261230T0207Z",
      "matchCount": 0,
      "matches": [],
      "limit": "Literal match on names, titles and headers (no literal match is not proof of no related work); backed by reading the parts that watch, restart and judge sessions, and by a non-author who read the change."
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "git grep over docs/specs on main for the names above; the hits that treat a silent or stopped session were read by title and scope.",
      "locator": "repo:docs/specs/never-silent-conversation.md",
      "matchCount": 4,
      "matches": [
        {
          "ref": "repo:docs/specs/never-silent-conversation.md",
          "decision": "extend",
          "reason": "It judges why a conversation is silent and tells the person. Its judge is asked here as well and gets one new answer; its notices stay as they are."
        },
        {
          "ref": "repo:docs/specs/silently-stopped-trio.md",
          "decision": "set-aside",
          "reason": "It covers sessions that stopped at a wall or a socket error and is keyed on those signs. A quiet session shows no such sign."
        },
        {
          "ref": "repo:docs/specs/SESSION-TRIAGE-AGENT-SPEC.md",
          "decision": "set-aside",
          "reason": "The triage of an unresponsive session is a separate, larger helper that is switched off on an ordinary install. It stays and runs after this check if it is switched on."
        },
        {
          "ref": "repo:docs/specs/context-wedge-sentinel.md",
          "decision": "set-aside",
          "reason": "It repairs a damaged transcript with a fresh conversation. Here the conversation is healthy and must be kept."
        }
      ],
      "limit": "Literal match on names, titles and headers (no literal match is not proof of no related work); backed by reading the parts that watch, restart and judge sessions, and by a non-author who read the change."
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "gh pr list, state open, searched for 'session monitor', 'silent conversation restart' and 'SessionMonitor': no hit.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": [],
      "limit": "Literal match on names, titles and headers (no literal match is not proof of no related work); backed by reading the parts that watch, restart and judge sessions, and by a non-author who read the change."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "git log on main since 2026-12-22 for SessionMonitor.ts, neverSilent/ and SessionRefresh.ts: 13 commits. The five that change what is restarted or told are listed; the others change wording or sign-in handling.",
      "locator": "https://github.com/JKHeadley/instar/commits/main/src/monitoring/SessionMonitor.ts",
      "matchCount": 5,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5667",
          "decision": "reuse",
          "reason": "It starts a session a second time that never came to life. Its rule that nothing is typed twice is kept; it ends where a session lives, which is where this begins."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5672",
          "decision": "reuse",
          "reason": "It tells the person after five minutes that an answer is missing. The line stays and does not count as an answer here."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5310",
          "decision": "reuse",
          "reason": "A conversation the person stopped is not started again. The same reading of the stop is asked here, also right before the restart."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5290",
          "decision": "reuse",
          "reason": "A conversation of another machine is not revived. The same ownership reading is asked here."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/5403",
          "decision": "set-aside",
          "reason": "It holds back a session left behind after a move. This check leaves conversations of another machine alone already."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "GET /initiatives (3594 items) searched by title for silent, mute, unresponsive, stopped answering and session refresh. One hit concerns the restart used here; the others concern jobs, files and media.",
      "locator": "evidence:studio-get-initiatives-20261230T0207Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "feedback-104bf34e-09f1-4bcd-931f-a1ff4baca59a",
          "decision": "extend",
          "reason": "A refreshed Slack session did not get the waiting message. This change hands it over for its own restart; the other callers of the Slack refresh stay as they are and the report stays open for them."
        }
      ],
      "limit": "Literal match on names, titles and headers (no literal match is not proof of no related work); backed by reading the parts that watch, restart and judge sessions, and by a non-author who read the change."
    }
  }
}
```
