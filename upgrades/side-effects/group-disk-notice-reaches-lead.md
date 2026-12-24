- **Harm:** the lead machine reads the disk state of the other machines with its own token. Machines do not share tokens, so two of ours refused it with 403 (measured on 23 December 2026 at 23:45). A low-disk notice from such a machine waits there and is never sent. That a real notice was lost was not looked for.
- **Smallest change:** one more row in the list of reads that already go over the signed connection, and one signed command for the acknowledgement. The read alone would do harm: the lead could not acknowledge the notice and would post it again at every check, every 15 minutes. No setting removes the harm.
- **Left out on purpose:** the other pool views that the same two machines refuse (pending sign-ins, decision quality and others), which come as one later change; and starting a cleanup on another machine from here, which still sends the token.

# Side-Effects Review — Group: a low-disk notice from a machine with its own token reaches the lead again

**Version / slug:** `group-disk-notice-reaches-lead`

**Change class:** correction — corrects: observed: on 2026-12-23 at 23:45 the lead got HTTP 403 from two of its machines when it read their disk state — surface: a low-disk notice from such a machine is posted again, and once

## Summary of the change

The lead reads the disk state of its other machines, and acknowledges their notices, over the signed connection. Tier 1, six runtime files, about 40 lines.

## Composition

The single member is upgrades/side-effects/disk-notice-reaches-lead.md, with its plain record upgrades/side-effects/disk-notice-reaches-lead.eli16.md and its release fragment upgrades/next/disk-notice-reaches-lead.md.

## Decision-point inventory

None new. The list of signed reads has one more exact row, without a query.

## 1. Over-block

A machine that shares the token but has an older version is not read until it is updated.

## 2. Under-block

A lost acknowledgement can lead to a second notice, as before.

## 3. Level-of-abstraction fit

Simplest sound route: the row goes into the list that was made for this cause. The acknowledgement changes something, so it is not a read and does not fit that list; it is a command of its own.

## Framework generality

The change is framework-agnostic: it sits between the servers of one agent, before any session, and has no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The read and the acknowledgement arrive in the same version, so a machine that answers the read also takes the acknowledgement. The notice still passes the notification rules as before.

## 6. External surfaces

One signed command more between machines of the same agent. No route changes its answer.

## 7. Multi-machine posture

This is a multi-machine repair. The lead reads and acknowledges, the other machine keeps its own notice, and each uses only its own token. A machine on an older version refuses the signed read, so the lead posts nothing for it until it is updated, also where the two share a token. It gets the change with its ordinary update. A one-machine agent has no peers and sees no change.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A notice of a full disk no longer stays on the machine that wrote it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the acknowledgement is what ends the present repeat.

## Evidence pointers

tests/unit/pool-route-get.test.ts, tests/unit/diskSteward-peer-fallback.test.ts, tests/integration/pool-route-get-signed.test.ts and tests/e2e/disk-steward-lifecycle.test.ts.

## Seen before

- **Searched:** the history of the disk watcher's peer read, its routes and its wiring; the history of the list of signed reads; pull requests that name the disk view together with a 403.
- **Found:** #4737 moved many pool reads to the signed connection for exactly this cause, and the disk view was not on its list. #3639 made the disk read try a second address, which does not help against a refused token.
- **Differs:** nothing in kind. This adds the missing row, and the acknowledgement that the read needs.

## Constitution check

One run on this record, completed, one possible violation.

- **Migration Parity.** Not one: the change is server code only. It installs or changes no hook, setting, script, skill or agent instruction, so every existing machine gets it with its next ordinary update, and there is nothing to migrate. The sentence about older machines describes only the time until that update.

## Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. "Defect is real." The disk view is not in the list at the base, so the lead's own token is sent.
2. "A successful signed read implies the peer also has the new command." So no mix of versions can repeat a notice.
3. "Nothing unneeded."

Notes that hold nothing: the check of the wiring in server.ts compares source text, so it proves that the line is there, not how it behaves. The signed read uses one address of the other machine and does not try a second one, as for every row in the list. If the outcome was "not delivered" and its acknowledgement is lost, the failure can be counted twice, as before.
