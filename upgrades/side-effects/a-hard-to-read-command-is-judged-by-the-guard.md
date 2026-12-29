# A command that is only hard to read is judged by the guard, not refused unread: side effects

**Change class:** correction — corrects: observed: since 28 December 2026 a shell command that was only written in an unusual way was refused in sessions whose owner had allowed them to work without prompts, and nobody had looked at what it does — surface: the permission question of Claude Code in agent sessions

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/commands/init.ts. Test file: tests/unit/permission-question-hook.test.ts.

- **Harm removed.** Claude Code asks before a shell command that it cannot read safely, also in a session whose owner has allowed it to work without prompts. That question only says how the command is written, not that it does harm. The hook that answers it said no every time. So sessions stopped at harmless commands and went to ask somebody.
- **Smallest change.** The hook asks the guard against destructive commands once more about the same command. If the guard has nothing against it, the answer is yes. In every other case it stays no.
- **Left out on purpose.** Every refusal of the guard stays. A session whose owner has not allowed it to work without prompts still asks, and every other kind of question is left to Claude Code as before. No key is pressed for anybody. A command that was refused earlier is not started again. If the guard fails or takes too long, the answer is no. The agents' guide still says that for Claude Code nobody answers such questions by machine. That sentence is about pressing keys on the screen, which stays so; the next change of this hook, ordered for 31 December 2026, adds the one question that the hook answers.
- **Over-block and under-block.** What happens to a shell command that Claude Code cannot read safely, in a session that may work without prompts.
- **Failure.** If the guard is missing, breaks off, does not take the whole command, or needs longer than twenty seconds, the answer is no, and the session is asked to say in plain words what it meant to do.
- **Does the server wait?** Yes, for the guard, which looks at the command once more. In a trial that took less than a fifth of a second. The limit is twenty seconds.
- **Layer and authority.** The hook gains a yes, but no judgment of its own: it passes on what the guard says. The right to work without prompts comes from the owner's own setting for the session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers for its own sessions, with the guard that lies beside the hook. A computer gets the new hook with its own update; until then it answers as before.
- **External surfaces.** The answer to one kind of permission question, inside the session. No page, no setting and no message to a person is new.
- **Rollback.** Reverting brings the no back for every such command with the next update. Nothing is stored except the record of answers.
- LIVE: on with the installation

## Seen before

- **Searched:** the hook for permission questions, the place where it is written and entered in the settings, the guard that runs before every shell command, and the tests of both.
- **Reused:** the guard that is already there and its way of answering, the condition that picks out exactly this one question, and the existing record of answers.
- **Not reused:** a list of harmless ways to write a command. It would be a second judge beside the guard.

## Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named three points; all are answered here.

- **A silent guard is no proof that a command is harmless.** Right, and named as a limit. It is the same measure as for every command that Claude Code can read: the guard looks at each of them, and what it has nothing against runs. Before this change a command was refused without anybody looking at it, which was no proof of harm either.
- **Every word of the guard counts as a no, also a mere warning.** Changed in part. Before, every one of these commands was refused. Now only those are left for which the guard asks for a check, fails, is slow, or says something unknown. No harm was seen from these. The next change of this hook, planned for 31 December 2026, takes up exactly these remaining cases. Until then they stay a no, and the record keeps the reasons apart, so that they can be counted. A real refusal of the guard stays a no.
- **Things that need the owner's sign-off, such as spending.** Their own checks stay where they are and look at the act itself, whatever way the command is written. The hook opens none of them. The right to work without prompts comes from the owner's own setting.

## Framework generality

Only Claude Code asks this question. Sessions of other agent programs never reach this hook, and nothing changes for them.
