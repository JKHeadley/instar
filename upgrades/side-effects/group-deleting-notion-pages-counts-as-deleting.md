- **Harm:** before an agent changes something in an outside service, a guard rates the step. Two deletes of the Notion connector were taken for a harmless edit that can be undone, because their name begins with "notion" and not with "delete". On one agent a delete of 11 pages at once passed as an edit of medium risk. By the rules of the guard, a delete of many things is high risk and needs a yes.
- **Smallest change:** the two names are listed as deletes, in one list that both the guard at the agent and the server read.
- **Left out on purpose:** how a name is taken apart in general, all other connectors, sending and reading, the count of things and the rules for risk.

# Side-Effects Review — Group: deleting Notion pages counts as deleting

**Version / slug:** `group-deleting-notion-pages-counts-as-deleting`

**Change class:** correction — corrects: observed: on 2026-12-24 a report (5de8ff26) showed deletes of 3, 10 and 11 Notion pages and of 4 databases rated as reversible edits — surface: src/data/effect-kinds.ts

## Summary of the change

Two Notion actions are classified as deletes by an exact list shared by hook and server. Tier 1, two runtime files.

## Composition

The single member is upgrades/side-effects/deleting-notion-pages-counts-as-deleting.md, with its plain record upgrades/side-effects/deleting-notion-pages-counts-as-deleting.eli16.md and its release fragment upgrades/next/deleting-notion-pages-counts-as-deleting.md.

## Decision-point inventory

One added: an exact action name on the list is a delete and only partly reversible, whatever the connector is called.

## 1. Over-block

A connector of another maker that uses exactly these two names would be treated the same. That would be right as well.

## 2. Under-block

Deletes of other connectors that put their own name first are still taken for edits. None was reported.

## 3. Level-of-abstraction fit

Simplest sound route: the kind of a step is decided in this file; the guard at the agent is built from it.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: all of them ask the same guard.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Approvals for edits stay valid for edits. They no longer cover these two deletes. The list of reading steps is checked first, as before.

## 6. External surfaces

The question for approval can come for deletes in Notion where none came before.

## 7. Multi-machine posture

Each machine gets the guard with its own update. Approvals are kept as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Deleting is called deleting. The numbers are from one report: deletes of 3, 10 and 11 pages and of 4 databases, all rated medium and reversible. The log here no longer holds them.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Evidence pointers

tests/unit/connector-read-hook-migration.test.ts. The numbers are from one report: deletes of 3, 10 and 11 pages and of 4 databases, all rated medium and reversible. The log here no longer holds them.

## Seen before

- **Searched:** the history of the guard and of the server part, the list of exact names for reading, and open changes that touch the files.
- **Found:** reading steps already have a list of exact names, made for the same reason. The new list stands beside it and is built into the guard in the same way.
- **Differs:** a general rule for names with hyphens would change the keys of approvals that exist, so it was not chosen.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **May a list of two names decide what a delete is?** The names are not words a person wrote, whose meaning must be judged. They are the fixed names of two functions of a program, and each does exactly one thing. The guard in front of outside services must also work without a model and always in the same way. It already uses such a list for reading. The list only makes the guard stricter: it asks, it never permits.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The scope was set by Identity before a line was written. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The guard at the agent is built from the same list the server uses, so the two cannot disagree.
2. The names are compared as a whole. A longer name and the reading and sending steps of the same services keep their old rating, and the tests show it.
3. An approval for edits no longer covers the two deletes; the test goes through the real decision.
