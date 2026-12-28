- **Harm:** An agent can run on several machines, and one of them leads: it reads your messages and answers them. After a planned restart the machine that led before asks the others and then takes up its lead again. Another machine may have taken over in the meantime. Then exactly one of the two has to go on, so that each message gets one answer.
- **Smallest change:** The restarted machine now looks for another leader at every step of coming back: after its first question, before and after it announces itself, and when a confirmation arrives late. If it finds one, it steps back and stays back until the lead of the other one has ended. 29 new lines in one file, 11 removed.
- **Left out on purpose:** Nothing changes for a machine that leads and keeps leading. How two leading machines settle it between them, how long a lead lasts, and how fast a restarted machine comes back all stay as they are.

# Side-Effects Review — Group: after a restart a machine steps back when another one already leads

**Version / slug:** `group-step-back-when-another-leads`

**Change class:** correction — corrects: observed: in a test, a machine that comes back after a restart looked for another leader at one step only. — surface: which machine of an agent leads after a restart.

## Summary of the change

A machine that comes back after a restart looks for another leader at every step, steps back when it finds one, and does not return while that one leads.

## Composition

The single member is upgrades/side-effects/step-back-when-another-leads.md, with its plain record upgrades/side-effects/step-back-when-another-leads.eli16.md and its release fragment upgrades/next/step-back-when-another-leads.md.

## Decision-point inventory

May this machine lead again now? Not while another machine's own signed and valid lead carries the same or a newer number.

## 1. Over-block

An ordinary restart of two machines shortly after each other is not held back; 48 such restarts were simulated, none took longer than before. Only if two machines already led under the same number and then both restart, each waits until the lead of the other ends. That usually takes up to about four minutes and at most ten, in which no machine leads and messages wait.

## 2. Under-block

A machine that cannot be reached at all cannot be seen. That is unchanged, and its lead is settled when the connection is back.

## 3. Level-of-abstraction fit

Simplest sound route: The change stands in the one class that decides about the lead. All callers get it without a change.

## Framework generality

The same for every framework. The lead belongs to the server and not to a session.

## 4. Signal and authority

No authority is added. A machine can only step back by this change, never take over. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The existing rule for two machines that both lead stays responsible for them. A lead that was stepped back from is removed from memory as well as from disk.

## 6. External surfaces

None is changed.

## 7. Multi-machine posture

This is about several machines of one agent. Each machine decides for itself from the signed answers of the others. The form of these answers is unchanged, so machines with an older version need no change. With one machine nothing happens here.

## 8. Rollback cost

Reverting brings the old behaviour back. No stored form changes.

## Conclusion

Coming back after a restart now has one answer to the question who leads, at every step. In the coming exercise two machines come together again after a cut: one leader must remain within seconds, and one test message must be answered exactly once.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. It starts no loop. Stepping back happens once per restart, and afterwards the usual look continues.

## Evidence pointers

tests/unit/LeaseCoordinator-plannedRestartContinuity.test.ts. In the coming exercise two machines come together again after a cut: one leader must remain within seconds, and one test message must be answered exactly once.

## Seen before

- **Searched:** every place that takes up a lead, renews it, confirms it late or gives it up, and the tests of all of these.
- **Found:** the question for another leader existed. It was asked once, at the beginning.
- **One question instead of several:** the same function is now asked at each step. No second rule about who leads is written.
- **Kept:** a newer lead always wins, as before.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; both are answered here.

- **Several machines and a broken connection.** Right that a machine that cannot be reached cannot be asked. This change does not alter how that is settled: when the machines see each other again, the existing rules decide, and the number of the lead decides first. The change covers the time in which the other machine's signed lead is known, and there a restarted machine now steps back at every step.
- **The user comes first (a wait after two restarts).** Right that both can wait, and the record says so with its length. It needs two things together: both machines led under the same number, and both restarted while the lead of the other was still valid. A rule for who goes first would end this wait sooner, but it would let a machine lead while the signed lead of another is still valid, and it would be more code in the place that must stay simplest. An ordinary restart of two machines is not affected: in 48 simulated ones none took longer than before.

## Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head c385b28f733e3a91d4fc968a679c0362bd9839b7

1. A machine that leads is untouched: every new stop first asks whether this machine is not leading, and only the coming back after a restart ends on another leader.
2. Another leader is only another machine's own valid and signed lead with the same number. An old lead that a third machine repeats does not count.
3. Both ways back into the lead are closed while the other one leads: renewing and claiming.
4. A confirmation that is still on its way counts for nothing once the machine has stepped back.
5. A newer number wins as before.
6. A machine that is held back sends no notice of leaving while the other one leads. That does no harm.
7. An ordinary restart of two machines does not meet the wait described in this record. This was read in the code and simulated, not tried on real machines.
8. The reader asked for the long list of tests to be green. It is: 1192 cases in 101 files.
9. Kept as a note, nothing held for it: while a machine is held back, only one log line says why.
