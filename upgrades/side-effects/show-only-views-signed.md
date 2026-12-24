# Twelve views of the other machines answer again: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 at 07:55 two machines refused or skipped the pool views of ended sessions and restart care that another machine of the same agent asked for — surface: the pool views of ended sessions, account in use, identity log, restart care, delivery health, message receipts, project history and record retention show the other machines

Tier 1. Runtime files: src/core/poolRouteGet.ts, src/server/poolPeerFetch.ts, src/server/routes.ts and src/server/machineMaintenancePool.ts. Test files: tests/unit/pool-route-get.test.ts and tests/integration/pool-views-signed.test.ts.

- **Harm removed.** Asked about all its machines, an agent on several of them could not say why a session was ended elsewhere, or whether a machine needs restart care. It asked with its own token. Machines do not share tokens, so they refused, and one machine was skipped because its address may not receive a token. Counted live on 24 December 2026 between 07:55 and 07:58: in 9 of the 12 views at least one of four machines refused or was skipped. The other three use the same call; their refusal was read in the code.
- **Smallest change.** Rows in the list of signed reads, and the signed read in the three places that still asked with the token only. The check of addresses for tokens is left out only where no token is sent. No setting removes the harm.
- **Left out on purpose.** The list of people, because that read also feeds a notice to the owner and takes over a stored hold; the passkey view, because it feeds the decision whether a machine may be set up; the identity changes, which carry a signature of their own; and every action on another machine.
- **Over-block.** Once the signed connection is up, these reads use only that. A machine on an older version is not read until it is updated. A start time of more than 200 characters is refused.
- **Under-block.** The list takes exactly the queries that are sent. The pooled forms are refused, so one machine cannot make another ask all the others.
- **What the operator sees.** The rows of the other machines, and "unauthorized" where a machine still refuses.
- **Layer and authority.** Reads only. No action on another machine is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a multi-machine repair. The answering machine reads its own route with its own token and answers only another registered machine of the same agent. A machine on an older version refuses the new reads and is shown as refusing, also where the two share a token. An agent on one machine works as before.
- **External surfaces.** No route changes its answer for its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the list of signed reads and of these views; open changes that touch the same files.
- **Found:** #4737 of 16 December and #5070 of 24 December moved other reads for the same cause; the change for stand-downs and the claim audit goes before this one.
- **Differs:** nothing in kind. This one takes the remaining views that only show something.

## Constitution check

One run on this record, completed, three possible violations. After it the list of people was taken out; nothing was added.

- **Judgment Within Floors.** Not in this change: the limit of six reads a minute is present code and stays as it is. The reader named it because the answering machine does real work for that view.
- **An Instar Agent Always Serves a Team.** The people list was taken out. For the rest, who may ask is decided where the question arrives, on the asking machine, and is not changed. The answering machine gives another machine of the same agent what its own token gives, the same content as before machines had separate tokens.
- **No claim of done without evidence.** Right, and open: it was not shown on real machines, because both must have this version first. The conclusion now says only what the tests show. The author then reads the same views again on two updated machines; none may name 403.

## Framework generality

The change is framework-agnostic: it sits between the servers of one agent and has no branch on claude-code, codex-cli or gemini-cli.
