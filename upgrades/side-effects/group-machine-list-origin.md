A machine paired elsewhere reaches this one through a list, and the entry does not say who sent it. When a machine is removed, nobody sees which others are known only because of it.
The entry now keeps the machine that sent the list, and removing a machine names the active ones it is recorded as the source of.
Left out: removing them automatically, a new page, and a question before the removal.

# The machine list keeps where an entry came from

**Change class:** correction — corrects: observed: an entry in the machine list does not say which machine it came from, so a removal cannot name the others that came with it — surface: `instar machines remove` names the active machines the registry lists it as the source of

## Summary of the change

Tier 1. An optional field `learnedFrom` in the machine registry, written once when `MachineIdentityManager.learnMachines` adds an entry; `machineRoutes.ts` passes the authenticated sender. `instar machines remove` lists the active entries with that source.

## Decision-point inventory

None is added. The removal does what it did before and says more.

## 1. Over-block

It blocks and removes nothing.

## 1b. Simplest robust route

The log already has a row for each such entry, but nobody reads it at a removal and it is not kept for ever. One field in the entry itself is enough.

## 2. Under-block

Entries from before the change have no source and are not named. The source is the machine that told this one, which can be a machine that passed the news on.

## 3. Level-of-abstraction fit

The registry holds the fact, the command shows it.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the list is a signal. The person decides.

## 4b. Judgment-point check

No model and no limit is involved.

## 5. Interactions

A new registration of a known machine keeps the first source. The merge of two registries takes the whole fresher entry, as before, so the source can come from the other side or be missing. It is a recorded source and not a full history. An older version ignores the field.

## 6. External surfaces

One optional field in the registry file, and up to a few more lines in the output of one command.

## 6b. Operator-surface quality

"These machines are still active here. The registry lists "laptop" as their source:", then name, id and since when, then "Nothing was changed about them." The agent reads this and tells its user in its own words.

## 6c. Delight the user

They see at the removal what else may have to go, instead of finding it later.

## 7. Multi-machine posture

Each machine writes what it saw itself, and a merge of registries can bring in the entry of another machine. Two machines can therefore name different sources.

## 8. Rollback cost

A revert. The extra field stays in the file and is ignored.

## Self-action

None.

## Related work

#5120, which entries are taken over at all.

## Seen before

The list between machines is new this week; the missing source was found when it was read again.

## Class-Closure Declaration

n/a: no recurring defect class is claimed.

## Tests

Unit, with the real registry and the real command: two named and unchanged, one from elsewhere not named, one removed earlier not named, the first source kept. Integration: the real route stores the sender. The start of two machines runs in the focused list.

## Constitution check

One run at 19:36 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, one advisory finding and no code change asked for.

- **"Constitutional Traceability — No Unconstitutional Work":** the place for this section was still empty when the run read it, and the governing standard was not named. It is "Structure > Willpower": the source of an entry is written where the entry is, so that nobody has to remember it or search a log at the moment of a removal. The decision stays with the person; the program only shows what is recorded.

## Second-pass review

**Reviewer:** Echo's session for identity, not the author, on 24 December. It passed the code and the public wording. It asked that the output name a recorded source and not claim a full history; that is done, in the code and in the case.
