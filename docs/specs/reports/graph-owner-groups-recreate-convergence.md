# Convergence Report — Re-create the owner's conversation groups in a fresh Conversations graph, under one signed phone approval

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's own codex CLI (`gpt-6.2-astra`, `status:ok`) in every round (1–6). Gemini is not installed on this machine. Internal reviewers ran as two combined subagents, both on Opus 5.5:

- **Security, adversarial and scalability:** the same reviewer for all six rounds, which also did the research for the approval path.
- **Integration, decision-completeness and lessons-aware**, with experience fit: a fresh reviewer from round 1, chosen so the agent that had researched the facts did not grade its own research.

The Standards-Conformance Gate ran on the Studio by markdown, twice per round, in rounds 1 to 4 and round 6.

## ELI10 Overview

The old sync group for conversations can't be repaired, so a fresh one is being started with all five machines. A fresh group finds every conversation again by itself. What it can't find is the owner's own work: 21 conversation groups he set up by hand between 16 and 19 November. This tool reads those 21 decisions from the MacBook and re-creates them in the fresh group, so he never has to rebuild them.

The hard part is the approval. The Chief of Staff's rule was "his phone, never the dashboard PIN", because the agent knows the PIN. Review showed that today's code lets a PIN session start a fresh group just by visiting Conversations. It also treats a PIN-approved device as an owner device, and the phone admission the tool would carry was a copyable label. The converged design adds the following:

- **A hold.** Nothing can start the fresh group until a stored, re-checkable Face ID signature from his paired phone matches the exact plan and machines.
- **The approval card.** It uses the existing "Changes to approve" list in the app, which needs no app change. The card shows every group's full title and conversation.
- **A careful restart order.** The leading machine keeps the lead, every step is journaled, and anything that fails before the fresh start is undone.

## Original vs Converged

- **Approval.** Originally a copy of the member-loss phone confirm. Converged: a new trust kind in "Changes to approve", device-only and phone-only by allowlist, with an acceptance chain rooted in a phone. The signature is stored and re-verified at start, on resume, and before each change.
- **Genesis.** Originally triggered on the first owner visit. Converged: a fail-closed hold in the one function that creates a publication. It covers local and forwarded calls, holds the lock, and checks the current lease epoch.
- **What the owner signs.** Originally a plan hash. Converged: the manifest carries every title, conversation name, chat and topic, the creator, the member names and a source hash, and the card renders only from it.
- **Preparation.** Originally "move the folders, then approve". Converged:
  - the hold comes first, then the plan, carried sealed to the leading machine, then readiness, then the proposal;
  - only after approval, the set-aside, done with the servers stopped;
  - a stay-down marker that the lifeline honours, the leading machine started alone, a write-ahead journal with per-operation completion, and a cutover at genesis.
- **Replay.** Originally "poll each step to committed". Converged:
  - exact-step checks, with ids that are logical step ids;
  - placement heads must stay empty through commit, so a newer owner move is never overwritten;
  - progress-based waits, a bounded number of groups in flight, and retries only for transient skips;
  - half-made groups finished by a continuation request.
- **Honest limits.** The dashboard change route stays PIN-able after the fresh start, by the Chief of Staff's decision. The server cannot prove a key is on a physical phone, because the app has no App Attest. The Chief of Staff accepted that for this recovery, and App Attest goes to Identity.

## Iteration Summary

| Round | Design findings | Spec changes |
|---|---|---|
| 1 | GPT 4, security 6, integration 9 | Three Chief of Staff decisions asked and given (83d80c59); approval moved to the trust path |
| 2 | GPT 5, security 3, integration 4 | Manifest carries entries; allowlist; fail-closed marker; set-aside after approval; plan carrier |
| 3 | GPT 5 (one was the hold blocking the signed run, a real bug), security 1, integration 2, Gate several | Hold made one predicate; journal; lease order; lifetime from approval; phone-rooted acceptance |
| 4 | GPT 4, security 0, integration 1 | Write-ahead journal; placement check before create; half-made groups; card discloses restarts |
| 5 | GPT 4, integration 1 (lifeline auto-restart) | Creator-only genesis-side decision; stay-down marker; chat id in preview |
| 6 | GPT 5, security 0, integration 1, Gate 2 | Source hash; per-operation completion; reconcile on marker expiry; lease epoch at genesis; unstarted-group path |
| 7 (narrow, approved by the Chief of Staff, ca8a1407) | GPT 3 (2 data-loss adjacent), security 0 | One captured read for entries and source hash; fenced single owner for preparation and recovery; continuation preview shows chat and topic |

## Proportion

Tier 2: identity, a new owner key, and a custody migration across five machines. Six rounds used of six, plus one narrow verification round approved by the Chief of Staff. That is heavy for the tool's size, and it reflects real gaps found in each round rather than polish.

## Left behind

- **Fixed numbers:** the start margin, groups in flight, retries, the 15-minute stay-down bound and the 1-day lifetime. The Gate asked for measured bases. They stay as bounded floors with agent judgment inside them (decision table) and will be revisited with real timings from the live proof.
- **Refusing unsupported shapes and oversized previews outright,** instead of partial plans or split signed batches. This keeps "the owner sees everything he signs" simple. A partial or batched plan needs its own spec.
- **Raw chat and topic ids on the card:** kept on purpose, to tell apart conversations whose names collide.
- **Start and end notices to the Chief of Staff during set-aside:** kept, because the agent is briefly unreachable.
- **Reachability floor:** lifelines hold messages during a bounded outage of at most 15 minutes. No session answers during it, and this is accepted for a one-time recovery.

## Convergence verdict

Converged after six full rounds and one narrow verification round, approved by the Chief of Staff (ca8a1407).

The verification round found three new issues. Two are data-loss adjacent:

- the plan's entries and source hash must come from one captured read;
- an expired stay-down marker must fence a paused preparation worker.

The third is that the continuation preview must show chat and topic.

All three are fixed in the text. **They were fixed after the final round and read only by the author, not by a reviewer.** On the Chief of Staff's instruction (17579ee9), that gap is closed at the build stage:

- each of the two data-loss fixes has a named test, marked "named, reviewer to check" in the Tests section;
- the pull request's independent reviewer is told to check those two specifically.

The security reviewer's last two reads were design 0. No other design finding is open. Spec is ready to approve and build.
