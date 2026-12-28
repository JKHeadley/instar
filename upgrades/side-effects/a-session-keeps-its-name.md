# A session keeps its name when its topic gets another one: side effects

**Change class:** correction — corrects: observed: on 2026-12-28, topics could not be given a clearer name without their sessions losing the name that messages and orders are addressed to — surface: a renamed topic's session comes back under the name it had

Tier 1. Runtime files: src/core/SessionManager.ts. Test files: tests/unit/session-manager-behavioral.test.ts.

- **Harm removed.** The name of a conversation's session was made anew from the topic's name at every start. After a rename the session came back under another name. Messages, orders and job tags use the old one, and the record that leads from the old name to the topic is cleaned away after a day. So topics with confusing names could not be renamed.
- **Smallest change.** At its start a session under the topic's own name keeps the name the topic registry holds for that topic. One place, which every start passes. No setting, no route, no new record.
- **Left out on purpose.** No session is renamed, stopped or started by this, and nothing changes for a topic nobody renamed.
- **Over-block.** A name that no longer fits the title stays, on purpose: it is an address and not a label. Whoever reads a list of sessions sees the old name beside the new title.
- **Under-block.** Three limits, all as before this change. With the input guard switched off the start does not know the topic registry, and the name is made from the title. A message handed over from another machine starts the session under a placeholder with the topic's number. A renamed topic whose old name another session holds gets a new name; the log says so.
- **Failure.** If the registry is missing or cannot be read, the name is made from the title, as before.
- **Does the server wait?** No new wait. The registry is read from memory unless its file changed.
- **Layer and authority.** Code compares names that are written down. It judges nothing, holds nothing back and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine names its own sessions from its own registry. A rename reaches the registry of each machine as before.
- **External surfaces.** The name of a session in lists, in the log and as an address for messages between sessions.
- **Rollback.** Revert the commit. No stored data is changed; the next start of a renamed topic's session then takes its name from the title again.

## Seen before

- **Searched:** our records, the pull requests and the code that names, starts and addresses sessions.
- **Found:** the topic registry with its reader, which the addresses of messages already use, and the function that decides who may have a name.
- **Changed:** the start asks both. Nothing new is stored.

## Constitution check

One run, three points. All stay as they are, for these reasons.

- **A message handed over from another machine starts the session under a placeholder.** As before, and named as a limit. The placeholder gives way to the proper name at a later start. Changing the way messages are handed over is a change of its own.
- **A registry that cannot be read leads to a name made from the title.** As before. The file is replaced in one step, so a half-written one is not read, and a missing file is no failure on a new installation. No such failure has been seen.
- **The proof here is made of cases.** They run the real start with the real registry reader and the real rule for names. That a message reaches the session under the registered name is covered by the existing cases of the addresses. The first renames after the installation are read back by hand.

## Framework generality

The name is chosen before the program of a session is chosen. The rule is the same for every framework.
