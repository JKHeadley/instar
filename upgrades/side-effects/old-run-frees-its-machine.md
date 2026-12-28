# A finished test run of an older version no longer blocks its machine: side effects

**Change class:** correction — corrects: observed: on 28 December 2026 a test machine had finished a run that was sent before the server changed its version, and for seven minutes it got no further run, because the finished run was neither taken in nor given up — surface: the taking in of finished test runs from another machine

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts. Test file: tests/unit/localVerify/peerWorksThroughRestart.test.ts.

- **Harm removed.** Changes are tested on other machines before they land. When the server gets a new version while such a run is under way, the result can never count, because it was made with the old rules of testing. The server had a refusal for exactly this, but the finished run never reached it. Before the refusal it asks whether the pull request is still open, and that question throws its own answer away when the versions differ. So the server asked again and again, the place on the machine stayed taken, and no other change was tested there.
- **Smallest change.** When a finished run was sent under another version or other rules, the question about the pull request is left out. The run goes straight to the refusal that exists already: it is given up and its change waits for a new run.
- **Left out on purpose.** A result of another version never counts, green or red. A run that is still going on, and a machine that does not answer, are treated as before. Pairs of runs, stacked starts and every other refusal are not touched.
- **Over-block and under-block.** A run that was nearly right is done once more, as the rule for a new version already asks. No other work is repeated.
- **Failure.** If the machine does not answer, or says that it still runs, the place is kept as before. An attempt is given back once for each change; a second time it is spent, so a change cannot go round without end.
- **Does the server wait?** Less than before: one question to the code host falls away, and the machine is free with the next round.
- **Layer and authority.** No decision is new. The existing check of version and rules keeps the only word on whether a result counts. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line decides. The other machine is not asked for anything new and needs no change.
- **External surfaces.** No page and no message to a person is changed.
- **Rollback.** Reverting brings the question back before the refusal. No stored thing changes its form.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that takes in or gives up a run on another machine, and every place that compares the version of a run with that of the server.
- **Who calls it:** the round that asks the machines for their results, and the quick question between two rounds.
- **Reused:** the refusal for a different version or different rules, the giving up without a failure, and the rule that gives an attempt back once.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named two points; both are answered here.

- **Judgment within floors.** Kept. That an attempt is given back once for each change is not a new limit. The design paper on runs that go on through a restart sets it and gives the reason: two updates while one change waits are rare, and a second one means that something repeats. After that the change is tested on the leading machine, as today, so it is never lost. This change uses the same limit for the same reason.
- **No deferrals.** Kept. That the place is free and the change waits for a new run is shown before the landing, on the real service over a restart. The look after the installation repeats it on running machines, reading only; it has an owner outside this record.

## Framework generality

The same for every framework: test runs belong to the server, not to a session.
