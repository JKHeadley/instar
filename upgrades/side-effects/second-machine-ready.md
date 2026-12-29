# The leading machine says so when no other machine could take over and answer: side effects

**Change class:** correction — corrects: observed: in November 2026 other machines were online and none could take over, and the agent said nothing — surface: the notice to the owner about a missing second machine

Tier 1. Runtime file: src/core/takeoverReadiness.ts, src/monitoring/SingleMachineFailoverGapDetector.ts, src/monitoring/singleMachineFailoverGapWiring.ts, src/commands/server.ts, src/core/types.ts, src/data/stageBCertifiedSet.ts, src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/monitoring/guardManifest.ts, src/server/CapabilityIndex.ts, site/src/content/docs/reference/machine-operations.md. Test file: tests/unit/singleMachineFailoverGapWiring.test.ts, tests/unit/SingleMachineFailoverGapDetector.test.ts, tests/unit/PostUpdateMigrator-darkMonitoringRoutes.test.ts, tests/integration/single-machine-failover-gap-route.test.ts, tests/e2e/single-machine-failover-gap-alive.test.ts.

- **Harm removed.** The owner writes and nobody answers, and nobody had said beforehand that no other machine could take over. Seen in November 2026: the guard asked only during an autonomous run and only whether another machine was online. The others were online but were not allowed to lead, so it stayed silent.
- **Smallest change.** The guard, its half-minute turn, its address, its setting and the notice are the ones that exist. New are one short report per machine about itself and a different question.
- **Left out on purpose.** Which machine takes over, and in which order, stays as it is; that is a change of its own. The guard cannot speak when the leading machine itself has stopped; it speaks before that.
- **Over-block and under-block.** Over-block and under-block: when the line goes out.
- **Failure.** A reading that fails is counted and sends nothing. A part that cannot be checked is reported as not checked, never as there. If the line cannot be sent, it is stored, the address shows the gap, and the guard tries again every fifteen minutes, also after a restart. What was sent is remembered with the notice, so nothing goes out twice.
- **Does the server wait?** Nobody waits. The guard reads what the machines already report to each other every half minute. It asks no model and sends no request of its own.
- **Layer and authority.** None. The guard changes nothing about who leads, starts and stops no machine and moves no conversation. The owner decides whether a machine may take over. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine reports only about itself; the leading one compares. A machine that does not lead reads nobody and sends nothing, and closes a line of its own that is still open after fifteen minutes. During an update the machines run different versions, and the older ones count as unknown. So with this one installation the second machine takes the version first, or within ten minutes of the leading one; else the owner reads once that nobody can tell. It happens only this once.
- **External surfaces.** One notice to the owner, one read-only address on the leading machine, and the text agents read about this guard.
- **Rollback.** Reverting the commit brings back the older question. The extra field in the heartbeat is then ignored. An open line can be closed by hand.
- LIVE: on with the installation where the existing setting is on; other agents keep it off as today

## Seen before

- **What each machine says about itself, with its existing half-minute report:** whether it may lead, and which of three things it lacks or could not check: the key for Telegram, the record of the owner, a usable model account.
- **What the leading machine asks:** is there one other machine that is online, may lead and lacks nothing? One is enough.
- **When nobody is ready for fifteen minutes:** one line to the owner. It names each machine and its reason, and says that the agent answers as usual. It closes by itself as soon as one is ready.
- **Unknown is never ready:** an older version that does not report, a report older than five minutes and an odd one count as unknown. If at least one machine is unknown and none is ready, the line says “I cannot tell whether another computer could take over”, not that nobody can. If one machine is truly ready, there is no line, whatever is unknown about the others.
- **An agent with one machine** hears once that it runs on one computer only, and never again.
- **A line the owner closed** stays closed while the same gap lasts. A line that stays open is taken off the list after two weeks, as every notice; if the gap is still there it then comes once more.
- **Found by the type check and repaired before the first test run:** the guard read the report through a name that did not reach it. It would not have been built, and only a line in the log would have said so.
- **The line is sent, not only stored:** the reader found that the notices’ quiet mode would have kept it on the list, where nobody looks. The way for it through that mode is a change of its own, on which this one stands; an owner who chose quiet for these notices still gets none. If the limit on notices holds it back, the guard tries again after fifteen minutes.
- **Found by the reader as well:** a machine without a quota record read as “cannot tell” for ever, although an account is signed in there. A signed-in account is now enough.
- **What the owner has to do:** nothing, except switch on a machine that is switched off, or say in the chat that a machine should be allowed to take over.
- **First look after the installation:** GET /pool/failover-gap shows the reading of each machine and its reason. Another session reads it within the first fifteen minutes, before a line could go out, and turns the existing setting off if a reading is wrong.

## Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named five points; each is answered here.

- **Judgment Within Floors, the fifteen minutes.** The fifteen minutes hold back a notice to a person, never an action. A restart, an update of all machines one after another or a short break of the network ends within them. The reading itself is shown at once at GET /pool/failover-gap, also before the fifteen minutes are over, so nothing is hidden from an agent that asks. The answer to a machine that stops is not this line but the takeover, which this change does not touch.
- **Judgment Within Floors, the five minutes.** An old report is not thrown away as “not ready”. It is counted as unknown, which is the honest reading of a machine that should report every half minute and has not done so ten times. Unknown leads to “I cannot tell”, and only if no other machine is ready.
- **Verify the State, Not Its Symbol.** Right, and the record says so under “under-block”: only a real takeover proves that a machine can take over. The guard finds the opposite case, a machine that surely cannot. A ready reading therefore sends no message such as “you are covered”; it only sends nothing. The real takeover is proven by an exercise of its own.
- **Self-Heal Before Notify.** What a machine repairs by itself, it repairs within the fifteen minutes: a lost connection, a restart, a sign-in that renews itself. What is left are things that this guard must not change by itself: who may lead is a decision of the owner, and a key or a record of the owner is not copied to another machine by a guard that only watches. The line closes itself when the repair is done.
- **Boundaries Come From Governance.** The step is not automatic and not for one wrong reading in general. In the first fifteen minutes after the installation another session, not the author, compares every reading with what is really set up, because a wrong reading would become a wrong message to the owner. The existing setting is the switch that the guard always had; after the correction it is switched on again.

## Framework generality

An agent on several machines keeps answering when one stops, because another takes over. A guard was meant to tell the owner when that would not work.
