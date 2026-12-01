# One project list, starting with a view that only reads

## What this is

Instar keeps two separate lists of projects. One is the project list itself, which holds each project's record. The other is the Chief of Staff's list of the conversations it checks on. They were built at different times by different parts of the system, and nothing makes them agree. On 28 November the project list had 26 active projects and the Chief of Staff tracked 22, but only 5 were on both.

Justin agreed that day that there should be one project list. Merging the two means deciding which record wins for each project, and getting that wrong could lose a project or link it to the wrong conversation. So the first step changes nothing. It adds one view that puts the two lists side by side and says, for every conversation, where it stands. Justin will not see anything new from this step. It is for the agent, and for the later merge.

## What already exists

Both lists can already be read. A check merged earlier this week records which part of the code may write each kind of record. The Work screen already knows how to say "could not check" when a list cannot be read. Nothing yet compares the two lists item by item.

## What is new

A read-only view, for the owner only, sorts every project and conversation into one of nine groups:

- on both lists, and correctly linked
- only on the project list
- only on the Chief of Staff's list (with a note when a finished project still names that conversation)
- a project with no conversation at all
- a conflict, such as two projects claiming one conversation, or a link that points at the wrong project
- a damaged conversation number in either list
- a damaged project record, such as an unknown status
- a conversation in the app, Slack or another chat service, which the project list cannot hold yet, so it can't be compared
- could not be checked, because one list was off, failed, or changed while it was being read

Once a day, the agent's Chief of Staff can also write a short record of which items disagree. Comparing those records over time shows which problems appeared, which stayed and which went away. That record is kept on the machine whose project list it reads, never mixed into the Chief of Staff's own shared history. It stays off until it has been tried on Echo, the development agent.

## The safeguards in plain terms

- It never changes either list, never links anything, and nothing is allowed to act on what it says. The later merge reads both lists again itself before changing anything.
- Only the agent's own master key can read it. Projects do not yet have their own sharing records, so showing rows to anyone else could leak a private project.
- If a list cannot be read, the affected rows say "could not be checked". The view never treats a failed read as an empty list.
- On an agent with several machines, the answer always comes from the one machine that runs the Chief of Staff, so two machines never give different answers.
- Readers count only one record per day, even if the lead machine changes or a write is repeated, and a problem seen on one machine's project list is never marked gone because a different machine's list does not show it.

## What a reader needs to decide

Nothing now. The work on the merge itself is tracked from the day this spec is accepted, and drafted alongside. Once this view has matched an independent check on Echo for three complete days, the merge into one list gets its own spec and review. That is the step that actually gives Justin one project list.

## How it is built

The view comes first, in its own change: the read-only comparison, and a way for each list to say when it could not be read completely. The daily record is the second change. Once a day it writes down where the two lists disagree, beside the project list it read (if that day's first try could not read both lists, it tries once more), so we can see over days whether a gap is new, lasting or gone. It stays switched off until it has been tried on Echo.

A small third change makes reading that record steadier. If the record's file is being rotated at the moment someone reads it, the read tries again; if it still cannot get a steady read, it says the answer may be incomplete. When the record is gathered from all the machines, a machine that could not be reached and has not been heard from lately is marked offline. Every machine with an address is still asked each time, unless that address is refused for safety, which is named too, and an offline machine's days are never treated as empty. A machine that did answer, even with an error, is never excused as offline. The answer says separately whether everything except offline machines was read.

If a daily history file cannot be read, the history view reports it as unreadable.
