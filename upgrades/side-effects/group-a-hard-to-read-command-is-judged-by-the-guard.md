- **Harm:** Claude Code asks before a shell command that it cannot read safely, also in a session whose owner has allowed it to work without prompts. That question only says how the command is written, not that it does harm. The hook that answers it said no every time. So sessions stopped at harmless commands and went to ask somebody.
- **Smallest change:** The hook asks the guard against destructive commands once more about the same command. If the guard has nothing against it, the answer is yes. In every other case it stays no.
- **Left out on purpose:** Every refusal of the guard stays. A session whose owner has not allowed it to work without prompts still asks, and every other kind of question is left to Claude Code as before. No key is pressed for anybody. A command that was refused earlier is not started again. If the guard fails or takes too long, the answer is no. The agents' guide still says that for Claude Code nobody answers such questions by machine. That sentence is about pressing keys on the screen, which stays so; the next change of this hook, ordered for 31 December 2026, adds the one question that the hook answers.

# Side-Effects Review — Group: a command that is only hard to read is judged by the guard, not refused unread

**Version / slug:** `group-a-hard-to-read-command-is-judged-by-the-guard`

**Change class:** correction — corrects: observed: since 28 December 2026 a shell command that was only written in an unusual way was refused in sessions whose owner had allowed them to work without prompts, and nobody had looked at what it does — surface: the permission question of Claude Code in agent sessions

## Summary of the change

auto-approve-permissions.js still picks out exactly one question: a Bash command without suggested rules in bypassPermissions mode. It now runs dangerous-command-guard.sh beside it with the same input. It took the whole input, ends with 0 and says nothing: allow. Anything else: the deny of before, with a fixed reason in the record. The updater writes the new hook on every update.

## Composition

The single member is upgrades/side-effects/a-hard-to-read-command-is-judged-by-the-guard.md, with its plain record upgrades/side-effects/a-hard-to-read-command-is-judged-by-the-guard.eli16.md and its release fragment upgrades/next/a-hard-to-read-command-is-judged-by-the-guard.md.

## Decision-point inventory

Can a command now run that the guard stops? No, the guard runs before every command as before, and it is asked again here. Can a request of the guard to check first be taken for a yes? No, any word from the guard keeps the no. Does it reach a session whose owner wants to be asked? No, the mode is part of the condition. What if the event looks different one day? Then the question stays undecided.

## 1. Over-block

A guard that is slow or fails still leads to a no that says nothing about the command. The record names that reason, so that it can be counted.

## 2. Under-block

A harmful command that the guard does not know, written in a way that Claude Code cannot read, now runs in such a session. The same holds today for one that Claude Code can read. The guard is the one place that judges both. A finished handover confirms that the text was written to the guard; it cannot prove on its own that the guard read every byte.

## 3. Level-of-abstraction fit

Simplest sound route: In the hook that already answers this question, with the judgment of the guard that already exists.

## Framework generality

Only Claude Code asks this question. Sessions of other agent programs never reach this hook, and nothing changes for them.

## 4. Signal and authority

The hook gains a yes, but no judgment of its own: it passes on what the guard says. The right to work without prompts comes from the owner's own setting for the session. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The guard still runs before each command, on its own. The helper for open menus is not touched. The updater writes this hook anew on each update, so agents that exist get it the same way as new ones.

## 6. External surfaces

The answer to one kind of permission question, inside the session. No page, no setting and no message to a person is new.

## 7. Multi-machine posture

Each computer answers for its own sessions, with the guard that lies beside the hook. A computer gets the new hook with its own update; until then it answers as before.

## 8. Rollback cost

Reverting brings the no back for every such command with the next update. Nothing is stored except the record of answers.

## Conclusion

What a command does decides, not how it is written. To be looked at on 1 January 2027, reading only and entered as an owed look with its day: how many of these questions were answered yes and how many no, by reason, and what the commands behind each no were meant to do. The guard's own refusals are counted beside them.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One answer for each question. Nothing repeats, and a refused command is not tried again by the hook.

## Evidence pointers

tests/unit/permission-question-hook.test.ts. To be looked at on 1 January 2027, reading only and entered as an owed look with its day: how many of these questions were answered yes and how many no, by reason, and what the commands behind each no were meant to do. The guard's own refusals are counted beside them.

## Seen before

- **Searched:** the hook for permission questions, the place where it is written and entered in the settings, the guard that runs before every shell command, and the tests of both.
- **Reused:** the guard that is already there and its way of answering, the condition that picks out exactly this one question, and the existing record of answers.
- **Not reused:** a list of harmless ways to write a command. It would be a second judge beside the guard.

## Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named three points; all are answered here.

- **A silent guard is no proof that a command is harmless.** Right, and named as a limit. It is the same measure as for every command that Claude Code can read: the guard looks at each of them, and what it has nothing against runs. Before this change a command was refused without anybody looking at it, which was no proof of harm either.
- **Every word of the guard counts as a no, also a mere warning.** Changed in part. Before, every one of these commands was refused. Now only those are left for which the guard asks for a check, fails, is slow, or says something unknown. No harm was seen from these. The next change of this hook, planned for 31 December 2026, takes up exactly these remaining cases. Until then they stay a no, and the record keeps the reasons apart, so that they can be counted. A real refusal of the guard stays a no.
- **Things that need the owner's sign-off, such as spending.** Their own checks stay where they are and look at the act itself, whatever way the command is written. The hook opens none of them. The right to work without prompts comes from the owner's own setting.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the whole difference on 29 December 2026.

**Verdict:** CODE PASS on 29 December 2026 on head 1010b2a50fc31cc955dbac1db9c3fb48aa1a00a5.

1. The first version was read before. Two points came back: the guard must get exactly the text that was judged, and a handover to the guard that fails must be a no. Both are built, each with a case.
2. The hook freezes one input, rejects errors of the pipe and incomplete writes, and takes a yes only from an end with 0 and nothing said on either stream. A request to check first and an unknown answer have reasons of their own.
3. For precision: a finished handover confirms that the text was written to the guard. It cannot prove on its own that the guard read every byte. The record says so.
4. The added cases were read, not run again by the reader.
