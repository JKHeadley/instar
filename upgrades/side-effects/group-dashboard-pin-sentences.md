An agent's instructions tell it to read the dashboard PIN from its settings and hand it out with the link, also in a group. That PIN approves what only the owner may approve.
The sentences now name the way the owner gets it: "fix dashboard" in the Attention topic sends it to the owner's private chat. An update replaces the old sentences in the files agents already have.
Left out: a new address to send the PIN, a new check on outgoing messages, and any change to the PIN itself.

# The instructions do not hand out the dashboard PIN

**Change class:** correction — corrects: observed: the instructions on today's main tell the agent in 13 places to hand out the dashboard PIN with the link, one of them to read it from its settings — surface: an agent's instruction files, new and existing

## Summary of the change

Tier 1. The rest of the small form of #3414 by Echo. Six phrases in `src/scaffold/templates.ts` and seven in the sections `PostUpdateMigrator` can add are replaced. The old and new sentences are in one table, `src/core/dashboardPinSentenceText.ts`, and the existing step that replaces outdated sentences in CLAUDE.md, AGENTS.md and GEMINI.md reads that table too.

## Decision-point inventory

None in code. Exact sentences are replaced by exact sentences.

## 1. Over-block

An owner who asks for the PIN in a group is told how to get it privately. An owner without Telegram finds it in the agent's settings, and an agent may still answer in a chat that only the owner reads: the sentence speaks of a group or a shared chat.

## 1b. Simplest robust route

The step that replaces old sentences exists, so one table is enough. #3414 had a new address, a new migration step and a pass over the reference files; the reference files are written anew from the template at every update.

## 2. Under-block

An agent can still read the PIN; the server has to know it. A sentence an owner wrote themselves is not touched. The setup dialogue still shows the PIN to the person who sets up the agent at the keyboard.

## 3. Level-of-abstraction fit

Text beside text. The table sits next to the one of the same kind.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md an instruction is guidance and blocks nothing. What only the owner may approve is still decided by the server.

## 4b. Judgment-point check

No model judges here.

## 5. Interactions

The older steps that add missing sections look for headings, not for these sentences, so they do not add an old one again; a case checks that no section they can add still says it. The pinned message and the reply to "fix dashboard" come from the change before this one.

## 6. External surfaces

None directly. What an agent writes when someone asks for the dashboard changes with its instructions.

## 6b. Operator-surface quality

One line says it once, with the exact words to write; the other places only name the link.

## 6c. Delight the user

The PIN comes with one short command to the private chat.

## 7. Multi-machine posture

Each machine updates its own files.

## 8. Rollback cost

A revert restores the template. Files already updated keep the new sentences until someone changes them; they stay true.

## Self-action

None.

## Related work

#3414 is the first form. The pinned message is changed by "The dashboard PIN is no longer in the pinned group message", which has landed (#5117); these sentences name the way it opened.

## Seen before

#3414 named the same sentences on an earlier day; they were not changed then.

## Class-Closure Declaration

unbounded-self-action: not applicable, no loop, timer or retry.

## Tests

Unit: the instructions of a new agent; an update of three files with the old sentences and one line of the owner, run twice; no section the update can add holds an old sentence.

## Constitution check

One run at 17:01 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, one advisory finding, answered here.

- **"An Instar Agent Is Always a Multi-Machine Entity":** each machine updates its own instruction files because the program on a machine reads them from its own disk, and because the update runs with that machine's version. The sentences come from one table in the release, so machines on the same version have the same text; one that updates later has the old sentences until then, as with every instruction.

## Second-pass review

**Reviewer:** Echo's session for identity, not the author, 17:01 on 24 December. It passed the code and the paper, found no instruction sentence left that hands out the PIN with a link, and confirmed that the update of the three files can run twice. What still names the PIN is meant: ways for the owner, the check by the server, and the setup dialogue.
