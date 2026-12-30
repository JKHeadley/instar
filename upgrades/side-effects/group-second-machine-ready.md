- **Harm:** the owner writes and nobody answers, and nobody had said beforehand that no other machine could take over. Seen in November 2026: the guard asked only during an autonomous run and only whether another machine was online. The others were online but were not allowed to lead, so it stayed silent.
- **Smallest change:** the guard, its half-minute turn, its address, its setting and the notice are the ones that exist. New are one short report per machine about itself and a different question.
- **Left out on purpose:** which machine takes over, and in which order, stays as it is; that is a change of its own. The guard cannot speak when the leading machine itself has stopped; it speaks before that.

# Side-Effects Review — Group: the leading machine says so when no other machine could take over and answer

**Version / slug:** `group-second-machine-ready`

**Change class:** correction — corrects: observed: in November 2026 other machines were online and none could take over, and the agent said nothing — surface: the notice to the owner about a missing second machine

## Summary of the change

takeoverReadiness.ts makes a machine’s own report and reads the report of another. The detector asks about readiness on the leading machine, waits fifteen minutes and writes or closes one line. server.ts adds the report to the existing heartbeat.

## Composition

The single member is upgrades/side-effects/second-machine-ready.md, with its plain record upgrades/side-effects/second-machine-ready.eli16.md and its release fragment upgrades/next/second-machine-ready.md.

## Decision-point inventory

Whether a machine is ready: only with a fresh report that says it may lead and lacks nothing. When a line goes out: after fifteen minutes without a ready machine. When it is closed: as soon as one is ready.

## 1. Over-block

A line can go out although another machine would have managed, for example while all others run an older version. It then says “I cannot tell” and closes by itself after the update. An agent whose only second machine is a laptop that sleeps every night would hear the line for every such night; whoever switches the guard on for such an agent decides that first. A restart or a break shorter than fifteen minutes says nothing.

## 2. Under-block

A machine that reports itself ready can still fail in the moment it takes over; only a real takeover proves that. If the leading machine stops within the first fifteen minutes of a gap, nothing was said.

## 3. Level-of-abstraction fit

Simplest sound route: the report rides on the existing heartbeat, the line on the existing notices; no new timer, address or setting.

## Framework generality

An agent on several machines keeps answering when one stops, because another takes over. A guard was meant to tell the owner when that would not work.

## 4. Signal and authority

None. The guard changes nothing about who leads, starts and stops no machine and moves no conversation. The owner decides whether a machine may take over. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The heartbeat of a machine grows by one small field that older versions ignore. An installed guide that describes the older question is corrected in place, once. The existing setting keeps its value; a second one is not added. A line still open under the id that the guard used before is closed.

## 6. External surfaces

One notice to the owner, one read-only address on the leading machine, and the text agents read about this guard.

## 7. Multi-machine posture

Every machine reports only about itself; the leading one compares. A machine that does not lead reads nobody and sends nothing, and closes a line of its own that is still open after fifteen minutes. During an update the machines run different versions, and the older ones count as unknown. So with this one installation the second machine takes the version first, or within ten minutes of the leading one; else the owner reads once that nobody can tell. It happens only this once.

## 8. Rollback cost

Reverting the commit brings back the older question. The extra field in the heartbeat is then ignored. An open line can be closed by hand.

## Conclusion

The agent says beforehand when nobody could take over, and why. GET /pool/failover-gap on the leading machine shows every other machine with yes, no or unknown and its reason. Another session compares that with what is really set up, within fifteen minutes of the installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The line closes itself when a machine is ready, or when this machine no longer leads.

## Evidence pointers

tests/unit/singleMachineFailoverGapWiring.test.ts, tests/unit/SingleMachineFailoverGapDetector.test.ts, tests/unit/PostUpdateMigrator-darkMonitoringRoutes.test.ts, tests/integration/single-machine-failover-gap-route.test.ts, tests/e2e/single-machine-failover-gap-alive.test.ts. GET /pool/failover-gap on the leading machine shows every other machine with yes, no or unknown and its reason. Another session compares that with what is really set up, within fifteen minutes of the installation.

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

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on ac92f5fc77b574df7145d990b8e091f11f187a7a and carried on 27 December 2026 to 5ec3304bd9831f4cea976bb6e884d734f02f0102, which adds one marker on a catch line and reads the signed-in value right before its call

- The first reading, on an earlier head, asked for two repairs. The line to the owner would only have been stored, because the notices are quiet by default; and a machine without a quota record would have read as “cannot tell” for ever. Both are repaired and were read again.
- Found right: no unknown, stale or odd report reads as ready; the role decides who may lead; the heartbeat does no work beyond four local readings; one ready machine is enough; a line that the owner closed stays closed until the gap was over.
- One condition for the installation: the second machine takes the version first or within ten minutes, so that no needless line goes out while the versions differ.
- **Carried:** the same own lines stand on release 1.3.2828 as 7d1a8ddffa647161d29b821a7a709a56581c71e4.
- **Carried:** the same own lines plus four lines in src/data/stageBCertifiedSet.ts (an excluded entry for a file of which only a type is used) stand as 83c11036a374db3a669658e382a1c8c12f39bce2; compared by the reviewer on 27 December 2026.
- **Carried:** the same own lines stand on release 1.3.2838 as bd6c4290350c2519875c73ef59d307899f24bcce; compared by the reviewer on 27 December 2026.
- **Carried:** the same own lines stand on release 1.3.2955 as eedf5430bdb9e8c274e9e2cf998411c64ef1e46d; compared by the reviewer on 28 December 2026.
- **Carried:** on release 1.3.2969 main had added a flag of its own to the line that holds the flag of this change. The line now holds both, and every other own line is the same; it stands as 20a8aa13b28680dcf31136e358dde4411700d83e, compared by the reviewer on 28 December 2026.

Laid on a newer release as 51872bfe4b1a16b15390ee71057c0ea17d4956df: its 1155 added and removed lines equal those that were read, compared by program.
