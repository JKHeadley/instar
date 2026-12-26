- **Harm:** An agent that runs on several computers compares their versions and settings and reports differences. The notice ended with two offers: reply fix it, and the agent changes the setting; reply leave it, and it stops asking. Read on 26 December 2026 in the code: neither reply does that. In the topic for notices the first one gets the help text for an unknown command, the second counts as ordinary conversation. Nothing in the program connects a message with the proposal.
- **Smallest change:** Both offers go, and with them every sentence that promises an effect of a reply. The notice says what differs, on which computer, with which values and what it means, and ends with: Nothing was changed. If you want one of these changed, tell me which one and how, in your own words. The quieter form for a running update no longer announces a decision that never comes. The text from which agents learn about the notice says the same, also for agents already installed.
- **Left out on purpose:** When a notice is raised, how loud it is, how it closes, the comparison itself, the recorded proposal and its two actions in the program stay as they are. No setting and no permission changes.

# Side-Effects Review — Group: a notice about differing computers no longer offers replies that do nothing

**Version / slug:** `group-a-difference-notice-offers-no-empty-reply`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the notice about differing computers promised a repair for one reply and silence for another, and no message reached either action. — surface: the notice about differences between the computers of one agent.

## Summary of the change

renderBody in machineCoherenceEpisodeManager.ts describes every row with key, values and consequence instead of a proposal for the first one; renderCalmBody loses the decision prompt. MACHINE_COHERENCE_NOTICE in templates.ts holds the instruction text once, PostUpdateMigrator.ts uses it for new sections and replaces three older wordings.

## Composition

The single member is upgrades/side-effects/a-difference-notice-offers-no-empty-reply.md, with its plain record upgrades/side-effects/a-difference-notice-offers-no-empty-reply.eli16.md and its release fragment upgrades/next/a-difference-notice-offers-no-empty-reply.md.

## Decision-point inventory

Neither reply was given a real effect instead. That would be a new way to change settings by a typed word, with its own questions about who may do it. The two actions and the recorded proposal are left in the program and named here, because taking them out is a different change.

## 1. Over-block

None. The notice allows and refuses nothing.

## 2. Under-block

A difference stays until somebody asks for a change; the notice did not alter that before either. Dated design papers still describe the replies as they were planned. In the topic for notices a sentence that begins with fix, clean or restart is still read as a command first and answered with help. A long notice is cut in its preview there, with a pointer to the full text, so its last sentence may stand only in the full text. In a very old installed text the new sentence follows a comma with a capital letter.

## 3. Level-of-abstraction fit

Simplest sound route: The words are corrected where they are written: in the notice, and in the one text from which new and installed agents take their instructions.

## Framework generality

A notice only promises what the program does.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The instruction text is written by the same step as other corrections of installed instructions. This change should not land in one group with another change of that step.

## 6. External surfaces

The notice in the topic for notices has a new title, Machine differences, lists the consequences as points and ends by saying that nothing was changed and that a change can be asked for in plain words.

## 7. Multi-machine posture

One chosen computer writes the notice for all computers of the agent, as before. It names the others by their given names.

## 8. Rollback cost

Revert the commit. Instructions already replaced keep the new sentences, which remain true.

## Conclusion

The notice and the instructions now state only what the program really does. No reply to such a notice is counted; the fault was read in the code. After the installation the next real notice is read once in the topic for notices.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or new message is added.

## Evidence pointers

tests/unit/machine-coherence-episode-manager.test.ts, tests/unit/machine-coherence-calm-narration.test.ts, tests/unit/PostUpdateMigrator-machineCoherence.test.ts. No reply to such a notice is counted; the fault was read in the code. After the installation the next real notice is read once in the topic for notices.

## Seen before

- **Searched:** what a typed reply to this notice really does, in the topic for notices and outside it.
- **Found:** the two actions exist in the program, but no message calls them. The same offers stood in the quiet notice and in the instructions every agent reads.
- **Changed:** the offers are taken out in all places; the facts stay.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the first one changed the words of the notice.

- **Every warning has a path:** right. The notice named a difference and left the person without a way forward. The words were changed: it now says that a change can be asked for in the person's own words. An ordinary sentence in that conversation reaches a session; this was followed through the code. The two readers read the difference.
- **Who may see the settings:** nothing new is shown. The notice listed every differing setting with its values and the names of the computers before, in the same place and to the same people.
- **Proof on the real surface:** the words are proven by tests that build the real notice. A real notice comes only when computers really differ; the next one after the installation is read in the topic for notices.
- **Evidence and its limits:** the statement that no message reached the two actions is a reading of all callers in the code, and the record says so. No real reply was counted.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code. Machine Stewardship read the meaning independently.

**Verdict:** PASS on the code and PASS on the meaning, on 26 December 2026, by reading the whole difference, every form of the notice, the callers of the two actions and the text agents read. The proof is the run named in this record, not this reading.

1. No message ever reached the two actions, so taking the offers out removes nothing that worked.
2. The first reading found the same promise in the quiet notice and in the instructions of the agents. Both were added before the second reading.
3. The new sentences replace each older wording exactly once, on new and on installed agents; an own wording stays.
4. When a notice is raised, how loud it is and how it closes is unchanged.
5. After a constitution check one sentence was added: how a person can ask for a change, without a fixed word. Both readers read that difference.
6. Limits named: in a very old installed text the new sentence follows a comma with a capital letter, and dated design papers still describe the replies as planned.
