- **Harm:** whoever removes a phone gets the answer "removed" even if the signed record of it could not be written, for example because the disk is full. On this computer the phone is out at once. But the record is what the other computers go by, and nobody learns that it is missing.
- **Smallest change:** after a removal the route looks whether the record is there. If it is missing, the answer says "Removed here. The record was not saved yet; Instar tries again." instead of plain success.
- **Left out on purpose:** the phone is locked out on this computer at once, as before. Who may remove a phone, and the order of the steps, stay as they are.

# Side-Effects Review — Group: removing a phone says so when the record of it could not be saved

**Version / slug:** `group-phone-removal-says-when-its-record-is-missing`

**Change class:** correction — corrects: observed: on 27 December 2026 the code on main was read and answers "removed" also when the signed record of the removal could not be saved — surface: the route that removes a phone or a linked computer

## Summary of the change

mobilePairingRoutes.ts looks after a removal whether the signed list holds a removal for this device with this key. If not, it answers 202 with "pending-revocation-record". It also tries again for a phone that is already out but has no record.

## Composition

The single member is upgrades/side-effects/phone-removal-says-when-its-record-is-missing.md, with its plain record upgrades/side-effects/phone-removal-says-when-its-record-is-missing.eli16.md and its release fragment upgrades/next/phone-removal-says-when-its-record-is-missing.md.

## Decision-point inventory

One, by a fixed rule: is there a removal in the signed list for exactly this device and exactly this key? No text is interpreted and no model is asked.

## 1. Over-block

None. The removal itself happens as before.

## 2. Under-block

If a phone is held on another computer and that one cannot save its record, the page still gives its general sentence that the removal is not confirmed, without the exact reason.

## 3. Level-of-abstraction fit

Simplest sound route: the route itself, the only place that knows both the removal and its record.

## Framework generality

The list of phones and computers belongs to the server, not to a framework. It is the same for agents on claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

None is added or taken away. The same callers may remove the same phones. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The repair at the start of the server stays and uses the same list. The question to the owner before removing a phone that can approve has its own answer and is not touched.

## 6. External surfaces

One answer of the route that removes a phone; the page shows its sentence.

## 7. Multi-machine posture

The record is written on the computer that holds the phone and travels to the others from there. This change says honestly whether it was written here. It does not claim that other computers have received it.

## 8. Rollback cost

Revert the commit. Records already written stay valid.

## Conclusion

With invented phones, a removal is called complete only when its record can be read back. Nothing was counted. That a failed write still gave "removed" was read in the code of the route.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One request tries once, and the next start of the server tries once more. While the server keeps running, nothing repeats it by itself.

## Evidence pointers

tests/integration/mobile-native-signed-records.test.ts. Nothing was counted. That a failed write still gave "removed" was read in the code of the route.

## Seen before

- **Searched:** the route that removes a phone, the signed list of devices, what happens at the start of the server, and the page with the phones.
- **Found:** a failed write was noted in the log only. The next start of the server adds the missing record, but until then the answer claimed more than was true.
- **Not a repeat:** main still answers "removed"; three new cases fail there.
- **Honest limit:** shown with invented phones and a write that fails on purpose, not on a real full disk.

## Constitution check

One completed run on 27 December 2026 at 11:08 Pacific, 113 standards, two possible points:

- **Close the Loop:** true that the missing record is written only at the next start of the server or when the removal is asked for again. That was so before this change as well; new is that the person learns it, where the answer used to be a plain "removed". A failed write is still reported to the agent's own fault list, the missing record is found again at every start, and an update restarts the server. The phone is locked out on this computer from the first moment. A repeat while the server keeps running is not part of this change; the paper names that limit.
- **Judgment Within Floors:** one attempt per request is the existing way, not a new limit. Trying again at once would meet the same full disk, and the person can ask again at any time, which this change makes work: before, a repeated request did not write the missing record.

## Second-pass review

**Reviewer:** Ladder Operations and Identity, two sessions that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS, by both

1. The phone is locked out on this computer in every case, before the answer is given.
2. Only a removal for this very device with this very key counts as recorded.
3. A first version would have left an old entry without a key pending for ever. That was found in the reading and corrected on the same day, with its own case.
4. The answer makes no statement about other computers.
5. The three planned cases fail without the change.

Identity confirmed the exact head 2089be2e in faa74347-91d3-4e12-bcb9-1c221b3d56a2, including the local removal and retry at restart.
