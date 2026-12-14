<!-- bump: patch -->
## What Changed
A message typed into a Claude Code session whose Enter is swallowed is now recovered every time, not once per session.

The session monitor re-presses Enter when a session sits idle with a pasted message still in its input box (Claude Code shows it as `[Pasted text #N]`). That retry was spent once per session lifetime: after a session's first recovery, any later stuck message stayed in the input box until some other message arrived and its Enter happened to send everything. Every new injection now re-arms the retry for the message it types, so each stuck message gets its own retry, and the retry still fires only once per message (no loop).

Two narrower fixes come with it. The check now accepts Claude Code's multi-line placeholder, `[Pasted text #N +K lines]`, which the old pattern missed. It also looks only at the live input line, so a placeholder left in the history above an empty prompt no longer counts.

## What to Tell Your User
Sometimes a message reached one of my sessions but sat unsent in its input box: the session only got it when the next message arrived, about nine minutes later in the case that showed this. The system that unsticks such messages used to work only once per session. It now works for every message, so messages between my sessions are acted on promptly. You do not need to do anything.

## Summary of New Capabilities
No new capability. The existing stuck-paste recovery now covers every message in a session, and the multi-line form of the pasted-text placeholder.

## Evidence
Observed on 14 Dec 2026: two hand-offs typed into an idle session at 04:45:42 and 04:45:47 were not submitted; the session's transcript shows one prompt at 04:54:53 holding both plus a third message whose Enter sent them all. The session's stuck-paste retry had already fired at 03:10:10, and the flag that spends it was cleared only when the session ended. Test: `tests/unit/stuck-paste-retry.test.ts` drives the real monitor tick of a real session manager. Two swallowed Enters in one session lifetime are each recovered with one Enter. A still-stuck paste is not pressed twice. A placeholder only in history presses nothing. The multi-line form is recovered. The placeholder check itself covers both forms, the live-line rule and wrapped input.
