# Removing a phone says so when the record of it could not be saved: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 the code on main was read and answers "removed" also when the signed record of the removal could not be saved — surface: the route that removes a phone or a linked computer

Tier 1. Runtime file: src/server/mobilePairingRoutes.ts. Test file: tests/integration/mobile-native-signed-records.test.ts.

- **Harm removed.** Whoever removes a phone gets the answer "removed" even if the signed record of it could not be written, for example because the disk is full. On this computer the phone is out at once. But the record is what the other computers go by, and nobody learns that it is missing.
- **Smallest change.** After a removal the route looks whether the record is there. If it is missing, the answer says "Removed here. The record was not saved yet; Instar tries again." instead of plain success.
- **Left out on purpose.** The phone is locked out on this computer at once, as before. Who may remove a phone, and the order of the steps, stay as they are.
- **Over-block and under-block.** Over-block: none; nothing is refused that was allowed. Under-block: a phone held on another computer.
- **Failure.** If the record cannot be written, the phone is out here and the answer says what is missing. If the list of phones itself cannot be written, the existing error comes as before.
- **Does the server wait?** No. The check reads the signed list once after the removal.
- **Layer and authority.** None is added or taken away. The same callers may remove the same phones. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record is written on the computer that holds the phone and travels to the others from there. This change says honestly whether it was written here. It does not claim that other computers have received it.
- **External surfaces.** One answer of the route that removes a phone; the page shows its sentence.
- **Rollback.** Revert the commit. Records already written stay valid.
- LIVE: on with the installation.

## Seen before

- **Searched:** the route that removes a phone, the signed list of devices, what happens at the start of the server, and the page with the phones.
- **Found:** a failed write was noted in the log only. The next start of the server adds the missing record, but until then the answer claimed more than was true.
- **Not a repeat:** main still answers "removed"; three new cases fail there.
- **Honest limit:** shown with invented phones and a write that fails on purpose, not on a real full disk.

## Constitution check

One completed run on 27 December 2026 at 11:08 Pacific, 113 standards, two possible points:

- **Close the Loop:** true that the missing record is written only at the next start of the server or when the removal is asked for again. That was so before this change as well; new is that the person learns it, where the answer used to be a plain "removed". A failed write is still reported to the agent's own fault list, the missing record is found again at every start, and an update restarts the server. The phone is locked out on this computer from the first moment. A repeat while the server keeps running is not part of this change; the paper names that limit.
- **Judgment Within Floors:** one attempt per request is the existing way, not a new limit. Trying again at once would meet the same full disk, and the person can ask again at any time, which this change makes work: before, a repeated request did not write the missing record.

## Framework generality

The list of phones and computers belongs to the server, not to a framework. It is the same for agents on claude-code, codex-cli, gemini-cli or another framework.
