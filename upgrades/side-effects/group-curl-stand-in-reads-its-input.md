# Side-Effects Review — The stand-in for curl reads its input, as the real curl does

**Version / slug:** `group-curl-stand-in-reads-its-input`

**Change class:** no-behaviour-change — three test files, no product code

## Three questions

1. **Harm removed, and how often:** on 24 December 2026 one full run passed only at the second try: a case of `slack-reply-delivery-id-script.test.ts` got an empty output. It was the only second try of that evening. Two other test files have the same stand-in.
2. **Smallest change:** one line in each of three stand-ins: read the input to its end before answering.
3. **Left out on purpose:** the reply scripts are not touched, because the real curl reads its input. The other stand-ins for these scripts read it already.

## What is known and what is inferred

- Known: the scripts hand their credentials to curl on its standard input and stop at the first broken pipe. A stand-in that ends without reading breaks the pipe of a writer that comes later.
- Known: with the writer held back by 0.2 seconds, 11 of the 33 cases in the three files failed in one trial and 8 in a second with the old stand-ins, none in either with the new ones.
- Known: in these tests every call of curl gets something handed in, so the new line does not wait forever. The WhatsApp script has one call without input, used when the token is missing; the tests always set one. A later case without a token would hang there.
- Inferred: that this was the cause in the run of 24 December 2026. The script and the empty output are the same; the error text of that run was not kept.

## What changes

- `tests/unit/slack-reply-delivery-id-script.test.ts`, `tests/unit/slack-reply-session-channel-arg.test.ts`, `tests/unit/reply-scripts-tone-reaction.test.ts`: the stand-in reads its input. No case is added, changed or removed.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

In the stand-ins, where the difference to the real program is.

## 4. Signal vs authority compliance

No authority: tests only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

None. Each stand-in lives in the temporary folder of its own case.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: these tests give the same answer on a busy machine. A longer time limit was left out: the pipe breaks at once, however long the limit is. Guard: the cases themselves.

## 7. Multi-machine posture
machine-local BY DESIGN: Tests only.

## Team posture
Who may see or act stays as it is: only test files change, no list, page or right is touched.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the earlier second tries of the reply scripts and the stand-ins for curl in all tests
- **Found:** a shared text for stand-ins of the Telegram script, which reads the input
- **Differs:** that one also rewrites the arguments of the Telegram script; these three files only need the input read.

## Constitution check

24 December 2026, 21:16 PT: one run, completed, 112 standards, one point: the place for the result of this check still held a placeholder. Answer: it is filled with this result. After the run one fact was added to the paper (the call without input in the WhatsApp script); the change is the same.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24.
