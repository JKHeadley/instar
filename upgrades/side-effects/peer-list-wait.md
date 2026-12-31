# Shorten list waits when a computer answers intermittently: side effects

**Change class:** correction — corrects: observed: One quick reply from an unreliable computer could make the next list wait the full five seconds again. — surface: Lists assembled from several computers, including Needs You, Accounts, sessions and chat search.

Tier 1. Runtime file: src/server/conversationPeerPages.ts. Test file: tests/unit/conversation-peer-pages.test.ts, tests/integration/telegram-reads-silent-machine.test.ts and tests/e2e/conversation-list-pins-alive.test.ts.

- **Harm removed.** One quick reply from an unreliable computer could make the next list wait the full five seconds again.
- **Smallest change.** Remember the last silence separately for each computer, even after a quick reply clears the retry delay.
- **Left out on purpose.** Existing saved page limits, retry delays and the ten second background request limit stay in place. People and sign-in repair lists still keep no old rows. Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines.
- **Over-block and under-block.** A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.
- **Failure.** A computer that needs more than two seconds after recovering may be missing from more lists during those ten minutes. The response names the computer. Its request can finish in the background, and a later read can include its rows.
- **Does the server wait?** The list waits only up to the applicable deadline. The original request continues in the background. Other server work continues during the wait.
- **Layer and authority.** Every list assembled through the shared reader uses this shorter wait, and so does chat search. Sending input, closing a session and restarting it do not use it. They still check the target directly with their original deadlines. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A silent failure or a request that takes the full normal wait records a silence. An early list response alone does not. A computer that still has not answered keeps the short wait even after ten minutes. Removing it from the pool clears its history.
- **External surfaces.** Lists assembled from several computers, including Needs You, Accounts, sessions and chat search.
- **Rollback.** Reverting restores the previous wait after a quick reply. The extra time is kept only in memory and needs no data conversion.
- LIVE: To be looked at after the installation: compare the time to open the list after one silence and after a reply. Check the missing computer label and the next complete read.

## Seen before

In the timed test a recovering computer answers in 1.5 seconds and its rows appear. A different computer with no silence history can still take 4.5 seconds. At exactly ten minutes the normal wait applies again if the computer has replied.

## Constitution check

The December 30 review at 23:52 Pacific checked 113 standards and raised three questions.

1. A single quick reply used to bring back the full five second wait on the next slow read. The existing 400 millisecond limit now applies after one silence. Applying it after recovery also left out a tested reply that took 1.5 seconds. The two second allowance includes that reply. A 2.5 second reply can still miss the list until the ten minute window expires. Tests cover both sides of that boundary. These are timing choices, with no claim that they are optimal. The background request keeps its normal deadline.
2. A list returning early leaves the request running. A later read can include the result where the reader retains pages. Readers that refresh automatically keep doing so. No new refresh mechanism was added. The wording no longer asks anyone to check again.
3. The retry delay answers when the next request can begin. A successful reply clears it. Reusing it to remember a silence would delay new requests or lose the silence on recovery. One time on the existing record separates those decisions without a new timer or another request.

## Framework generality

A missing response leaves the list incomplete. The server keeps the identity of the missing computer in the response.
