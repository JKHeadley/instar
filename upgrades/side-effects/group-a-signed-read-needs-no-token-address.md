- **Harm:** on 24 December 2026 at 20:55 one of five machines was missing from five of 23 views that show all machines (decision quality, judgments, completion claims, disks and topic lists), at every look, because its address may not receive an access token. Since that morning these reads go signed and send no token, so the address no longer matters for them. Possible behind it, not seen: the disk watcher leaves the same machine out without a word, so a low-disk warning due there would not be posted.
- **Smallest change:** one shared check, peerReadAllowed, asks for an approved address only when the read would send the token. The nine places that asked too early use it.
- **Left out on purpose:** the rule which addresses may receive a token, which is unchanged; views whose reads are not signed yet; and commands to other machines.

# Side-Effects Review — Group: a signed read needs no address approved for the token

**Version / slug:** `group-a-signed-read-needs-no-token-address`

**Change class:** correction — corrects: observed: on 2026-12-24 at 20:55 one machine was missing from five of 23 views of all machines, at every look, refused for its address although these reads send no token — surface: views of all machines and the disk watcher

## Summary of the change

Nine places that read other machines ask for an approved address only when the token would be sent. Tier 1, about 40 lines in eight runtime files.

## Composition

The single member is upgrades/side-effects/a-signed-read-needs-no-token-address.md, with its plain record upgrades/side-effects/a-signed-read-needs-no-token-address.eli16.md and its release fragment upgrades/next/a-signed-read-needs-no-token-address.md.

## Decision-point inventory

One, narrowed: whether another machine may be asked. The rule for addresses that may receive the token is not changed; it is no longer asked for reads that send none.

## 1. Over-block

Less than before. A machine is no longer refused for a rule that does not apply.

## 2. Under-block

The token cannot reach a refused address: a signed read that fails is not repeated with the token, and the unsigned answer to a disk warning is closed for such an address.

## 3. Level-of-abstraction fit

Simplest sound route: one small function beside the signed read, used by every place. Moving the check into the shared reader would be cleaner still, but would change every caller, also those that report a refusal in their own words.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: it concerns how machines read each other, not the program in a session.

## 4. Signal and authority

The rule for the token keeps its authority. It is only no longer applied where no token is sent. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Views that show other machines can now show one more. Their size limits, time limits and field lists are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture

This is a change between machines. A machine with an address that may not receive a token is now read by the others when the signed way is set up. Without the signed way it is left out as before. An older machine refuses the signed read and is shown as failed, as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

In the tests a machine that answers signed questions is no longer missing because of its address. That the live fault has stopped is not claimed: it can only be seen after an installation, when the same five views are looked at again. Seen live on 24 December 2026 on version 1.3.2471: one machine was refused in five of 23 views, three times out of three where it was repeated. The disk watcher has recorded 255 posts since 20 November and none of them concerns that machine; nothing shows that a warning was lost. The test over the source has a fixed list of the 23 files that read other machines today; it does not see a new file.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one more machine is asked at the times that exist already.

## Evidence pointers

tests/unit/peer-read-address.test.ts and tests/integration/pool-views-signed.test.ts, and the live look at 23 views.

## Seen before

- **Searched:** the history of the signed reads, every place that checks an address before it reads another machine, and open changes that touch them.
- **Found:** #5076 and #5080 of 24 December made these reads signed. #5080 and #5103 already skip the address check for the views they touched. The other places kept the old order.
- **Differs:** this change gives the rule one name, uses it in the remaining places, and adds a test that finds a place that checks too early.

## Constitution check

One run, completed, one possible finding.

- **Bug-Fix Evidence Bar.** The finding is right that the live fault can only be seen gone after an installation. The record now says so and does not claim it. What is shown before that: the fault was seen live, the new tests fail without the repair for that very reason, and they pass with it. After the installation the same five views are looked at again.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change; the security side by Identity and Security Levels, a second separate session

**Verdict:** PASS on the code from both, on 24 December 2026, by reading. They ran nothing.

1. No token can reach a refused address. A signed path returns the signed answer or throws; the code that sends the token is not reached after it.
2. The answer to a disk warning is closed for a refused address when the signed way is missing. The warning then stays due at the other machine.
3. The first phone stays closed on doubt: no address, no answer, an error or an unreadable list all count as not checked.
4. The remaining uses of the old check were gone through. None of them stops a read that only goes signed.
5. The test over the source has a fixed list of the 23 files of today. A new file is not seen by it; this is accepted and said in the record.
6. Identity asked not to claim that every read is signed: a server without a configured token reads another disk directly, without a token. The record says so.
