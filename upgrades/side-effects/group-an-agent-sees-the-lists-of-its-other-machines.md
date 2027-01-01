- **Harm:** the entries of the other machines arrive and are stored, but nothing ever read them. An agent that was asked on one machine what it had learned, or whether something was still open, said “nothing” although the answer stood in the copy beside its own list. The instructions for the knowledge base also named an address that did not exist.
- **Smallest change:** the readers for these copies were built already and never asked. The two lists now carry their answer in one field beside the own list, and the address named in the instructions exists. Nothing new travels between the machines.
- **Left out on purpose:** the own lists and their numbers stay exactly as they are, so everything that counts them goes on. Entries are changed only on the machine that holds them. People and relationships are not part of it.

# Side-Effects Review — Group: an agent sees the lists of its other machines

**Version / slug:** `group-an-agent-sees-the-lists-of-its-other-machines`

**Change class:** correction — corrects: observed: an agent with several machines answered from the lists of one machine only, although the entries of the others lay beside them — surface: the lists of learnings, actions and knowledge sources that an agent reads

## Summary of the change

readNamingGaps in ReplicatedPeerStreamReader.ts follows the copies of one list: it reads in pieces, keeps the newest entry of each key and machine, later reads only what was added, and says for each machine whether its copy is whole. readOtherMachines in PeerMemoryReads.ts takes from it the newest word on each entry and leaves out what this machine says itself. The three routes put the result beside the own list.

## Composition

The single member is upgrades/side-effects/an-agent-sees-the-lists-of-its-other-machines.md, with its plain record upgrades/side-effects/an-agent-sees-the-lists-of-its-other-machines.eli16.md and its release fragment upgrades/next/an-agent-sees-the-lists-of-its-other-machines.md.

## Decision-point inventory

Which entry is the newest word, by the clock the entries carry already. Whether a copy is whole: every line of it can be read and the file is the same at the end as at the beginning.

## 1. Over-block

If the own file of a machine cannot be read in full, the entries of the others are not shown at all and all machines are named as missing. Otherwise something the own machine has taken back could look like news.

## 2. Under-block

An entry can be older than what the other machine has by now, because only the copies here are read. More than 100 entries are counted but not shown, and a narrower question brings them.

## 3. Level-of-abstraction fit

Simplest sound route: the reader of the copies knows their files, so it says what is whole. What may be shown is decided in the one place that already decides it for preferences.

## Framework generality

An agent can run on several machines. What it learned, what is still to do and which knowledge sources it has are written down on the machine where it happened, and copies of these entries already travel to the others.

## 4. Signal and authority

It gives no new authority. Whoever may read the own list may read this field, and nobody else. Nothing is written, merged or deleted. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The same reader keeps two other memories of these files, for preferences and for the whole history of one list. They stay as they are and stand beside the new one.

## 6. External surfaces

Three addresses that the agent itself reads: learnings, actions and the list of knowledge sources.

## 6b. Operator-surface quality

One page of the public guide changes, the reference of the server addresses. No dashboard changes. First contact is the section /knowledge, which says what an answer holds from the agent's other machines and which machines are missing from it.

## 6c. Delight the user

I opened all eight pictures, at 390 by 844 and at 1280 by 728. The new section reads as whole sentences at both widths, and no text is cut off or overlaps. In the table the description of the list of action items is longer than before. On a phone the last column of this table lies to the right of the screen, before the change as well, so the longer text only makes that row taller there.

Before: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/before-api-actions-1280.png
After: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/after-api-actions-1280.png

Before: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/before-api-actions-390.png
After: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/after-api-actions-390.png

Before: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/before-api-knowledge-1280.png
After: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/after-api-knowledge-1280.png

Before: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/before-api-knowledge-390.png
After: upgrades/side-effects/shots/an-agent-sees-the-lists-of-its-other-machines/after-api-knowledge-390.png

## 7. Multi-machine posture

Only paired and active machines of the same agent count. A machine that was removed or revoked is neither shown nor named, also when that happens while the answer is being made. Each machine reads its own copies.

## 8. Rollback cost

Reverting the commit takes the field and the new address away. Nothing is stored, so nothing is left over.

## Conclusion

An agent answers from all its machines, and names the one it cannot see. To be looked at after the installation: ask for the open actions on two machines and compare which machines are named in `missing`. Counts only, no text.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The newest entries are kept in memory only and are read again after a restart. Nothing new is stored on the disk.

## Evidence pointers

tests/unit/ReplicatedPeerStreamReader.test.ts, tests/integration/team-access-guards.test.ts, tests/e2e/peer-memory-two-homes.test.ts. To be looked at after the installation: ask for the open actions on two machines and compare which machines are named in `missing`. Counts only, no text.

## Seen before

- **In the answer:** the own list as before, and beside it `otherMachines` with up to 100 entries, each with the machine it comes from. `total` says how many fit the question.
- **Something finished elsewhere** is shown with its newer state, although the own list still calls it open.
- **Something deleted elsewhere** is not shown.
- **A machine that is missing:** its name stands in `missing`. An empty list with a name there never means that nothing exists.
- **The text of a knowledge source** stays on its machine. Only its entry is shown.
- **Limit:** the answer is no picture of one single moment. When files are replaced again and again while they are read, a machine named in `missing` can still have given earlier entries.
- **Limit:** only files that can be listed count. A folder without a file of the own machine reads as empty.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 31 December 2026 at 6:14 Pacific, 113 standards, 5 possible points, all answered here:

- **The ceiling of 100 entries (Judgment Within Floors):** nothing is hidden silently. `total` says how many entries fit the question, those that say something newer about an own entry come first, and a narrower question brings the rest. Without a ceiling a long backlog on several machines would make one answer megabytes long. Before this change none of these entries was shown at all.
- **A file that is not there (Verify the State, Not Its Symbol):** right for the own machine, and named as a limit. For another machine a copy that is not there counts as missing, never as empty. For the own machine a folder without a file is what a new installation looks like. A file that exists and cannot be read in full stops the whole answer about the others.
- **Memory without a fixed ceiling (Bounded Blast Radius):** right that there is no fixed number. The reader keeps one entry for each key and machine and not the lines of the files, so rewriting an entry many times costs nothing. What remains grows with the number of different entries, and the own lists already keep that number in bounds by moving finished entries into an archive. The older way read the whole files again at every question once they were large.
- **The look after the installation (No Deferrals):** the proof does not wait for it. It stands in the list of owed looks with its owner, Claude Builder One.
- **Counts alone prove little (Bug-Fix Evidence Bar):** right, and they are not the proof. The proof is the case with two assembled homes: a learning written on one is read on the other, and an action finished on one is seen as finished on the other. The look on a running installation uses counts only, because the entries are private.

## Second-pass review

**Reviewer:** Codex Builder One for the code, Identity and Security Levels for who may see it, not the author

**Verdict:** CODE PASS on 30 December 2026, read on e388c3a82c23b0dd56b9cfc265731bc45631b705 by both.

1. A first form was not passed. A file rewritten in the same length, a file replaced during the reading, a machine removed during the reading and a reader that fails are each covered now, with a case for each.
2. The answer is not a picture of one moment. The record says so, and says that a machine named as missing can still have given earlier entries.
3. Only files that can be listed count. The record does not claim more.
4. Who may read the own list may read the new field. A team member's phone is refused on all three addresses.
5. Carried to a newer base by program: the lines of the change are equal. In one file a new method of another change stands beside the new ones, and neither calls the other.
6. This is a reading of the code. The test runs are listed apart.

**Pictures, December 31, Claude Builder Two:** "On a computer the row for the action items now names its two filters and otherMachines, and the new /knowledge section explains in one paragraph what otherMachines holds; both read cleanly and nothing is cut off. On a phone the new section wraps well, while the description column of the table lies off the screen before and after the change, so the longer text shows there only as a taller, empty-looking row." The row of the learnings gets the same addition and is not in the pictures. Pictures opened: `after-api-actions-1280.png` `after-api-actions-390.png` `after-api-knowledge-1280.png` `after-api-knowledge-390.png` `before-api-actions-1280.png` `before-api-actions-390.png` `before-api-knowledge-1280.png` `before-api-knowledge-390.png`

**Join on 1.3.3099, December 31, Claude Builder Two:** JOIN PASS on c193645c26433d1859d344b94a830825125db7ce. The guide page lines are the same as on the head whose pictures were opened.
