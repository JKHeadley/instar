# A low-disk notice from a machine with its own token reaches the lead again: side effects

**Change class:** correction — corrects: observed: on 2026-12-23 at 23:45 the lead got HTTP 403 from two of its machines when it read their disk state — surface: a low-disk notice from such a machine is posted again, and once

Tier 1. Runtime files: src/core/poolRouteGet.ts, src/core/MeshRpc.ts, src/core/meshVerbFenceClass.ts, src/monitoring/diskSteward/wiring.ts, src/server/diskStewardRoutes.ts and src/commands/server.ts. Test files: tests/unit/pool-route-get.test.ts, tests/unit/diskSteward-peer-fallback.test.ts, tests/integration/pool-route-get-signed.test.ts and tests/e2e/disk-steward-lifecycle.test.ts.

- **Harm removed.** The lead machine reads the disk state of the other machines with its own token. Machines do not share tokens, so two of ours refused it with 403 (measured on 23 December 2026 at 23:45). A low-disk notice from such a machine waits there and is never sent. That a real notice was lost was not looked for.
- **Smallest change.** One more row in the list of reads that already go over the signed connection, and one signed command for the acknowledgement. The read alone would do harm: the lead could not acknowledge the notice and would post it again at every check, every 15 minutes. No setting removes the harm.
- **Left out on purpose.** The other pool views that the same two machines refuse (pending sign-ins, decision quality and others), which come as one later change; and starting a cleanup on another machine from here, which still sends the token.
- **Over-block.** Once the signed connection is up, the disk read and its acknowledgement use only that and never the token. A machine that shares the token but has an older version is therefore not read until it is updated.
- **Under-block.** If an acknowledgement is lost on the way, the notice can be sent a second time, as before. The disk watcher's document accepts that in place of a lost warning.
- **What the operator sees.** Notices from every updated machine, and its values in the pooled disk view in place of "HTTP 403".
- **Layer and authority.** The command names one notice and one of three outcomes. It reaches the same function as the present route and acts only on that machine's own current notice. No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a multi-machine repair. The lead reads and acknowledges, the other machine keeps its own notice, and each uses only its own token. A machine on an older version refuses the signed read, so the lead posts nothing for it until it is updated, also where the two share a token. It gets the change with its ordinary update. A one-machine agent has no peers and sees no change.
- **External surfaces.** The answer of GET /disk-steward is unchanged. The route for the acknowledgement stays, and is used while no signed connection is set up.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the disk watcher's peer read, its routes and its wiring; the history of the list of signed reads; pull requests that name the disk view together with a 403.
- **Found:** #4737 moved many pool reads to the signed connection for exactly this cause, and the disk view was not on its list. #3639 made the disk read try a second address, which does not help against a refused token.
- **Differs:** nothing in kind. This adds the missing row, and the acknowledgement that the read needs.

## Constitution check

One run on this record, completed, one possible violation.

- **Migration Parity.** Not one: the change is server code only. It installs or changes no hook, setting, script, skill or agent instruction, so every existing machine gets it with its next ordinary update, and there is nothing to migrate. The sentence about older machines describes only the time until that update.

## Framework generality

The change is framework-agnostic: it sits between the servers of one agent, before any session, and has no branch on claude-code, codex-cli or gemini-cli.
