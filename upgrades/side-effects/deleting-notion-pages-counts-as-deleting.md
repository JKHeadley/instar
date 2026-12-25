# Deleting Notion pages counts as deleting: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 a report (5de8ff26) showed deletes of 3, 10 and 11 Notion pages and of 4 databases rated as reversible edits — surface: src/data/effect-kinds.ts

Tier 1. Runtime file: src/data/effect-kinds.ts and src/core/PostUpdateMigrator.ts. Test file: tests/unit/connector-read-hook-migration.test.ts.

- **Harm removed.** Before an agent changes something in an outside service, a guard rates the step. Two deletes of the Notion connector were taken for a harmless edit that can be undone, because their name begins with "notion" and not with "delete". On one agent a delete of 11 pages at once passed as an edit of medium risk. By the rules of the guard, a delete of many things is high risk and needs a yes.
- **Smallest change.** The two names are listed as deletes, in one list that both the guard at the agent and the server read.
- **Left out on purpose.** How a name is taken apart in general, all other connectors, sending and reading, the count of things and the rules for risk.
- **Over-block and under-block.** A delete that ran without a question before may need one yes. That is the purpose.
- **Failure.** If the guard cannot reach the server, it acts as before for a delete.
- **Does the server wait?** No. One name is compared with two names.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the guard with its own update. Approvals are kept as before.
- **External surfaces.** The question for approval can come for deletes in Notion where none came before.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the guard and of the server part, the list of exact names for reading, and open changes that touch the files.
- **Found:** reading steps already have a list of exact names, made for the same reason. The new list stands beside it and is built into the guard in the same way.
- **Differs:** a general rule for names with hyphens would change the keys of approvals that exist, so it was not chosen.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **May a list of two names decide what a delete is?** The names are not words a person wrote, whose meaning must be judged. They are the fixed names of two functions of a program, and each does exactly one thing. The guard in front of outside services must also work without a model and always in the same way. It already uses such a list for reading. The list only makes the guard stricter: it asks, it never permits.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: all of them ask the same guard.
