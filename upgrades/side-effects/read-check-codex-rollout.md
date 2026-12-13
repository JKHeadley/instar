# Side-Effects Review — read check reads a Codex session's rollout

**Version / slug:** `read-check-codex-rollout`
**Date:** `2026-12-12`
**Author:** `echo (Claude Opus helper for Echo Bugs, CMT-4169)`
**Second-pass reviewer:** `Echo Bugs session (did not write this change; see below)`
**Change class:** correction — corrects: observed: on 12 Dec 2026 Codex recipients' messages stayed delivered for hours because the read check cannot read a Codex session log, so a real missed message is never reported — surface: a message a Codex session never took in is reported to its sender

## Summary of the change

Tier 1, stacked on `read-check-ended-other-framework` (CMT-4168). In src/messaging/recipientTranscriptRead.ts:

- `findLiveCodexRollout(threadId, startedAt, homeDir)`: candidate homes are `~/.codex` plus every `~/.codex-*` directory; in each it lists only the day folders for the local start day and the day before and after, for `rollout-*-<threadId>.jsonl`, and returns the most recently written match or null. The thread id must be UUID-shaped and the start time parseable, else null. Harm prevented: walking a sessions tree of thousands of files on every check; a stale copy in a backup or old account home answering instead of the live file.
- `findSessionTranscript(session, projectDir, homeDir)`: picks the Codex finder for `codex-cli`, the existing Claude finder otherwise. Harm prevented: adding branches to the giant server.ts function (TS2563 limit); server.ts changes one call and one import name.
- `ReadCheckSession` carries `startedAt` (the session record already has it; the server passes records straight through, so no server.ts change is needed for it).
- `recipientReadVerdict`: a running Codex session with a thread id asks `transcriptRead` like a Claude one, but only a positive answer counts while it runs: Codex writes input typed during a turn to the rollout only when the turn ends, so its absence mid-turn is cannot tell, never not read (otherwise a turn longer than 5 minutes would get the message typed again and then a false notice). An ended Codex record returns its `transcriptRead` answer as is (true, false or null); it is never turned into "not read" when the rollout cannot be found. Any other framework, or a Codex record without a thread id, answers null. CMT-4168's pruned-record fallback is kept: with no record, a non-Claude session now under the name means cannot tell.

Cost: per read check on a Codex recipient, one listing of the home directory and up to three day-folder listings per Codex home, plus one stat per match. Bounded, and the check runs only on delivered messages older than 5 minutes. The scan of the file itself is the existing bounded tail scan (32 MiB cap).

## Decision-point inventory

- Read verdict, running Codex session — modify — null becomes read when the rollout holds the id; otherwise still null.
- Read verdict, ended Codex record — modify — null becomes the rollout's answer (null when not found).
- Running/ended other framework, Claude sessions, no pin, pruned record — pass-through — unchanged.

---

## 1. Over-block

A Codex session whose rollout was written since delivery and does not hold the id gets one resend and then a not-delivered notice, as a Claude session does. A false "not read" needs the rollout to be found, written since delivery, and lack the id in the scanned tail; the id is injected verbatim into the user turn (checked on a real rollout). If Codex ever rewrote the injected text (wrapping, escaping) the id would still match as a plain substring unless it were split, which it is not.

## 2. Under-block

Rollout not found (start more than a day off the folder date, an unusual home name, no `startedAt` on a legacy record): cannot tell, today's behaviour. A Codex session idle since delivery: cannot tell (unchanged scan rule).

## 3. Level-of-abstraction fit

The finder sits next to the Claude finder in the module that owns the read check; the shared `resolveFrameworkTranscriptPath` Codex walk (only `~/.codex`, whole tree) is left alone for its other callers.

## 4. Signal vs authority compliance

- [x] No new authority: the same verdict feeds the same retry manager; no new action type.

## 4b. Judgment-point check

Deterministic file read; unknown keeps today's behaviour.

## 5. Interactions

- DeliveryRetryManager.checkRead: true marks read, false resends once then fails with a notice, null changes nothing (unchanged consumer).
- CMT-4168: an ended Codex record now answers from its rollout. A rollout written after delivery that lacks the id bounces, which is correct; old messages answered hours before a restart hold their id in the rollout and so answer read, not the 12 Dec false flood.

## 6. External surfaces

No route, config or state change. Senders to Codex sessions now get read marks and, for real misses, a resend and a notice.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change beyond notices for real misses.

## 7. Multi-machine posture

Machine-local: reads local session records and local Codex homes for messages delivered on this machine.

## 8. Rollback cost

Pure code: revert. No state written.

## Seen before

Searched: git grep over upgrades/ for "read check", "delivered-means-read", "recipientTranscriptRead" and "codex rollout"; git log on origin/main for "rollout" in src/messaging and FrameworkSessionStore.ts.
Found: 2026-12-08 delivered-message-must-be-read (rung 6 part B, Claude only: "Codex and other frameworks keep today's delivered means typed"); 2026-12-12 read-check-ended-other-framework (CMT-4168, an ended non-Claude session answers cannot tell; names this follow-up). No earlier Codex rollout read.
Differs: both earlier changes left Codex at cannot tell; this one reads the Codex rollout so Codex gets a real verdict.

---

## Conclusion

Ready for the non-author read and the screen. Narrow tsc on recipientTranscriptRead.ts and the test file: clean. With server.ts included: no error in server.ts; one error in the untouched src/messaging/slack/SocketModeClient.ts from the borrowed node_modules' type versions.

## Second-pass review

Non-author read by the Echo Bugs session on 12 Dec 2026 (the code was written by a separate helper session). One change made: a running Codex session originally answered not read whenever its rollout, written since delivery, lacked the id. Codex queues input typed during a turn and writes it to the rollout only when the turn ends, so during any turn longer than 5 minutes that would have typed the message a second time and then sent its sender a false not-delivered notice. A running Codex session now counts only a positive read; an ended one answers from its rollout. Confirmed: the finder lists only three day folders per Codex home and never walks the tree; a malformed id or missing start time answers null; the server.ts edit adds no branch; CMT-4168's pruned-record fallback is kept; the older cannot-tell tests keep their intent with gemini-cli.

## Evidence pointers

- Real rollout: `~/.codex-followme-codex-adriana/sessions/2026/12/11/rollout-2026-12-11T23-19-13-01a2691e-c2f4-73c3-a891-a5f529a076e3.jsonl`, id 14ebde24-... on line 8738 (response_item, role user); session started 07:19 UTC 12 Dec, local day 11 Dec.
- Tests: tests/unit/delivered-means-read.test.ts — `findLiveCodexRollout` describe (found in a per-account home and holds the id -> read; written since delivery and lacks it -> not read; wrong day / bad id / no start -> null; day-before folder searched; backup home older copy loses to the newest; a Claude session never looks in Codex homes) and recipientReadVerdict (running Codex asks its rollout and counts only a positive read; Codex without thread id null; ended Codex true/false/null from its rollout; other framework null without asking).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a code verdict change).
