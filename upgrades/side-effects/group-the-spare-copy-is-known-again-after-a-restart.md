- **Harm:** the server keeps one checked spare copy of the version it runs. It remembered the copy by the number of the disk, among other things. The system may give the disk a new number when the computer restarts. Then the copy counted as somebody else’s: the next version got a new copy, and the old one stayed behind and kept taking room.
- **Smallest change:** compare the copy with the disk its folder lies on now, instead of with the number written down before the restart.
- **Left out on purpose:** the other four proofs that a copy is ours, the check right before every removal, the rule that a copy made by hand is never touched, and the switch.

# Side-Effects Review — Group: the server knows its own spare copy again after a restart of the computer

**Version / slug:** `group-the-spare-copy-is-known-again-after-a-restart`

**Change class:** correction — corrects: observed: after a restart of a Mac the disk had another number, and the server no longer took its own spare copy of the installed version for its own — surface: the spare copy of the running version, shown on GET /updates/held-copy

## Summary of the change

ownedSync, reconcile and removeOwnTemp compare the disk of the copy with the disk of the state folder now, not with the stored number. Folder number, mark, name and package checksum must still match the record. The key for the count of attempts leaves the disk number out. During one pass the live installation is still held to both numbers.

## Composition

The single member is upgrades/side-effects/the-spare-copy-is-known-again-after-a-restart.md, with its plain record upgrades/side-effects/the-spare-copy-is-known-again-after-a-restart.eli16.md and its release fragment upgrades/next/the-spare-copy-is-known-again-after-a-restart.md.

## Decision-point inventory

One: is this folder ours? By code: a real folder, directly in the state folder and on its disk, with the stored folder number, the random mark, the name and the package checksum.

## 1. Over-block

A copy whose entry is already lost is still kept, although it was ours.

## 2. Under-block

The stored disk number alone no longer keeps a folder. A folder on another disk is still refused, because its disk differs from that of the state folder.

## 3. Level-of-abstraction fit

Simplest sound route: the module that makes the copies. It alone knows what it wrote down about them.

## Framework generality

the same on all frameworks. The spare copy belongs to the server and not to a session.

## 4. Signal and authority

Removal stays limited to folders this module made. No new right. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

None. Every step is decided by code.

## 5. Interactions

The lock shared with the program that restores a lost installation stays, so a copy, a removal and a restore never overlap.

## 6. External surfaces

The answer of GET /updates/held-copy after a restart: the own copy counts as held again. No route, setting or stored field is added.

## 7. Multi-machine posture

Each machine keeps and checks its own copy, as before.

## 8. Rollback cost

Revert the commit and install. The record keeps its form.

## Conclusion

After a restart the server cares for its own spare copy again, and only for that. On one Mac the disk number before and after a restart was compared: it had changed, and the folder number was the same.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing passes, some hours apart. The state names every folder that was left in place.

## Evidence pointers

tests/unit/held-in-service-copy.test.ts, tests/integration/held-copy-routes.test.ts and tests/e2e/held-in-service-copy-lifecycle.test.ts. On one Mac the disk number before and after a restart was compared: it had changed, and the folder number was the same.

## Seen before

- **Searched:** the module that makes and retires the spare copy, its record, its marker file, the count of attempts and the page that shows the state.
- **Found:** the folder number, a random mark inside the copy, the name and the checksum of the package are already stored and stay the same over a restart.
- **Differs:** only the disk number. Inside one pass the running installation still has to keep its disk number and its folder number.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. None changed the code.

- **Did the reviewer look at the layer below, the disk and the removal?** The text that was checked held a review of another change by mistake. The review of this change stands below in its own words. On the layer below: the system promises the number of a folder only within one disk, so the disk is still compared, with the one the state folder lies on now. The random mark and the package checksum cover the case that a folder number is used again.
- **Is this the simplest route that holds?** Yes. Writing the new disk number into the record after each restart would need a way to notice the restart and a second rule for when to believe it. Leaving the disk out would accept a folder on another disk. Comparing with the state folder needs no stored value and no new switch. Start and end stay as they are: the existing passes, the existing lock, and at most three attempts for one version. After the update an older entry may allow one fresh set.

## Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code.

The reviewer read the program and the tests of the change and agreed to comparing a saved copy with the disk of its folder as it is today. The other proofs of ownership stay: a real folder in its place, the folder number, the random mark, the name and the package checksum. They are checked again right before a removal.
