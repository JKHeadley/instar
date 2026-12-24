# Side-Effects Review — Group: two small repairs

**Version / slug:** `group-quiet-refusal-and-old-keys`

**Change class:** correction — corrects: observed: since 17 December 2026 one of five machines could not confirm the shared conversation list because its key files have their old names, and on 22 and 23 December five tool calls opened approval requests on one agent and one messaged its owner — surface: the confirmation of the shared conversation list, and tool calls that need approval

1. **Harm, one per member:** since 17 December one of five confirmations of the shared conversation list is missing, so changes to conversation groups wait on every machine. On 22 and 23 December five tool calls opened an approval request on one agent, and one of them sent the owner a sentence to copy back.
2. **Smallest change:** two places look for the key file that is really there; one condition refuses a call before a request is saved.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A machine whose key files have the old names can confirm the shared conversation list | group-quiet-refusal-and-old-keys.md | upgrades/side-effects/quiet-refusal-and-old-keys.eli16.md |
| A tool call that needs approval in a chat the owner has not accepted is refused to its session; nothing is saved or sent | group-quiet-refusal-and-old-keys.md | upgrades/side-effects/quiet-refusal-and-old-keys.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one full test run serves both changes. Each can be undone alone, because no file is shared.
- **What was screened:** both members' whole test lists on this head, with one more file that checks how a key file is secured on disk.
- **Interactions between the members:** none. One checks key files when machines confirm a list; the other refuses tool calls in a chat.
- **Two earlier full runs:** the second member was in two groups that turned red, each time on older test cases that expected the earlier behaviour. The product code is unchanged since then. All 28 test files that reach its source file passed on this base before it joined this group.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** a tool call that needs an approval in a chat without an acceptance is refused at once. It could not run before either.
2. **Under-block:** no call gains access. A missing, linked or replaced key file is still refused.
3. **Level of abstraction:** each repair is in the class that caused the harm.
4. **Signal vs authority:** the owner's acceptance stays the authority. No member adds one.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the owner gets fewer messages without context.
7. **Multi-machine posture:** each machine secures its own key files and refuses its own calls; a machine keeps the older behaviour until it updates.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored needs repair.

## Self-action

unbounded-self-action: n/a. No new loop, timer or retry. A machine that has confirmed is no longer asked, and a refused call sends nothing.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** each member's cause in source, tests, pull requests and release notes (2026-12-23).
- **Found:** #610 and #611 gave the key loaders the same fallback; #4968 and #4969 let two single tool calls pass.
- **Differs:** see each member's section.

## Constitution check

Each change had its one run, 111 standards each. Each had one finding, answered here, no code change. After its run the approval change got three more corrected test cases and no other change:

- **Rule 49 (the text does not name the rule it serves):** the key file change serves Rule 32, Always a Multi-Machine Entity. The conversation list is shared across an agent's machines, and one of them could not take part.
- **The Person Decides; the Agent Does the Rest:** the owner still copies a set sentence to turn approvals on. That was so before; this change only stops a tool call from starting that step unasked.


## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A computer set up early can confirm the shared conversation list

1. **Harm:** since 17 December one of five confirmations of the shared conversation list is missing. From the code, changes to conversation groups wait on every machine until all have confirmed. It also writes about 4 warnings an hour (16 between 12:00 and 15:39 PT on 23 December).
2. **Smallest change:** the two places in the shared list that look for a key file use the file that is really there.
3. **Left out:** renaming the key files on such a machine; that machine's outdated list of machines, which its owner repairs separately.

### Summary

Tier 1: three source files, 16 new lines and two changed words, and two test files. `MachineIdentityManager` says which key file is in use, in the same order as its loaders. `syncOwnedGraphIdentityDurably` and `GraphSourceCapacityLedger` ask it. The code repaired is older than seven days.

### Decision points

- **Base:** sealed on 070535b4; here on b7a0a5c6, with every file byte-equal.
- **Why not rename the files on the machine:** other machines set up early have the same names, and moving a private key is the larger act.
- **Why the paths themselves stay as they are:** they are also used to write and remove keys. New keys must keep the new names.
- **Both names exist:** the new one is used, as in `loadSigningKey` and `loadEncryptionKey`.
- **Neither exists:** the new name is reported missing, and the confirmation is refused as before.
- **Same form of key:** a test compares the first line, the length and the kind of key under both names.
- **Which setting removes it?** None.

### Side-effects questions

1. **Over-block:** less than before. Machines with the old names are no longer refused.
2. **Under-block:** none new. A missing, linked or replaced key file is still refused by the same checks.
3. **Level of abstraction:** the identity class already knows both names; the two callers no longer guess.
4. **Signal vs authority:** no new decision. An existing check reads the right file.
5. **Interactions:** the confirmation goes on to its next steps, which check signatures as before. On the machine found on 23 December the list itself may still not open there, because it does not know one of the five machines; that is repaired separately.
6. **External surfaces:** none. No key or path is logged or sent.
7. **Multi-machine posture:** machine-local by design. Each machine secures its own key files.
8. **Rollback cost:** revert the commit. A confirmation already given stays valid.

### Self-action

unbounded-self-action: closure n/a. Nothing repeats that did not repeat before; a confirmed machine is no longer asked.

### Seen before

- **Searched:** the old file names in pull requests, source and tests (2026-12-23).
- **Found:** #610 and #611 (31 May) gave the two loaders the same fallback, after the same machine could not start its connection to the others.
- **Differs:** those repaired reading the keys. These two places do not read a key; they check the file.

### Tests

`tests/unit/machine-identity.test.ts`: the old names pass the step that refused; the new name wins when both exist; a missing key is still refused; keys under both names have the same form. `tests/unit/graph-source-capacity-ledger.test.ts`: the disk space check works with the old name. Both files pass on the new code (92 tests). On the old code exactly the two tests with the old names fail, with the same missing-file error the machine logged.

### Constitution check

One run on the change. The result is in the package.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the frozen package is given with the hand-in.

## Member: A tool call no longer starts an approval message

On 22 and 23 December five tool calls opened an approval request on one agent. One sent the owner a sentence to copy back. Three were plain lookups.
Refuse such a call to its session before anything is saved or sent.
Left out: the first tap as acceptance, any list of single tool names, and any change to calls once approvals are on.

### Summary of the change

Tier 1. One condition in AccountPathService.prepareProposal. A tool call that needs approval returns the existing no-approver answer when its request would go to a chat the current owner has not accepted. The return comes before the request is written. Seven test files follow the new order: accept first, then ask.

### Decision-point inventory

Admission still decides whether a call needs approval, and its rules are unchanged. The new condition decides only whether that need becomes a saved request and a message. It reads the acceptance record that every card already depends on.

### 1. Over-block

A call that would earlier have led to the acceptance message is now refused at once. It could not run before either, because no card can be sent without the acceptance. The owner keeps a way in: a request raised for them still asks for the acceptance.

### 1b. Simplest robust route

No setting covers this. Turning approvals off would also stop the wanted cards. A list of harmless tool names would grow with every new connector and was left out.

### 2. Under-block

No call gains access. The answer is a refusal in every case the condition covers. A request that is already open keeps its earlier answer and is not sent again.

### 3. Level-of-abstraction fit

The condition sits beside the existing refusal for app setup without an owner chat. It uses the same answer and the same delivery read.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the owner's acceptance stays the authority. The change removes one automatic prompt for it and grants nothing.

### 4b. Judgment-point check

No new judgment. The condition compares the recorded acceptance with the current owner account.

### 5. Interactions

A long pull request description edit takes the same path and is refused the same way without an acceptance. Edits the server keeps for a later try end through their existing limited retries. Accepted devices and accepted chats behave as before.

### 6. External surfaces

The owner's private chat receives fewer messages. The session sees one plain reason. The existing refusal trace gets a row with the reason no-approver.

### 6b. Operator-surface quality

The owner no longer receives a request without context. The session's reason says that no request was saved and the owner was not contacted.

### 6c. Delight the user

A lookup by an agent no longer costs the owner a message.

### 7. Multi-machine posture

Only the machine that holds the serving lease decides proposals, as before. A machine still on the older version keeps the older behaviour until it updates. No stored format changes.

### 8. Rollback cost

A revert restores the automatic message. No record needs repair.

### Self-action

The change schedules no work and sends nothing.

### Related work

#4968 and #4969 let two single calls pass. This change covers the calls no entry names.

### Seen before

Five times: the trust list and a schedule creation on 22 December, then a schedule lookup, a label and a job list.

### Evidence pointers

The trust journal of the affected agent holds the five requests and the one acceptance message. Two full runs on 23 December each found older cases that expected the earlier behaviour: one listed a schedule lookup that main allows since that morning, three let a tool call ask before the owner had accepted the chat. Those cases are corrected here; the product code did not change. All other tests of the second full run passed. This version then passed all 28 test files that reach the changed source file.

### Class-Closure Declaration

unbounded-self-action: n/a. The change removes a message and starts no work.

### Second-pass review

**Reviewer:** Echo's session for identity and security levels, not the author. It read the source and the test changes and passed them for the screen; the session for ladder operations read the three cases corrected later.
