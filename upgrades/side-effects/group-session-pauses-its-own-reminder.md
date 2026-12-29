- **Harm:** A Codex session may make a reminder in ChatGPT without asking. When the work is done and the reminder is no longer needed, the same session was not allowed to switch it off: the approval check could not tell whose reminder it was, and asked. So the reminder went on, and the person got messages about work that was long finished.
- **Smallest change:** When a reminder has been made, its number is noted together with the conversation and the account that made it. A later call that does nothing except pause exactly this reminder, from the same conversation and the same account, passes without asking.
- **Left out on purpose:** Every other change of a reminder is asked about as before: a new text, a new time, switching it on again, ending or deleting it. The same holds for a reminder of another conversation or account, for reminders made before this change, and whenever the note cannot be read. A Codex refresh begins a new conversation, so it asks about older reminders as before.

# Side-Effects Review — Group: a session may pause the reminder it made itself

**Version / slug:** `group-session-pauses-its-own-reminder`

**Change class:** correction — corrects: observed: in December 2026 a Codex session could not pause a reminder it had made itself in ChatGPT, so the reminder went on and sent messages nobody needed any more — surface: the approval check before a connector tool is used, and the hook that reports a finished tool call

## Summary of the change

The hook sends created_reminder_id after a successful create. The events route hands it to noteReminder with the native conversation and the account of the running session, and removes it before the event is stored. The evaluate route calls reminderToPause and isOwnReminder on the machine of the session; the admission answers not-gated with own-schedule-pause.

## Composition

The single member is upgrades/side-effects/session-pauses-its-own-reminder.md, with its plain record upgrades/side-effects/session-pauses-its-own-reminder.eli16.md and its release fragment upgrades/next/session-pauses-its-own-reminder.md.

## Decision-point inventory

When does a pause pass? When the call holds only the number of the reminder and is_enabled false, and conversation and account are those that made it. Who says who made it? The tool's own answer to the successful create. What when anything is unclear? The call is asked about as before.

## 1. Over-block

A session that was refreshed, or moved to another machine, is asked about its older reminders although it made them. That is today's behaviour.

## 2. Under-block

A paused reminder may still have been wanted by the person. Nothing is lost: its text and its time stay, and it can be switched on again.

## 3. Level-of-abstraction fit

Simplest sound route: The approval check that already lets a session make a reminder. The hook only reports the number.

## Framework generality

Only sessions with the ChatGPT connector have this tool, which today means Codex. The rule looks at the tool and the conversation, not at the program. Claude Code, Gemini and pi sessions see no difference.

## 4. Signal and authority

One narrow permission is new: a session may switch off, without asking, a reminder it made without asking. It cannot change, move, end or delete it, and no approval is stored or widened. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The rule stands behind the settings of the person: a kind the person has blocked stays blocked, because only a question is replaced, never a refusal. Making a reminder stays free as before.

## 6. External surfaces

Fewer questions, and no more messages from a reminder that its own session has paused. No page, setting or text is new.

## 7. Multi-machine posture

The note lies on the machine where the session runs, and that machine reads it. When another machine leads, the question goes there as before, with the answer yes or no. A conversation that moves to another machine asks as before.

## 8. Rollback cost

Reverting brings the question back for every pause. The small file of notes is then not read by anything.

## Conclusion

Whoever made a reminder without asking can also pause it without asking, and nothing more. To be looked at after the installation: the first real pause of an own reminder. Did it pass without a question, and are its title, text and time the same as before?

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A note holds the number, the conversation, the account and the time. The newest five hundred notes are kept; older ones fall away, and their reminders are asked about as before.

## Evidence pointers

tests/unit/external-operation-gate-hook.test.ts, tests/integration/command-hook-reporter.test.ts, tests/e2e/trust-account-path-alive.test.ts, tests/unit/native-hook-events-consumers.test.ts. To be looked at after the installation: the first real pause of an own reminder. Did it pass without a question, and are its title, text and time the same as before?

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head e68aa02dc17ab95cced33662333e1aaaf07abe92.

1. The note is made from the answer of a successful creation, and only its number travels, without title or text. Checked.
2. Only a call that does nothing except pause exactly the noted reminder, from the same conversation and account, passes without a question. Checked.
3. A note that cannot be written does not disturb the report of the finished call. Checked.
4. An older leading machine ignores the new field and asks as before. Checked.
5. Accepted: that a pause leaves title, text and time as they are is taken from the provider's description of the tool. The first real pause after the installation is looked at.
