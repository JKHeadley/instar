# A session may pause the reminder it made itself: side effects

**Change class:** correction — corrects: observed: in December 2026 a Codex session could not pause a reminder it had made itself in ChatGPT, so the reminder went on and sent messages nobody needed any more — surface: the approval check before a connector tool is used, and the hook that reports a finished tool call

Tier 1. Runtime file: src/core/trustJourney/ownReminders.ts, src/core/trustJourney/TrustJourneyRuntime.ts, src/core/trustJourney/admission.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, src/commands/init.ts. Test file: tests/unit/external-operation-gate-hook.test.ts, tests/integration/command-hook-reporter.test.ts, tests/e2e/trust-account-path-alive.test.ts, tests/unit/native-hook-events-consumers.test.ts.

- **Harm removed.** A Codex session may make a reminder in ChatGPT without asking. When the work is done and the reminder is no longer needed, the same session was not allowed to switch it off: the approval check could not tell whose reminder it was, and asked. So the reminder went on, and the person got messages about work that was long finished.
- **Smallest change.** When a reminder has been made, its number is noted together with the conversation and the account that made it. A later call that does nothing except pause exactly this reminder, from the same conversation and the same account, passes without asking.
- **Left out on purpose.** Every other change of a reminder is asked about as before: a new text, a new time, switching it on again, ending or deleting it. The same holds for a reminder of another conversation or account, for reminders made before this change, and whenever the note cannot be read. A Codex refresh begins a new conversation, so it asks about older reminders as before.
- **Over-block and under-block.** Whether a session may pause a reminder without asking.
- **Failure.** If the note cannot be written, the reminder is still made and one line without its number goes into the log; a later pause is asked about as before. If the notes cannot be read, every pause is asked about as before, until somebody removes the broken file.
- **Does the server wait?** None. The note is written after the reminder was made, and the hook does not wait for it. One small file is read when a session wants to pause a reminder, and only then.
- **Layer and authority.** One narrow permission is new: a session may switch off, without asking, a reminder it made without asking. It cannot change, move, end or delete it, and no approval is stored or widened. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The note lies on the machine where the session runs, and that machine reads it. When another machine leads, the question goes there as before, with the answer yes or no. A conversation that moves to another machine asks as before.
- **External surfaces.** Fewer questions, and no more messages from a reminder that its own session has paused. No page, setting or text is new.
- **Rollback.** Reverting brings the question back for every pause. The small file of notes is then not read by anything.
- LIVE: on with the installation

## Seen before

- **Searched:** the approval check, its forwarding to the leading machine, both copies of the hook that reports finished tool calls, and every place that names the reminder tools.
- **Reused:** the existing report of a finished call, the binding of a caller to a running session, the forwarding of a question to the leading machine, and three test files that already start these parts.
- **Not used:** the title or the time of a reminder. They are no proof of who made it.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **A role grows only by the person's grant.** Kept: a session may already make a reminder without asking. Pausing it takes back a part of that same act, reaches nothing else, and can be undone. The settings of the person come first: where the person has blocked this kind of act, the pause stays blocked.
- **Every authorization is a candidate standing grant.** Kept: this change takes one repeated question away. For all other calls the existing rule about standing permissions decides, as before; nothing is asked that was not asked until now.
- **Judgment within floors.** The limit of five hundred notes keeps the file from growing for ever. Beyond it the old question comes back for the oldest reminders, and nothing is lost. Which reminders have ended is not known on the machine, so age is the only fair order.
- **Always a multi-machine entity.** The note is read on the machine where the session runs, also when another machine leads. Only a conversation that moves to another machine loses it and asks as before. The rare case does not justify a new shared record.
- **No deferrals.** The rule itself is shown by the tests of this change. The look at the first real pause has an owner, the builder of this change, and stands in the list of looks owed after the installation.

## Framework generality

Only sessions with the ChatGPT connector have this tool, which today means Codex. The rule looks at the tool and the conversation, not at the program. Claude Code, Gemini and pi sessions see no difference.
