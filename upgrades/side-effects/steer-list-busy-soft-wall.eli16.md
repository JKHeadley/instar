# Pending steers read busy; soft wall wording needs a CLI line (plain overview)

**Change class:** correction — corrects: observed: on 16 Dec 2026 a busy Codex session's pending steer list read as idle, so recovery typed /compact mid-task, and ordinary message text set the "window used up" flag on several sessions — surface: messages to a busy Codex session stay stuck in its input box behind a refused /compact, and the owner is told it cannot reply while it is working

## What went wrong
Instar watches each agent session's screen. If it believes the session's model window is used up, it first types /compact to shrink the conversation, but only when the screen shows the session is not in the middle of a task. Two mistakes combined on 16 December.

First, the "window used up" check was too loose. Any line on screen that mentioned the model window and then the word "limit" or "full" counted, including an ordinary message from another agent describing a problem. Once that happened the flag was saved and stayed set.

Second, the "is it mid-task?" check looked at the line just above the input box for a "Working (…)" line. Codex shows a list of messages it will feed into the running task ("Messages to be submitted after next tool call") between that line and the box. The check did not know that list, so a busy session read as idle. Instar typed /compact during a task, Codex refused it, and the refused command stayed in the input box. Every later message was added behind it, so nothing reached the session, and the owner was told the session could not reply while it was actually working.

## What changes
- The mid-task check now skips Codex's steer list the same way it already skipped Codex's queue, so a running task with waiting messages reads as busy.
- The mid-task check also recognises that list when a narrow screen wraps its heading onto two lines.
- The loose wordings now count only on a line the tool itself prints as an error: one that starts with an error mark or "Error:", or the tool's own banner offering /compact or /clear. A sentence that merely begins with the word "Error", or ordinary tool output, no longer counts. Real "conversation too long" errors still count exactly as before.

## What stays the same
Recovery steps, limits and timings are unchanged. A flag that was already saved before this change is not cleared by it.

## Seen before
- **Searched:** the queued-list skip, the narration guard, "steer" and "Messages to be submitted" in the history and tests of the monitoring code.
- **Found:** December 2026 (#4736) taught the mid-task check about Codex's queue; November 2026 (2026-11-18 history) taught the detector to ignore narration of "conversation too long" only.
- **Differs:** this teaches the mid-task check about the steer list too, and applies the narration guard to the other loose wordings.

## What a reader needs to decide
Nothing beyond the normal review. The change is small and a revert undoes it.
