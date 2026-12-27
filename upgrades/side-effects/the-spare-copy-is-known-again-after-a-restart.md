# The server knows its own spare copy again after a restart of the computer: side effects

**Change class:** correction — corrects: observed: after a restart of a Mac the disk had another number, and the server no longer took its own spare copy of the installed version for its own — surface: the spare copy of the running version, shown on GET /updates/held-copy

Tier 1. Runtime file: src/core/HeldInServiceCopy.ts. Test file: tests/unit/held-in-service-copy.test.ts, tests/integration/held-copy-routes.test.ts and tests/e2e/held-in-service-copy-lifecycle.test.ts.

- **Harm removed.** The server keeps one checked spare copy of the version it runs. It remembered the copy by the number of the disk, among other things. The system may give the disk a new number when the computer restarts. Then the copy counted as somebody else’s: the next version got a new copy, and the old one stayed behind and kept taking room.
- **Smallest change.** Compare the copy with the disk its folder lies on now, instead of with the number written down before the restart.
- **Left out on purpose.** The other four proofs that a copy is ours, the check right before every removal, the rule that a copy made by hand is never touched, and the switch.
- **Over-block and under-block.** An older entry for the count of attempts holds the disk number. After the update such an entry may allow a fresh set of attempts once.
- **Failure.** If any proof is missing or differs, the folder stays and is named in the state, as before.
- **Does the server wait?** No. The check runs in the background and reads one more folder entry.
- **Layer and authority.** Removal stays limited to folders this module made. No new right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps and checks its own copy, as before.
- **External surfaces.** The answer of GET /updates/held-copy after a restart: the own copy counts as held again. No route, setting or stored field is added.
- **Rollback.** Revert the commit and install. The record keeps its form.
- LIVE: on where the spare copy is switched on

## Seen before

- **Searched:** the module that makes and retires the spare copy, its record, its marker file, the count of attempts and the page that shows the state.
- **Found:** the folder number, a random mark inside the copy, the name and the checksum of the package are already stored and stay the same over a restart.
- **Differs:** only the disk number. Inside one pass the running installation still has to keep its disk number and its folder number.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. None changed the code.

- **Did the reviewer look at the layer below, the disk and the removal?** The text that was checked held a review of another change by mistake. The review of this change stands below in its own words. On the layer below: the system promises the number of a folder only within one disk, so the disk is still compared, with the one the state folder lies on now. The random mark and the package checksum cover the case that a folder number is used again.
- **Is this the simplest route that holds?** Yes. Writing the new disk number into the record after each restart would need a way to notice the restart and a second rule for when to believe it. Leaving the disk out would accept a folder on another disk. Comparing with the state folder needs no stored value and no new switch. Start and end stay as they are: the existing passes, the existing lock, and at most three attempts for one version. After the update an older entry may allow one fresh set.

## Framework generality

the same on all frameworks. The spare copy belongs to the server and not to a session.
