# A release that could not be read no longer makes a green change run twice: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 at 19:12 the merge step answered not apart for a green change that shared no file with the landing before it, four minutes after the same question about the same main had been answered with apart, and the change was tested a second time — surface: the merge step of the test line

Tier 1. Runtime file: src/localVerify/serviceSeams.ts, src/localVerify/LocalVerifyService.ts. Test file: tests/unit/localVerify/handoffReadRetry.test.ts, tests/unit/localVerify/serviceSeams-releaseUnread.test.ts.

- **Harm removed.** On 27 December 2026 at 19:12 a green change was tested a second time, although it shared no file with the landing before it. That took ten minutes in which nothing else could be tested. Four minutes earlier the same question about the same main had been answered the other way. The likely cause: the release above that landing could not be read for a moment, and that was taken for a release that is not right.
- **Smallest change.** A release whose proof could not be read is now marked as unread. The merge step then keeps the green result and asks again, as it already does for an ordinary landing it could not read.
- **Left out on purpose.** What may land. A green change passes only when every commit in between was read and proved, as before. A release that was read and is not right still means a new test at once. The number of repeats is the existing one, three for each version of a change.
- **Over-block and under-block.** Over-block: none added. Under-block: none added, a landing still needs a proof for every commit in between.
- **Failure.** If the code host stays silent, the change is tested again after the third repeat. If the green is not looked at again within an hour, the existing rule for kept results applies, as for an ordinary landing.
- **Does the server wait?** At most three more looks for each version of a change, each at the next good read of its status.
- **Layer and authority.** None is added. The merge step keeps the green one step longer or starts the test it would have started before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line decides about a landing. Two other places ask the same question about a test that is still running; they treat unread and not apart alike, before and now.
- **External surfaces.** Whether a finished green result is used or a second test is started, and one more word in the log of the test line.
- **Rollback.** Revert the commit. No stored data changes its form; the additional word in the log is read by nothing.
- LIVE: on with the installation.

## Seen before

- **Searched:** every caller of the question whether landings leave a run alone, every place that reads a commit of main, what each does with an answer that is missing, and the open changes at the same files.
- **Found:** the repeat for an unread landing exists since 22 December. A release is read in several calls, and only the first of them could answer with unread; when a later one failed, the proof was simply absent.
- **Not a repeat:** on main the new test keeps no green: it answers not-apart for a release that nobody could read.
- **Honest limit:** the log of 27 December does not name the failed read. It is concluded from the code and from the two different answers. From now on the log names the commit at which the question stopped. To be looked at after the installation: the first such line.

## Constitution check

One completed run on 27 December 2026 at 19:26 Pacific, 113 standards, three possible points:

- **Three repeats, then a new test (Judgment Within Floors):** on purpose. Three is the existing limit for every read of the merge step that may fail, shared by all of them, and this change does not set a new one. Without a fixed end a silent code host could keep a finished change waiting. The price at the end is one test of ten minutes, which is what happened at the first failed read until now.
- **After the last repeat the line says not apart (Verify the State, Not Its Symbol):** the decision is right, a new test, and the word is the one that leads to it. What happened stays readable: up to three lines before it say unreadable for the same change, and every line names the commit at which the question stopped. When the repeats were used up by other failed reads, those are in the same log.
- **The look at the first line after the installation (No Deferrals):** it cannot be done before the installation. It is entered in the list of looks owed after an installation, with the session that wrote the change as its owner. The behaviour itself is tested here from the green result to the landing.

## Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.
