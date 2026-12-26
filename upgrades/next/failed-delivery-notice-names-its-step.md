# A delivery notice that failed names its step in the log

## What Changed

Two lines in the log of the server, "session delivery notice unavailable" and "session delivery notice retry retained", now name the step after the kind of the error: saving the attention item, clearing the attention item, sending the notice, or confirming the notice with the number of the answer. A code follows only if it is on a short fixed list, such as ECONNREFUSED or SQLITE_BUSY. A failure before the first step is written as "step: not named".

## What to Tell Your User

If your agent could not tell you that a reply was held up, its log now says at which step that failed, so the cause can be found.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with the real runtime and the real part that gives the notice: for a refused connection the old line ended with "TypeError", the new one with "TypeError, step: sending the notice, code: ECONNREFUSED". Four new cases with the real runtime and the real part that gives the notice; the platform and the notice are stand-ins. Three are planned to fail without the change: a refused connection at once and a busy database at the later scan; an answer other than yes; and a failure before the first step, with an unknown code and a message that must not appear. One is a control that passes before and after: the very same error goes on, also one that can not be written to.
