# A check of an outgoing message is kept in full, not only the very short ones: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 most real checks of outgoing messages were marked as too large to be kept, with 49,372 to 53,504 bytes against a limit of 40,000. — surface: the local record that allows a check of an outgoing message to be repeated later.

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/core/JudgmentProvenanceLog.ts. Test file: tests/unit/tone-gate-replay-input-capture.test.ts.

- **Harm removed.** A model checks each outgoing message before it is sent. So that such a check can be judged later, its input is kept on the same computer. The limit for that was 40,000 bytes. On 26 December 2026 most real inputs had 49,372 to 53,504 bytes, so only the marker 'too large' was kept. What stayed were the smallest ones. Whoever judges the checks by them gets a skewed picture.
- **Smallest change.** The separate limit for the input goes. The finished row is measured before it is written: if it is over the existing limit of 65,536 bytes, only the kept input is left out and the row says so. Everything else in it stays.
- **Left out on purpose.** What the model is asked and what it decides does not change. The input is still cleaned of credentials before it is kept, stays on the same computer, outside backup and sync, and goes after 14 days. The limit of a row does not change. Nothing new is switched on.
- **Over-block and under-block.** The rules given to the model can grow again. When a row no longer fits, its input is marked as too large again; the marker shows it with the size.
- **Failure.** If the input cannot be cleaned or measured, it is not kept, as before, and the message is sent or held just the same.
- **Does the server wait?** Nobody waits for it. One row is measured once more before it is written.
- **Layer and authority.** It changes no decision. It says only how much of a check is kept on the same computer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record stays on the computer that made the check. The part that other computers may read holds only the marker, never the input.
- **External surfaces.** Nothing on a page. In the local record the ordinary checks carry their input again.
- **Rollback.** Revert the commit. Rows already written stay readable and go after 14 days.

## Seen before

- **Searched:** what the limit protects, everything that is added to a row later, and who reads these rows.
- **Found:** the limit was that low because a row that grows too large is cut as a whole, and other readers then lose their fields. The rest of a row was only estimated.
- **Changed:** the finished row is measured, so nothing has to be estimated.

## Constitution check

One completed run, 113 standards, three possible points.

- **A second fixed limit in front of the exact measure:** right, and the code was changed. The draft had a limit of 60,000 bytes for the input besides the measure of the finished row. It is gone. Only an input larger than a whole row is passed over at once, because it could never be stored. A case with 62,000 bytes shows that such an input is now kept.
- **Inputs that do not fit are still left out:** true for a row over 65,536 bytes. The largest one seen would have made a row of under 56,000 bytes, so none of those seen is lost. A second place for larger inputs would be a new store with its own cleaning, retention and exclusion from backup and sync. That is not worth it for a case nobody has seen; the marker with its size would show it if it comes.
- **Fourteen days:** not touched by this change. It is the agreed time for this private content, and a longer one would keep people's messages longer.

## Framework generality

A record that is meant for judging a check holds the ordinary cases, and one large part never costs the rest of the row.
