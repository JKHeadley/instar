- **Harm:** A model checks each outgoing message before it is sent. So that such a check can be judged later, its input is kept on the same computer. The limit for that was 40,000 bytes. On 26 December 2026 most real inputs had 49,372 to 53,504 bytes, so only the marker 'too large' was kept. What stayed were the smallest ones. Whoever judges the checks by them gets a skewed picture.
- **Smallest change:** The separate limit for the input goes. The finished row is measured before it is written: if it is over the existing limit of 65,536 bytes, only the kept input is left out and the row says so. Everything else in it stays.
- **Left out on purpose:** What the model is asked and what it decides does not change. The input is still cleaned of credentials before it is kept, stays on the same computer, outside backup and sync, and goes after 14 days. The limit of a row does not change. Nothing new is switched on.

# Side-Effects Review — Group: a check of an outgoing message is kept in full, not only the very short ones

**Version / slug:** `group-larger-message-checks-are-kept-in-full`

**Change class:** correction — corrects: observed: on 26 December 2026 most real checks of outgoing messages were marked as too large to be kept, with 49,372 to 53,504 bytes against a limit of 40,000. — surface: the local record that allows a check of an outgoing message to be repeated later.

## Summary of the change

TONE_REPLAY_MAX_CAPTURE_BYTES is now the limit of a row, PROVENANCE_ROW_BYTE_CLAMP: larger parts could never be stored and are not cleaned at all. JudgmentProvenanceLog.recordDecision measures a finished row of messaging-tone-gate that holds replayParts; over the limit it drops only replayParts, sets captureVersion capture-oversize and captureBytes, and builds contextRedacted again. All other rows take the old way.

## Composition

The single member is upgrades/side-effects/larger-message-checks-are-kept-in-full.md, with its plain record upgrades/side-effects/larger-message-checks-are-kept-in-full.eli16.md and its release fragment upgrades/next/larger-message-checks-are-kept-in-full.md.

## Decision-point inventory

The measure is taken after the settlement fields and the public part were added, because both take room. The object the caller handed over is not changed. Inputs left out before this change cannot be brought back.

## 1. Over-block

None. It decides about a record, not about a message.

## 2. Under-block

A row that is too large even without the input is cut as before.

## 3. Level-of-abstraction fit

Simplest sound route: The caller cannot know what is added to a row later, so the exact measure stands where the row is finished. The first limit stays in front, so a very large input is not cleaned for nothing.

## Framework generality

A record that is meant for judging a check holds the ordinary cases, and one large part never costs the rest of the row.

## 4. Signal and authority

It changes no decision. It says only how much of a check is kept on the same computer. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The repeated check asks for the marker first and says 'capture-oversize', not 'broken'. The reader for put-off work finds its fields in every row.

## 6. External surfaces

Nothing on a page. In the local record the ordinary checks carry their input again.

## 7. Multi-machine posture

The record stays on the computer that made the check. The part that other computers may read holds only the marker, never the input.

## 8. Rollback cost

Revert the commit. Rows already written stay readable and go after 14 days.

## Conclusion

In the tests ordinary large inputs are kept and can be repeated exactly, and a row never loses its other fields because of them. The inputs marked as too large had 49,372 to 53,504 bytes, and their rows 1,693 to 2,311 bytes without them. Together that is under 56,000 bytes, so all of them would have been kept. After the installation, kept and left-out ones are counted for some hours.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeated try is added. The rows go after 14 days as before.

## Evidence pointers

tests/unit/tone-gate-replay-input-capture.test.ts. The inputs marked as too large had 49,372 to 53,504 bytes, and their rows 1,693 to 2,311 bytes without them. Together that is under 56,000 bytes, so all of them would have been kept. After the installation, kept and left-out ones are counted for some hours.

## Seen before

- **Searched:** what the limit protects, everything that is added to a row later, and who reads these rows.
- **Found:** the limit was that low because a row that grows too large is cut as a whole, and other readers then lose their fields. The rest of a row was only estimated.
- **Changed:** the finished row is measured, so nothing has to be estimated.

## Constitution check

One completed run, 113 standards, three possible points.

- **A second fixed limit in front of the exact measure:** right, and the code was changed. The draft had a limit of 60,000 bytes for the input besides the measure of the finished row. It is gone. Only an input larger than a whole row is passed over at once, because it could never be stored. A case with 62,000 bytes shows that such an input is now kept.
- **Inputs that do not fit are still left out:** true for a row over 65,536 bytes. The largest one seen would have made a row of under 56,000 bytes, so none of those seen is lost. A second place for larger inputs would be a new store with its own cleaning, retention and exclusion from backup and sync. That is not worth it for a case nobody has seen; the marker with its size would show it if it comes.
- **Fourteen days:** not touched by this change. It is the agreed time for this private content, and a longer one would keep people's messages longer.

## Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading both source files with what surrounds them, the three cases, the check whether a row can be repeated, and the readers of a row. The proof is the run named in this record, not this reading.

1. The exact measure stands on the finished row, right before the unchanged cut, and measures the same way. Only rows of this check that hold a kept input take the new way.
2. When a row is too large, only the kept input goes. The message, its fields and the marker for put-off work stay, and the part other computers may read is built again without the input.
3. Privacy is as ruled before: the content stays in the local part only, is cleaned of credentials before the limit is asked a second time, and is withheld when cleaning fails.
4. Measured in the local record, sizes only: inputs of 49,372 to 53,504 bytes with rows of 1,693 to 2,311 bytes without them. All would have been kept.
5. After the installation kept and left-out ones are counted for some hours.
6. The final version was read again after the constitution check: the separate limit is gone, the exact measure alone decides, and the first question only spares the cleaning of parts that could never fit. PASS.
