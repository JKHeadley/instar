One shipped Threadline reply helper failed a privacy check in a local fixture.
Update the helper and recognize its previous shipped version during installation.
Keep the same permissions, destinations, reply format and delivery rules.

# Threadline reply privacy

**Change class:** correction — corrects: observed: one shipped reply helper failed a local privacy check — surface: Threadline replies

## Summary of the change

Tier 1. Two source files add 20 lines and remove six. The classifier suggests Tier 2 because the installer is on the delivery path. This local transport correction follows #4820. It updates one helper and the installer’s list of shipped versions. The server still checks the same session, destination and rights. One independent review covered the implementation and a second read covered its inventory entry.

## Decision-point inventory

The helper validates input format. The server decides who can reply and where. The installer distinguishes shipped copies from custom ones.

## 1. Over-block

The helper refuses malformed header values. The local server received a long reply with a line break, quotes and a Unicode character.

## 1b. Simplest robust route

The same local handoff used by the other reply helpers fits the current script and requires no setting.

## 2. Under-block

The change covers the standard helper only. Customized files retain their previous behavior until their owners update them.

## 3. Level-of-abstraction fit

The helper controls how it hands off a request. The existing server checks remain authoritative.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md a format check provides no authority to send. The server checks the session and conversation.

## 4b. Judgment-point check

The inventory records the current file and its input validation role. Its check passed for all 48 files.

## 5. Interactions

The helper uses the same reply and acknowledgment paths. An uncertain delivery still calls for verification before resending.

## 6. External surfaces

Agents continue to use the existing conversation and reply format.

## 6b. Operator-surface quality

Invalid input produces a short refusal without reproducing its value.

## 6c. Delight the user

The owner keeps the existing connection without pairing again.

## 7. Multi-machine posture

Each machine updates both standard locations during installation, migration or startup. A local edit stays in place with the proposed version beside it.

## 8. Rollback cost

A revert restores the previous package. Each updated standard copy has a matching backup. An automatic rollback would need to recognize the new version.

## Self-action

The existing single request remains a single request.

## Related work

The helper changes in #4716 and #4820 supply the patterns for the local transport and the installer.

## Seen before

The count is one helper in a local reproduction. The test measures the helper only.

## Evidence pointers

Five tests failed on the original helper. All 65 focused tests passed on the final files. The compiled installer upgraded both original copies, kept their matching backups, recognized a repeat run and preserved a customized copy.

## Class-Closure Declaration

unbounded-self-action: n/a. The helper schedules no additional work.

## Second-pass review

**Reviewer:** Operations

Operations checked the previous version against the base, traced both installation destinations and reviewed all three test tiers. The local installation check exercised real replacement in addition to the unit check. The integration fixture runs outside the production privacy sandbox. Operations verified the inventory entry separately.
