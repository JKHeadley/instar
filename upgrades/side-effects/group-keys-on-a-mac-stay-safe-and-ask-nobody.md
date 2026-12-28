# Side-Effects Review — Group: no password dialog in a home without a keychain, and a refused key keeps the old one

**Version / slug:** `group-keys-on-a-mac-stay-safe-and-ask-nobody`

**Change class:** correction — corrects: observed: a server start in a home without a keychain opened a password dialog, and a simulated refusal removed an old vault entry before its replacement was saved — surface: the first start of the server on a Mac and two vaults in its keychain

1. **Harm, one per member:** (1) On an account without a keychain macOS opened a password dialog that stood until a person came, and clicks in other windows did not arrive. Seen on one Mac on 28 December 2026. (2) Two vaults removed an entry before they tried to save its replacement, so a refusal left no entry. Seen in a simulation. No loss on a real machine is reported.
2. **Smallest change:** (1) Before the master key is stored, the program asks macOS whether the home has a default keychain. Without one the key goes to the file that only the owner can read, as after any refused store. LIVE: on with the installation. (2) Each entry is updated in place and read back. A failed read or an incomplete set with a version stops the operation. LIVE: on with the installation.
3. **Left out:** (1) The two vaults for work folders and for repairs keep their own question about the keychain. (2) The storage on Linux, the choice of the keychain and the kind of storage.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A Mac account without a keychain starts the server without a password dialog | group-keys-on-a-mac-stay-safe-and-ask-nobody.md | upgrades/side-effects/keys-on-a-mac-stay-safe-and-ask-nobody.eli16.md |
| Two Mac vaults keep the old entry when a replacement is refused | group-keys-on-a-mac-stay-safe-and-ask-nobody.md | upgrades/side-effects/keys-on-a-mac-stay-safe-and-ask-nobody.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one starts the server without a password dialog where no keychain exists, and one keeps the old entry of a vault when the Mac refuses the new one, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the home without a keychain a revert does. For the two vaults a revert does, and an incomplete set is checked first.

## Side-effects questions

1. **Over-block:** A question to macOS that fails sends the first key of a new home to the file, as a refused store always did. A passing access error now stops the operation until access is back.
2. **Under-block:** A person still has to unlock a locked keychain. A failure later in a set can leave old and new entries side by side. The caller is told.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The file can be read only by the owner of the account, as before. No permission and no access list changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The other member changes two other vaults and shares no file with it. The other member asks for the default keychain of another vault and shares no file with it.
6. **External surfaces:** No password dialog at the first start in a home without a keychain, and one sentence when a key is out of reach; One clear error when the Mac refuses a vault entry.
7. **Multi-machine posture:** Each Mac asks its own system. No key moves between machines. The change works on each Mac by itself. It copies and moves no key.
8. **Rollback cost:** revert the commit, or one member's files. The dialog can come back. A key in the file stays and is found by the version before. The earlier order returns. Completed writes stay; an incomplete set must be compared with a good backup.

## Framework generality

The key of the vault is the same for every engine. Both vaults use the same Mac command for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The home without a keychain, on 28 December 2026: exactly the five planned cases fail without the change, and all pass with it on a Mac. Three cases of the speech test are skipped, because their program is not installed there.
- The two vaults, on 28 December 2026: refusal, a timeout, an incomplete set, a successful replacement and first use were tried with a simulated Mac command, and all pass. No real keychain was used.

## 6b. Operator-surface quality

No page changes for the home without a keychain. No page changes for the two vaults.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop and no repeat is added. A save that is not confirmed is not repeated here.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The key was stored without asking whether a keychain exists. An entry was deleted before its replacement was saved.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the home without a keychain; two runs for the two vaults), every run completed; every point is answered in the member's record: One completed run for the home without a keychain, seven points, all answered in the record of the change, Two completed runs for the two vaults, every point answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A home without a keychain gets no password dialog

### Three questions

1. **Harm removed, and how often:** starting the server in a home without a keychain no longer opens a password dialog that stands until a person comes. Seen once, on 28 December 2026; while it stands, clicks in a browser window do not arrive on that Mac.
2. **Smallest change:** before the master key is stored, the program asks macOS whether this home has a default keychain. Without one the key goes to the owner-only file, as it already did after any refused store. A stand-in in the test setup would not have helped: the trial ran outside the test runner, and the program calls the system's tool by its full path.
3. **Left out on purpose:** the two vaults for work folders and for repairs. They ask a question that says yes in an empty home too, but there a clear no would make a new set of keys in a file, also when only the default keychain was changed. No harm was seen there.

### What is known and what is inferred

- Known: whether a keychain is locked is not asked. A locked one is a refused store or a prompt, as before.
- Known: on a Mac whose person removed the default keychain, a first key now goes to the file and stays there.
- Known: the two vaults named above still store without asking.

### What changes

- `src/core/macKeychainWrite.ts`: asks for the default keychain first. None, a missing file or a failed question all mean that nothing is stored there.
- `src/core/SecretStore.ts`: an existing vault is replaced only when a key within reach opens it, and never under a key made for the occasion. Otherwise the write ends with the same plain error as reading. Until now only the ways that read first were safe.
- `tests/unit/mac-keychain-write.test.ts`: the three answers that mean no, with an invented program that answers in the form the real one was seen to use.
- `tests/unit/secret-store-read-never-mints-key.test.ts`: no second key over an existing vault, also when only a strange key is there or when the right one disappears in between; a new home gets its key in the file.
- `tests/unit/global-secret-store.test.ts`: the invented keychain there answers the new question.

### 1. Over-block

If the question fails once in a new home, the first key goes to the file although a keychain exists. It is found there from then on, and no key is lost by it. The limit of five seconds is the one every call of this tool already has, and a store that ran into it ended in the file before too. A vault that is damaged can no longer be overwritten by a bare write; every caller in the program reads first and stopped there already.

### 2. Under-block

Programs that store in the keychain by themselves, for example the sign-in of an engine.

### 3. Level-of-abstraction fit

In the one function through which both stores of a master key write to the keychain.

### 4. Signal vs authority compliance

No permission is touched. The file with the key can be read by its owner only, as before.

### 4b. Judgment-point check

Whether there is a default keychain is a plain fact that macOS answers. No case has to be weighed.

### 5. Interactions

Reading comes first and is unchanged: a key that is found is used. Only when none is found and one is about to be stored does the question come. A key that already lies in a keychain is never moved.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

The first start on a fresh account goes through without a dialog that nobody understands.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: no dialog, and never a second key. Treating a failed question as "no key yet" is out, because it would make a vault unreadable. Failure prevented: a screen that waits for a person, and a vault under a lost key. Guard: three cases for the question, two for the existing vault and the new home.

### 7. Multi-machine posture
machine-local BY DESIGN: Each Mac has its own keychain. Reason: machine-local, physical-credential-locality.

### Team posture
Who may see: the file with the key belongs to the account the server runs under and only that account can read it, so no team member gains or loses a view. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. A key that went to the file in a home without a keychain stays there and is still found: the version before reads the same file.

### Seen before

- **Searched:** every place that stores in the keychain, every writer of the vault, and what macOS answers in an empty home
- **Found:** one shared function for both master keys; every writer reads first except the bare write
- **Differs:** the two vaults for work folders and repairs, left as they are; the sign-ins of accounts, which are read before they are stored.

### Constitution check

one run on the draft of this text on 28 December 2026, report conformance-nokeychain-0505: 113 standards read, seven remarks, none hidden here.
- The guard only counted keys: right, and repaired. An existing vault must now open with a key within reach before it is replaced.
- An existing path taken as proof, and a failed question taken as absence: only a regular file counts now. A failed question sends the first key of a new home to the file, as a refused store always did; nothing that exists is moved or lost.
- The five seconds: the limit every call of this tool already has.
- Invented output in the tests: the form of the line was read from the real program first; the path in it is invented on purpose.
- Rollback: the paper now says that a key in the file stays and is found by the version before.
- The sentence that asks a person to unlock the keychain: it is the one reading has always used, and only a person can unlock it.
- Who can read the file: now named in the paper.

### Second-pass review

**Reviewer:** Identity (non-author) read the whole code difference before the seal: PASS on the code head. A first version came back with two real paths, an unrelated key and a key that disappears between two readings; both are repaired and have their own cases. Read as well: the guard that wants a regular file, and that a key newly found in the own slot fits the existing convergence on the primary.

## Member: Mac vaults keep the existing key when an update is refused

- **Harm:** Two vaults removed an existing entry before attempting to save its replacement. A simulated refusal left the entry missing. No loss has been reported on a live machine.
- **Smallest change:** Update each entry in place and read it back. Stop on a failed read and on incomplete versioned worktree keys.
- **Left out on purpose:** The playbook, Linux storage, choice of keychain and choice of storage backend stay unchanged.

### Summary of the change

Use one update per entry and verify it using the existing reader.

### Decision-point inventory

The command exit status distinguishes missing items from failed reads. Only a missing item can count toward an empty vault.

### 1. Over-block

An incomplete versioned worktree set needs recovery before it can be used.

### 2. Under-block

A later failure can leave a partly updated set. Linux and the separate playbook retain their existing behavior. A damaged partial set without a version looks like interrupted initialization and is regenerated on the next open.

### 3. Level-of-abstraction fit

Simplest sound route: The two Mac backend functions know the encoding and return status.

### Framework generality

Both vaults use the same Mac command independently of the conversation engine.

### 4. Signal and authority

No permission or access list changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Key import, initialization and rotation stop at a failed entry. The vault still uses the current search order. A Mac worktree vault error at startup leaves the server running without the worktree manager. Sessions then share the project folder until the next successful start.

### 6. External surfaces

The caller can receive a storage error. No new buttons or settings.

### 7. Multi-machine posture

The change applies on each Mac. It does not copy or move keys.

### 8. Rollback cost

Revert the code to restore the former behavior. That does not undo any completed writes. Check a partial set against a known good backup before using it again. Restore the matching set if necessary.

### Conclusion

A refused update preserves the previous entry. A failed confirmation remains an error even if the write reached the keychain. For a refused update the previous entry must remain and the caller must receive an error. The tests also count writes after a failed read. The target is zero.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new retry or scheduled work.

### Evidence pointers

tests/unit/mac-vault-update.test.ts. For a refused update the previous entry must remain and the caller must receive an error. The tests also count writes after a failed read. The target is zero.

### Seen before

- **Searched:** The worktree and remediation vaults, the playbook and other Mac keychain writers.
- **Found:** Two vaults deleted first and treated access failures as missing keys.
- **Not a repeat:** Other writers already update entries in place.
- **Honest limit:** This verifies one entry at a time. It cannot undo a completed write.

### Constitution check

The revised review checked 113 standards on 28 December 2026 and raised three concerns.

- **Verify the State, Not Its Symbol.** An absent version alone never triggers new keys. All four required entries must also be checked. A complete older set stays in use. A partial unversioned set can be either interrupted setup or damage. The next opening creates a new set in both cases. This existing risk remains because the two histories cannot be distinguished by the stored entries. A failed read stops immediately.
- **Purpose Rule 2.** The guarantee covers the entry being updated. A failure later in a sequence can leave a mixed set. The caller receives a failure and must check the complete set before reuse. The rollback instructions explain when recovery from a backup is needed. This change does not provide a transaction across entries.
- **Bug-Fix Evidence Bar.** The simulation calls both production vaults and replaces only the Mac command at the storage boundary. It proves the sequence of calls and how refusal is handled. It cannot establish how a real keychain behaves under interruption. No live keychain was used. On the first installed start check worktree isolation and compare the machine identity with its earlier value without disclosing it.

The first review also raised rollback. Restoring the old code cannot reverse completed writes. The revised rollback section now states this explicitly.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the builder.

**Verdict:** PASS on the revised code on 28 December 2026.

The first review found that an unavailable vault could end startup and that an interrupted first save could prevent the next attempt. The revised startup catches only the Mac worktree vault error, reports it and continues without separate worktrees. A partial set without a version is regenerated on the next opening. A complete legacy set is retained. The reviewer asked for the Mac command simulation, checks of the existing callers and an observation on the first installed start.

Tier 1. Runtime file: src/core/ParallelDevWiring.ts, src/core/WorktreeKeyVault.ts, src/remediation/RemediationKeyVault.ts. Test file: tests/unit/mac-vault-update.test.ts.

- **Harm removed.** Two vaults removed an existing entry before attempting to save its replacement. A simulated refusal left the entry missing. No loss has been reported on a live machine.
- **Smallest change.** Update each entry in place and read it back. Stop on a failed read and on incomplete versioned worktree keys.
- **Left out on purpose.** The playbook, Linux storage, choice of keychain and choice of storage backend stay unchanged.
- **Over-block and under-block.** A temporary access error now stops the operation until access returns.
- **Failure.** The caller receives a fixed error with no command arguments. An unconfirmed save is never repeated here.
- **Does the server wait?** A readback replaces the old deletion. The existing five second limit applies to each command.
- **Layer and authority.** No permission or access list changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change applies on each Mac. It does not copy or move keys.
- **External surfaces.** The caller can receive a storage error. No new buttons or settings.
- **Rollback.** Revert the code to restore the former behavior. That does not undo any completed writes. Check a partial set against a known good backup before using it again. Restore the matching set if necessary.
- LIVE: Active on Mac after the update.

### Seen before

- **Searched:** The worktree and remediation vaults, the playbook and other Mac keychain writers.
- **Found:** Two vaults deleted first and treated access failures as missing keys.
- **Not a repeat:** Other writers already update entries in place.
- **Honest limit:** This verifies one entry at a time. It cannot undo a completed write.

### Constitution check

The revised review checked 113 standards on 28 December 2026 and raised three concerns.

- **Verify the State, Not Its Symbol.** An absent version alone never triggers new keys. All four required entries must also be checked. A complete older set stays in use. A partial unversioned set can be either interrupted setup or damage. The next opening creates a new set in both cases. This existing risk remains because the two histories cannot be distinguished by the stored entries. A failed read stops immediately.
- **Purpose Rule 2.** The guarantee covers the entry being updated. A failure later in a sequence can leave a mixed set. The caller receives a failure and must check the complete set before reuse. The rollback instructions explain when recovery from a backup is needed. This change does not provide a transaction across entries.
- **Bug-Fix Evidence Bar.** The simulation calls both production vaults and replaces only the Mac command at the storage boundary. It proves the sequence of calls and how refusal is handled. It cannot establish how a real keychain behaves under interruption. No live keychain was used. On the first installed start check worktree isolation and compare the machine identity with its earlier value without disclosing it.

The first review also raised rollback. Restoring the old code cannot reverse completed writes. The revised rollback section now states this explicitly.

### Framework generality

Both vaults use the same Mac command independently of the conversation engine.
