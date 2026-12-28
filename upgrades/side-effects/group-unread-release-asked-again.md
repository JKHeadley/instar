- **Harm:** on 27 December 2026 at 19:12 a green change was tested a second time, although it shared no file with the landing before it. That took ten minutes in which nothing else could be tested. Four minutes earlier the same question about the same main had been answered the other way. The likely cause: the release above that landing could not be read for a moment, and that was taken for a release that is not right.
- **Smallest change:** a release whose proof could not be read is now marked as unread. The merge step then keeps the green result and asks again, as it already does for an ordinary landing it could not read.
- **Left out on purpose:** what may land. A green change passes only when every commit in between was read and proved, as before. A release that was read and is not right still means a new test at once. The number of repeats is the existing one, three for each version of a change.

# Side-Effects Review — Group: a release that could not be read no longer makes a green change run twice

**Version / slug:** `group-unread-release-asked-again`

**Change class:** correction — corrects: observed: on 27 December 2026 at 19:12 the merge step answered not apart for a green change that shared no file with the landing before it, four minutes after the same question about the same main had been answered with apart, and the change was tested a second time — surface: the merge step of the test line

## Summary of the change

commitInfo in serviceSeams.ts notes whether one of its reads for a release came back empty and says so as releaseUnread when there is no proof. In LocalVerifyService.ts chainCommit passes the mark on, landingsLeaveRunAlone answers unreadable for such a release while the head has a retry left, and the log line of the merge step names the commit it stopped at.

## Composition

The single member is upgrades/side-effects/unread-release-asked-again.md, with its plain record upgrades/side-effects/unread-release-asked-again.eli16.md and its release fragment upgrades/next/unread-release-asked-again.md.

## Decision-point inventory

One, by a fixed rule: whether a missing proof means unread or not right. No model is asked.

## 1. Over-block

None. A green change that would have been tested again now waits for the next look at its status, at most three times, and is then tested again as before.

## 2. Under-block

None. The new mark never lets a change through. Only a proof does, and the mark exists only where the proof is missing.

## 3. Level-of-abstraction fit

Simplest sound route: the function that reads the release, because only there it is known whether a read failed, and the function that already tells an unread landing from one that shares a file.

## Framework generality

The change is in the server that runs the tests. It is the same for changes made with claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

None is added. The merge step keeps the green one step longer or starts the test it would have started before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The retry for a kept green, its limit of three for each head and its end are the existing ones and are shared with the other reads that may fail. An ordinary landing that stays unreadable is still left to the next look of the merge watcher; an unread release is tested again instead.

## 6. External surfaces

Whether a finished green result is used or a second test is started, and one more word in the log of the test line.

## 7. Multi-machine posture

Only the machine that leads the test line decides about a landing. Two other places ask the same question about a test that is still running; they treat unread and not apart alike, before and now.

## 8. Rollback cost

Revert the commit. No stored data changes its form; the additional word in the log is read by nothing.

## Conclusion

With a made-up code host a green change survives an unread release and lands with one test, while a release that is not right still leads to a new test at once. No additional read. The answers that were asked for already are looked at once more, in memory.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each repeat ends in a landing, a new test or the existing end of a kept result. Nothing new is stored.

## Evidence pointers

tests/unit/localVerify/handoffReadRetry.test.ts, tests/unit/localVerify/serviceSeams-releaseUnread.test.ts. No additional read. The answers that were asked for already are looked at once more, in memory.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read both source files and all three callers on 27 December 2026.

**Verdict:** PASS

1. Nothing lands that would not have landed before. Only a number lets a green change through, and a number still comes only from a proved release, by the unchanged check, or from a landing in other files. The new mark appears only where the proof is missing, so it can never stand beside one.
2. A failed read keeps the green through the existing retry. After three tries for the same head the answer is "not apart" and the new test comes. The store of kept results is then not asked, so nothing is left lying.
3. If the tries were already used up by another failed read, the change is tested again at once, as before.
4. The two other callers, for a test on another machine and for a test that is still running here, look only for a number. For them nothing changes.
5. A release that is not right and also had one failed read is asked again too, at most three times, and then tested. That is right and costs only the short wait.
