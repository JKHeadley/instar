# Side-Effects Review — Group: agent-token requests record their caller, reminders and refusals say what happened, the 409 check sees this machine, and retry history and unattended sign-in repair hold

**Version / slug:** `group-caller-record-reminders-refusals-and-repairs`

**Change class:** capability — ladder: not applicable: an always-on hourly record of agent-token callers that has no switch to ship dark, grouped with five corrections each named in its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Every agent-token request, accepted or refused, is counted per caller in an hourly machine-local record file, so an exposed token shows whether it was used and from where | auth-caller-record.md | the six members in one union screen on the Mini on the group 62 head: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file |
| A settings question reminder looks the question up in the conversation it was asked in, and a reminder sent to the wrong conversation says so instead of reporting the question closed | profile-question-reminder-conversation.md | the six members in one union screen on the Mini on the group 62 head: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file |
| Equal-tree retry history survives a restart when the same process proved it from a clean origin, so a late green is no longer refused as retry history unknown | local-verify-retry-history-restart.md | the six members in one union screen on the Mini on the group 62 head: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file |
| A message a Codex session refused before anything was typed reaches its sender as refused before typing, not as possibly arrived | codex-refusal-reported-as-refused.md | the six members in one union screen on the Mini on the group 62 head: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file |
| The poller count and the nobody-polling check read this machine's recent Telegram 409 evidence instead of a fixed false | nobody-polling-409-evidence.md | the six members in one union screen on the Mini on the group 62 head: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file |
| An unattended machine repairs an account whose profile binds a backup code on the fixed server-side driver, with the backup code withheld by construction | relogin-unattended-backup-code-withheld.md | the six members in one union screen on the Mini on the group 62 head: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** stacked on group 62 after it lands, by readiness; the reminder and the 409 change both touch the routes file in separate handlers and merge clean
- **Before READY:** the six members in one union screen on the Mini on the group 62 head, including the users of both routes changes: unit 643 of 643 in 10 files, integration 95 of 95 in 5 files, end-to-end 5 of 5 in 1 file

## Self-action
unbounded-self-action: none; none added: the caller record is written on a timer from requests the server already answers, four corrections change only what is reported or restored, and the unattended sign-in repair lets a backup-bound account repair without a tap under the existing admission, attempt cap, slow-retry and breaker limits.

## Signal vs authority
No authority added: the caller record only records, the reminder and refusal changes only report, the 409 read only informs the poller count, the retry history only restores what the same process proved, and the unattended repair withholds the backup code by construction.

## Multi-machine posture
Each machine gets the changes with its next update; the caller record, the 409 evidence and the retry history are per machine and never shared; the unattended repair runs only on a machine in unattended mode.

## Rollback cost
Revert the commit: the caller record stops and its log files stay inert, reminders and refusals go back to their earlier wording, the poller count reads no 409 again, retry history is saved as before, and affected accounts go back to approval taps. Merging needs no restart; installing needs the normal restart. No migration.

## Framework generality

Framework-generality for src/messaging/MessageDelivery.ts (member 6f267fd2): the change routes through the framework abstraction and holds for all current and future frameworks. MessageDelivery only reads an optional flag, consumeRefusedBeforeTyping, which SessionManager.rawInject sets when it refuses before typing into the pane. The confined-pane and shutting-down refusals apply to every framework, claude-code, codex-cli and gemini-cli alike; the journal and verify refusals are on the codex-cli path. A session manager or future framework without the optional method keeps the earlier outcome-unknown report, and nothing is retried differently for any framework.

## Seen before

- **Searched:** each member record and the main history of the touched files
- **Found:** 14 Dec 2026 and the days before: an exposed agent token left no caller trace, a reminder reported an open question closed, green checks were refused after a restart, a refused message read as possibly arrived, the poller count read a literal false, and an unattended repair asked for a tap
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Gap Fixes (Echo), independent non-author of the group record: read the group 63 record lines against members 1131a4ca, caddfe2f, 53d7cdee, 6f267fd2, d054c50a and e126b2f3 and their own records; the group lines say what the six members do and no more, and the one override adds only an evidence form; CONCUR.
