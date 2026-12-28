# Recovery text is shown only to the person it belongs to: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the rule that recovery text is shown only to the person it belongs to was not the same in every place — surface: the text an agent gets after a long conversation is shortened

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/unit/standing-packet-hook.test.ts, tests/unit/pre-compact-steer.test.ts, tests/e2e/session-hooks-full-run-injections.test.ts.

- **Harm removed.** After a long conversation is shortened, the agent gets the saved words of its owner back. This recovery text must be shown only to the person it belongs to, by one rule in every place.
- **Smallest change.** Each of these scripts asks first. When memory privacy is off, ordinary sessions keep their recovery text. With privacy on, sessions without an audience label receive those words only when the agent has verified a single person.
- **Left out on purpose.** Any change to what is stored, to who counts as the owner, and to the live server.
- **Over-block and under-block.** If you share memory with named people, a session without an owner label may omit your saved words and wishes after its conversation is shortened, even when the live server can show them.
- **Failure.** A setting or a count that cannot be read means no. The session then starts without this part of its text; everything else runs.
- **Does the server wait?** One or two small local files are read in the script itself; no call leaves the machine and the server does not wait.
- **Layer and authority.** The rule only holds text back; it gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine decides from its own settings and its own count of people. With memory privacy on, a machine that has not finished counting shows nothing to a session without a label.
- **External surfaces.** None. No route and no page changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** the scripts that run when a conversation is shortened, the rules of memory privacy, and what has landed on both.
- **Found:** the live server has this rule.
- **Differs:** the same rule now stands in the scripts too.

## Constitution check

One completed run, 113 standards, four possible points, all answered here. The rule itself was set by the session that owns identity.

- **A session without a label may get the text when privacy is off or one person is verified.** With privacy off the agent works for one owner and its memory is not divided; that is the choice of the owner and stays as it was. With memory privacy on, each computer uses its own completed count. Computers can disagree until they see the same people.
- **Why not let a session without a label have the text when the server would allow it?** Because the scripts cannot know whom it serves. The omission is on purpose, is named above, and deletes nothing.
- **Scripts and server answer the same question twice.** They follow the same rule. Where they can differ, the script holds text back and never shows more. The cases name every kind of session, so a change on one side shows.
- **Each machine uses its own count.** That is so for the server too, and this change does not alter it. A count that is not finished or cannot be read means no.

## Framework generality

The scripts run for claude-code. The text codex-cli gets comes from the server.
