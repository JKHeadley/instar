# A clean check that finishes late still counts after a restart — Plain-English Overview

## The background

Our main machine, the Studio, checks the main branch over and over. A full check takes about forty minutes. When one passes cleanly, the Studio saves a note saying "this commit was fully checked here, on this tester, under this lease". That note is the baseline. Later merges can then be credited from the baseline without a full check each time, if their result is provably the same code. The Studio also keeps a short history of tests that needed a retry, so a test that keeps retrying is noticed.

## The problem

On a busy line, main often moves while a check is still running. When the check finishes, its commit is no longer the newest. The server already handles this sensibly in memory: if the late check was clean and everything about it matches (same machine, same tester, same lease, every lane green, no retries), it accepts that check as the baseline for the next commit.

But the saved note did not follow. For a late check, the server wrote only a weak note without the "fully checked" mark, and it never marked the retry history as known. At 07:04 this morning the Studio restarted, read those weak notes, threw away the retry history and started a full forty-minute check from scratch.

## The fix

The strong note is now saved at exactly one moment: when the server has already decided, under its existing rules, to use the late check as the baseline for the very next commit, and that commit's credit has passed every proof. At that moment it saves the strong note for the late check and marks the retry history known. If the credit is refused for any reason, nothing new is saved. The saved note and the saved "last green check" must already name the same run, so the save never contradicts itself. No new trust rule is added; the server only writes down what it already decided.

## What does not change

Who may be credited is unchanged. The startup rules are unchanged: a credited commit comes back after a restart only through the separate credit receipt (already in review), which proves its evidence again; this change just gives that receipt the strong note it needs. A late check whose credit was refused is saved as before.

## The safeguards

- Two readers who did not write it: the owner of the credit rules, and the security reader (it changes what a restarted server trusts from disk).
- A test replays this morning's exact sequence, with the real commit IDs.
- Undoing it is a single revert.

## What the reader needs to decide

Nothing. The Chief ruled this car to the front of the line.
