- **Harm:** asked about all its machines, an agent on several of them could not say why a session was ended elsewhere, or whether a machine needs restart care. It asked with its own token. Machines do not share tokens, so they refused, and one machine was skipped because its address may not receive a token. Counted live on 24 December 2026 between 07:55 and 07:58: in 9 of the 12 views at least one of four machines refused or was skipped. The other three use the same call; their refusal was read in the code.
- **Smallest change:** rows in the list of signed reads, and the signed read in the three places that still asked with the token only. The check of addresses for tokens is left out only where no token is sent. No setting removes the harm.
- **Left out on purpose:** the list of people, because that read also feeds a notice to the owner and takes over a stored hold; the passkey view, because it feeds the decision whether a machine may be set up; the identity changes, which carry a signature of their own; and every action on another machine.

# Side-Effects Review — Group: twelve views of the other machines answer again

**Version / slug:** `group-show-only-views-signed`

**Change class:** correction — corrects: observed: on 2026-12-24 at 07:55 two machines refused or skipped the pool views of ended sessions and restart care that another machine of the same agent asked for — surface: the pool views of ended sessions, account in use, identity log, restart care, delivery health, message receipts, project history and record retention show the other machines

## Summary of the change

Twelve reads between the machines of one agent go over the signed connection. Tier 1, four runtime files, about 30 lines.

## Composition

The single member is upgrades/side-effects/show-only-views-signed.md, with its plain record upgrades/side-effects/show-only-views-signed.eli16.md and its release fragment upgrades/next/show-only-views-signed.md.

## Decision-point inventory

None new. The list of signed reads has more exact rows.

## 1. Over-block

A machine on an older version is not read until it is updated, also where it shares the token.

## 2. Under-block

Only the queries that are sent are taken; the pooled forms are refused.

## 3. Level-of-abstraction fit

Simplest sound route: the reads go into the list that was made for this cause.

## Framework generality

The change is framework-agnostic: it sits between the servers of one agent and has no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The view of the session reaper does real work on the machine that answers, and stays limited to six reads a minute on the asking side.

## 6. External surfaces

No route changes its answer for its own machine.

## 7. Multi-machine posture

This is a multi-machine repair. The answering machine reads its own route with its own token and answers only another registered machine of the same agent. A machine on an older version refuses the new reads and is shown as refusing, also where the two share a token. An agent on one machine works as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The other machines no longer refuse these twelve reads.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Evidence pointers

tests/unit/pool-route-get.test.ts and tests/integration/pool-views-signed.test.ts.

## Seen before

- **Searched:** the history of the list of signed reads and of these views; open changes that touch the same files.
- **Found:** #4737 of 16 December and #5070 of 24 December moved other reads for the same cause; the change for stand-downs and the claim audit goes before this one.
- **Differs:** nothing in kind. This one takes the remaining views that only show something.

## Constitution check

One run on this record, completed, three possible violations. After it the list of people was taken out; nothing was added.

- **Judgment Within Floors.** Not in this change: the limit of six reads a minute is present code and stays as it is. The reader named it because the answering machine does real work for that view.
- **An Instar Agent Always Serves a Team.** The people list was taken out. For the rest, who may ask is decided where the question arrives, on the asking machine, and is not changed. The answering machine gives another machine of the same agent what its own token gives, the same content as before machines had separate tokens.
- **No claim of done without evidence.** Right, and open: it was not shown on real machines, because both must have this version first. The conclusion now says only what the tests show. The author then reads the same views again on two updated machines; none may name 403.

## Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. Every row takes the path and query its callers send, and none can make the other machine ask further ones. Extreme values are refused, never sent with a token.
2. It found no way for a token to reach an address that may not receive one.
3. Repaired after the reading: a machine that has the signed read but not these paths yet was shown as "unreachable". It is now shown as refusing, and a test covers it.
4. It found that the list of people also feeds an hourly notice to the owner. That view was then taken out of this change; everything else stayed as read.
5. Named, not a hold: the view of the session reaper does real work on the machine that answers. The asking side is limited to six reads a minute, as before.
