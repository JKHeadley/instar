# Side-Effects Review — Group: a failed look is offered again, and a look at one trust entry is free

**Version / slug:** `group-failed-look-offered-again-and-free-look-at-trust`

**Change class:** correction — corrects: observed: on 24 December 2026 the landing of pull request #5084 was refused after one failed read and was not offered again; and on the same day the installed version still held a mere look at how far an agent trusts another for approval — surface: the second offer of a green change after a failed read, and the classification of the threadline_trust action get

1. **Harm, one per member:** (1) On 24 December 2026 #5084 was green, but the last look at main before the merge failed once; the landing was refused and waited three and a half minutes for the ordinary round. A second failed read of the same kind cost #4759 2.6 minutes on 19 December. (2) An agent that only looks up how far it trusts one other agent is held for the owner's approval, as if it wanted to change that trust; seen on 8 December and shown again on the installed version on 24 December.
2. **Smallest change:** two names join the existing list of failed reads that are offered again, and the merger counts the first as a failed read; one condition also names the action that reads one trust entry.
3. **Left out:** any new retry, timer or setting; the landing script, which does not pass on why a read failed; the full history of a trust entry and every action that changes trust, which stay held. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Two refusals that come from a failed read join the existing list of reads that are offered again | group-failed-look-offered-again-and-free-look-at-trust.md | upgrades/side-effects/failed-look-offered-again-and-free-look-at-trust.eli16.md |
| The action that reads one trust entry passes like the list; every action that changes trust stays held | group-failed-look-offered-again-and-free-look-at-trust.md | upgrades/side-effects/failed-look-offered-again-and-free-look-at-trust.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One concerns the landing of finished changes, the other the classification of a tool call.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing more is refused; one read is no longer held.
2. **Under-block:** "the base has moved" was read and stays a definite answer. A permission error counts as a failed read and costs at most three further offers. The trust words are compared exactly; an unknown action stays held.
3. **Level of abstraction:** both changes sit in the lists that already decide these questions.
4. **Signal vs authority:** no new authority. Each further offer passes every check of the landing again; trust can still be changed only after an approval.
5. **Interactions:** both refusals always come before the merge call, so a second offer can never merge twice.
6. **External surfaces:** none new.
7. **Multi-machine posture:** machine-local BY DESIGN for the offers, because only the machine that coordinates landings makes them. The trust rule keeps no state and is the same on every machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

The trust rule is framework-agnostic: it concerns the name and the input of a tool call and has no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: the existing one. At most three further offers for each change, shared by all failed reads, started only when GitHub is readable again.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, the shared limit of three offers (`HANDOFF_READ_RETRY.budgetPerHead`), held by tests/unit/localVerify/handoffReadRetry.test.ts and tests/unit/self-action-convergence.test.ts. The trust member adds no loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #5078 added the neighbouring failed read to the same list; #4968 made the trust list readable without approval and named only that action.
- **Differs:** the same two lists get the names that were still missing.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Landing: why exactly three offers and four free failed reads; both limits exist and are not changed, and after them the ordinary round still lands the change. Trust entry: one agent on several machines, and existing agents; the rule is part of the program, the same everywhere, and arrives with the next ordinary update.

## Second-pass review

**simplestRobustRoute** Outcome: a green change lands as soon as GitHub answers again, and a mere look at trust asks nobody. Failure prevented: a finished change waits for the ordinary round after one failed read. Cost: two names in a list, one line in the merger, one more name in a condition. Guards: a replay of #5084, a test that a moved base gets no second offer, and a test that every changing trust action stays held.

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. It read both members, among them `src/monitoring/MergeRunner.ts`, which is a protected path. Its verdict on the combined commit is given with the hand-in.

## Member: A landing refused on one failed read is offered again

### What this change holds

On 24 December #5084 was green, but the last look at the pull request and at main before the merge failed once; the landing was refused and waited three and a half minutes for the ordinary round.
That refusal now joins the existing list of failed reads that are offered again, and the merger counts it as a failed read. A base that was read and had moved is still a definite answer.
The same list gets the one other failed read that was missing from it: which files need an owner's review could not be read (#4759 on 19 December, 2.6 minutes).
Left out: any new retry, timer or setting; the landing script, which does not pass on why the read failed.

### Decision points

None is added. The existing rule "a failed read before the merge call is offered again" gets two more names.

### Over-block and under-block

Nothing more is refused. Offered again are only "the base could not be read" and "it could not be read whether an owner must approve". Not offered again is "the base has moved": it was read and is a definite answer. The landing script does not say why a read failed, so a permission error also counts as a failed read; it costs at most three further offers and then waits for the ordinary round, as today.

### Failure modes

Both refusals always come before the merge call, so a second offer can never merge twice. If GitHub stays silent, the three offers run out and the ordinary round takes over.

### Self-action

The existing one: at most three further offers for each change, shared by all failed reads, started only when GitHub is readable again. The merger's own limit also stays: the first four failed reads for each head use up no attempt and set no wait. Without that the second offer could come before the merger takes the change again.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, the shared limit of three offers (`HANDOFF_READ_RETRY.budgetPerHead`), held by tests/unit/localVerify/handoffReadRetry.test.ts and tests/unit/self-action-convergence.test.ts.

### Signal vs authority

Unchanged. Each further offer passes every check of the landing again.

### Multi-machine posture

machine-local BY DESIGN: only the machine that coordinates landings makes these offers, so that two machines never offer the same change. It takes effect when the coordinator is updated.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the landing log we keep and the history of the list of failed reads.
- **Found:** this refusal once (#5084). A green tested behind another change already had the second offer for it. #5078 of the same day added the neighbouring question (which pull requests build on this branch) to the list in the same way.
- **All other reads before the landing:** checked one by one against the log on 24 December; every other refusal the log shows as a failed read is on the list already. One is not told apart there: if main's health cannot be read in the last look, the script says 'main red'. That stays a definite answer, because an unread health must not count as a healthy main. The merger's own pause after repeated failures is not a failed read and stays as it is.
- **Differs:** nothing new is invented; two more names in the same list.

### Constitutional review

The review, run once on 24 December 2026 on this record, raised one point. Judgment Within Floors: why exactly three offers, and four free failed reads. Both limits exist and are not changed here; after them the ordinary round still lands the change. After the review one more name of the same kind was added to the list.

### Second-pass review

**simplestRobustRoute** Outcome: a green change lands as soon as GitHub answers again. Failure prevented: a finished change waits for the ordinary round after one failed read. The simpler route, waiting for that round, cost three and a half minutes on 24 December and can cost ten. Cost: two names in a list and one line in the merger. Guards: a replay of #5084, and a test that a moved base gets no second offer.

**Reviewer:** Ladder Operations, who did not write this change, read the exact code (518eeed1) and passed it on 24 December 2026. This covers `src/monitoring/MergeRunner.ts`, which is a protected path.

## Member: Looking up one trust entry needs no approval

- **Harm:** an agent that only looks up how far it trusts one other agent is held for the owner's approval, as if it wanted to change that trust. Seen on 8 December 2026 and shown again on the installed version on 24 December 2026. How often it happened in between is not counted. The earlier repair covered only the whole list.
- **Smallest change:** one condition also names the action that reads one entry.
- **Left out on purpose:** the full history of one entry, which shows more than the list does and so stays held, as the security reading asked; and every action that changes trust. Granting, revoking, unknown words and other spellings are held exactly as before. Trust tools of other services are not touched.

### Summary of the change

One condition in the classification of tool calls names two reading actions instead of one. Tier 1, one runtime file, three lines.

### Decision-point inventory

None new. The existing decision, a read is not held, now also applies to one entry.

### 1. Over-block

Less than before: one read is no longer held.

### 2. Under-block

The words are compared exactly. In the server the action looks one entry up and answers; it writes nothing, and what it shows is part of what the list shows. A new action added to the tool later is held until someone names it here.

### 3. Level-of-abstraction fit

Simplest sound route: the place that already knew the list now also knows one entry of it. No new list and no new setting.

### Framework generality

The change is framework-agnostic: it concerns the name and the input of a tool call and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority is added. Trust itself can still be changed only after an approval. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The admission rule lets reads pass, as for the list. An approval that was given earlier for a read is no longer needed and has no effect.

### 6. External surfaces

None.

### 7. Multi-machine posture

The same on every machine: the rule is part of the program and keeps no state, so the same lookup is classed the same everywhere. There is nothing to share between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An agent can look up how far it trusts another without asking, and cannot change it without asking.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/trust-journey-governed-effects.test.ts

### Seen before

- **Searched:** open and landed changes about the trust tool and about read-only tools, and the action list.
- **Found:** #4968 of 22 December made the list readable without approval and named only that action. The request it belongs to also asked for the single entry.
- **Differs:** this adds the single entry, which shows less than the list. The tool has five actions; after this change two pass and three are held.

### Constitution check

One run, completed, two possible findings. It ran on the first draft, which also freed the full history of an entry; after the security reading the change became smaller, and nothing was added.

- **One agent on several machines.** The rule is the same program on every machine, so the same lookup gets the same answer everywhere. No state is kept, so there is nothing to share. The wording above now says so.
- **Existing agents.** The rule is part of the program itself and not a file installed in an agent's home, so every agent has it after its next ordinary update. No migration step is needed.

### Second-pass review

**Reviewer:** Ladder Operations and Identity and Security Levels, two separate sessions that did not write the change

**Verdict:** PASS by both on the final code, on 24 December 2026. Neither ran types or tests.

1. The first draft also freed the full history of an entry. Identity found that the history shows more than the list does, so it stays held, with its own test case.
2. Operations read the server: looking up one entry only reads and answers. The words are compared exactly, so other spellings and a list in place of a word stay held, and so do grant and revoke.
3. Operations' note for later, which holds nothing: the history is also only read from the agent's own store, and could be freed if it is ever held in real work.

Tier 1. Runtime file: src/data/effect-kinds.ts. Test file: tests/unit/trust-journey-governed-effects.test.ts.

- **Harm removed.** An agent that only looks up how far it trusts one other agent is held for the owner's approval, as if it wanted to change that trust. Seen on 8 December 2026 and shown again on the installed version on 24 December 2026. How often it happened in between is not counted. The earlier repair covered only the whole list.
- **Smallest change.** One condition also names the action that reads one entry.
- **Left out on purpose.** The full history of one entry, which shows more than the list does and so stays held, as the security reading asked; and every action that changes trust. Granting, revoking, unknown words and other spellings are held exactly as before. Trust tools of other services are not touched.
- **Over-block.** Less than before: one read is no longer held.
- **Under-block.** The action is compared with exact words. Anything else, also a list in place of a word, stays held.
- **Layer and authority.** The rule that decides about approvals is unchanged; only this one lookup is now classed as a read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same on every machine: the rule is part of the program and keeps no state, so the same lookup is classed the same everywhere. There is nothing to share between machines.
- **External surfaces.** None. The answer goes to the agent's own session, as before after an approval.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** open and landed changes about the trust tool and about read-only tools, and the action list.
- **Found:** #4968 of 22 December made the list readable without approval and named only that action. The request it belongs to also asked for the single entry.
- **Differs:** this adds the single entry, which shows less than the list. The tool has five actions; after this change two pass and three are held.

### Constitution check

One run, completed, two possible findings. It ran on the first draft, which also freed the full history of an entry; after the security reading the change became smaller, and nothing was added.

- **One agent on several machines.** The rule is the same program on every machine, so the same lookup gets the same answer everywhere. No state is kept, so there is nothing to share. The wording above now says so.
- **Existing agents.** The rule is part of the program itself and not a file installed in an agent's home, so every agent has it after its next ordinary update. No migration step is needed.

### Framework generality

The change is framework-agnostic: it concerns the name and the input of a tool call and has no branch on claude-code, codex-cli or gemini-cli.
