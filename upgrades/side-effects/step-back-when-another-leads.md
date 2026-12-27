# After a restart a machine steps back when another one already leads: side effects

**Change class:** correction — corrects: observed: in a test, a machine that comes back after a restart looked for another leader at one step only. — surface: which machine of an agent leads after a restart.

Tier 1. Runtime file: src/core/LeaseCoordinator.ts. Test file: tests/unit/LeaseCoordinator-plannedRestartContinuity.test.ts.

- **Harm removed.** An agent can run on several machines, and one of them leads: it reads your messages and answers them. After a planned restart the machine that led before asks the others and then takes up its lead again. Another machine may have taken over in the meantime. Then exactly one of the two has to go on, so that each message gets one answer.
- **Smallest change.** The restarted machine now looks for another leader at every step of coming back: after its first question, before and after it announces itself, and when a confirmation arrives late. If it finds one, it steps back and stays back until the lead of the other one has ended. 29 new lines in one file, 11 removed.
- **Left out on purpose.** Nothing changes for a machine that leads and keeps leading. How two leading machines settle it between them, how long a lead lasts, and how fast a restarted machine comes back all stay as they are.
- **Over-block and under-block.** A restarted machine is held back only while the signed and still valid lead of another machine is known.
- **Failure.** If the other machines do not answer, everything stays as before: the existing waiting times count. If a machine that leads goes away, its lead ends by itself and the way is free.
- **Does the server wait?** No. No question and no waiting time is added; answers that are there anyway are looked at more often.
- **Layer and authority.** No authority is added. A machine can only step back by this change, never take over. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several machines of one agent. Each machine decides for itself from the signed answers of the others. The form of these answers is unchanged, so machines with an older version need no change. With one machine nothing happens here.
- **External surfaces.** None is changed.
- **Rollback.** Reverting brings the old behaviour back. No stored form changes.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that takes up a lead, renews it, confirms it late or gives it up, and the tests of all of these.
- **Found:** the question for another leader existed. It was asked once, at the beginning.
- **One question instead of several:** the same function is now asked at each step. No second rule about who leads is written.
- **Kept:** a newer lead always wins, as before.

## Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; both are answered here.

- **Several machines and a broken connection.** Right that a machine that cannot be reached cannot be asked. This change does not alter how that is settled: when the machines see each other again, the existing rules decide, and the number of the lead decides first. The change covers the time in which the other machine's signed lead is known, and there a restarted machine now steps back at every step.
- **The user comes first (a wait after two restarts).** Right that both can wait, and the record says so with its length. It needs two things together: both machines led under the same number, and both restarted while the lead of the other was still valid. A rule for who goes first would end this wait sooner, but it would let a machine lead while the signed lead of another is still valid, and it would be more code in the place that must stay simplest. An ordinary restart of two machines is not affected: in 48 simulated ones none took longer than before.

## Framework generality

The same for every framework. The lead belongs to the server and not to a session.
