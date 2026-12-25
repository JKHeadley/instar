# A server that is stopped and started again keeps the lead without waiting for a sleeping machine: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the start of 1.3.2557 took 107.6 seconds, 64 of them waiting for one silent machine — surface: the agent answers again about a minute sooner after an update

Tier 1. Files: src/core/LeaseCoordinator.ts, src/core/MultiMachineCoordinator.ts, tests/unit/LeaseCoordinator-plannedRestartContinuity.test.ts, tests/e2e/planned-restart-keeps-lead-boot-path.test.ts, docs/specs/planned-restart-keeps-lead.md, upgrades/next/stop-keeps-lead.md (release note).

- **Harm removed.** One start seen, 64 seconds without an answer for the user. It repeats at every start from outside while one known machine is silent; installations are planned every two hours.
- **Smallest change.** The first step of the shutdown handler calls the existing extension when no restart was announced. No new state, no new message, no new setting.
- **Left out on purpose.** The three questions over 45 seconds stay for every start without a valid extension. No machine is taken out of the question because it is silent.

## Review

- **Two leaders at once.** Not made possible by this. The same epoch is renewed, never a new one claimed. At the start one live peer must answer with a verified identity and without a newer epoch; a newer epoch wins. Both are tested.
- **Over-block and under-block.** A machine that does not lead writes nothing. Nor does one that still leads but was just made observe-only: the announced and the unannounced way now ask the same condition, tested through the real coordinator. With the switch off nothing changes. If the process is killed before the step, the start asks as before.
- **A stop for good.** The lead then stays reserved for the window (233 seconds on the machine measured, instead of what is left of 180). Another machine takes over up to about two minutes later than today. For a machine that is switched off on purpose this is accepted.
- **Time at shutdown.** One signature and two small files, written before the first await. The message to the others is sent and not waited for.
- **Layer and authority.** See docs/signal-vs-authority.md. The lease rules decide as before; this only supplies the record they already read.
- **Interactions.** An announced restart is left as it is, tested. The specification said that the exit does bookkeeping only; its reason was the kill three seconds after an announced restart. That restart still needs nothing from the exit; the sentence is amended in this change.
- **External surfaces.** None beyond the existing lease renewal to the peers.
- **Multi-machine posture.** It is the lease of the pool; each machine extends only its own.
- **Migration.** None. It takes effect at the first stop of a server that already runs this version.
- **Rollback.** Revert the commit. A record left behind expires by itself.
- **Test runs.** Without the repair exactly two cases fail: "keeps the lead with one answering peer; a sleeping one is not waited for" (unit, 40 of 41 pass) and "a stop nobody announced extends the lead, but not on a machine just made observe-only" (end to end, 10 of 11 pass). With it 210 unit, 9 integration and 23 end to end cases of 19 files pass, none skipped. The list of that run also named one helper file that holds no test.
- **Overview.** docs/specs/planned-restart-keeps-lead.eli16.md names the added case too.

## Seen before

- **Searched:** every use of stampContinuityExit and beginPendingRestart, the specification and its tests.
- **Found:** the extension exists for every restart written as a request.
- **Differs:** a stop by a signal or launchctl writes no request.

## Constitution check

One run on the full text, 112 standards, one finding.

- **Judgment Within Floors.** The 233 seconds are not set by this change. The existing extension works out its window from the lease time and the measured starts of this machine, with a floor and a ceiling; the number here is only what it gave on the machine measured. A shorter window would end before a slow start does, and then the lead would be free while the machine is coming back.

## Framework generality

The lease belongs to the server and does not depend on the program in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
