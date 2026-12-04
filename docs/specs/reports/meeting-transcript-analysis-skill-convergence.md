# Convergence Report — Meeting-transcript analysis as a built-in skill

related-work-review-sha256: c6f3d73d17d6359041d781a65e4d659a7186d483810b61bc2e7edba3d036694b

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's Codex CLI in all six rounds, and every one returned a result. A clean-door second read through `claude -p` (claude-fable-5-2) also ran in all six rounds. It is a same-family read, booked separately (`clean-door-anthropic-review: claude-code:claude-fable-5-2`), and it is not counted as cross-model. Gemini was not installed.

## Condensed text and later fixes (2026-11-27 to 2026-11-29)

The six rounds converged on the 55,800-character design (Studio doc 50263341). The live constitution check reads at most 24,000 characters, so the committed spec is a condensed version of that design (23,991 characters) with the same decisions. After condensing, three rounds of three whole-text checks on the Studio drove these fixes. No finding label exempts a finding any more. The call record keeps the exact prompt. The test rung requires a user-role session to receive the update and open the report on Telegram and Slack. Renewal of handoff rows backs off on failure, asks the operator while it keeps failing, and ends on a stop, a machine leaving the pool, or full confirmation. The holder refuses a stale epoch at commit time. A delivered action reopens only when its fields change. The last round gave 10, 10 and 10 findings, all checked whole and judged fit. The findings kept unchanged, with reasons, are in the PR description. Justin's words carry the marker [source: telegram 141385/145787 2026-11-19]. Luna's relay is recorded as a peer report, not his words.

## ELI10 Overview

When an agent listens in on a client call, the person who owns that client wants a short write-up afterwards: what was decided, who does what, and what the client still owes. Agents get this wrong in predictable ways. They trust a summary over what was actually said, they miss a request buried in small talk, and one pass simply misses things. Justin asked for the transcript skill to be fixed and kept up as an official project.

This design makes the agent read the whole transcript and quote it for every item. The agent also lists every place where two summaries disagree, and the transcript decides. Fresh checkers with no tools then keep checking until a round turns up nothing new that changes an item. The checking is built so the agent can't skip it or fake it. The server builds every checking question itself and records every answer. One small script refuses a write-up that isn't backed by those records, and only that script turns a write-up into the agent's to-dos.

It is much simpler than the November 17 design. It has no locks, no special readers for each AI engine, no hooks, no publishing rules, and the meeting files never go into git. The trade-off: it only shares a meeting between the agent's own machines where Instar's existing hand-over between machines is switched on. Elsewhere the meeting stays on the machine that made it, and the report says so.

## Original vs Converged

- **Starting point.** The 2026-11-17 design (PR 3347, about 77,500 characters) was replaced by a rewrite that started from Justin's words. The rewrite kept only pieces that prevent a recorded miss. The converged spec is about 55,800 characters, and most of its length is now tests and decision rows rather than machinery.
- **Readers.** The original built its own tool-less reader for each of four AI engines. The converged design uses the locked-down reviewer connection Instar already has, through one server route. Round 1 found that the obvious shortcut, the agent's general model connection, is not tool-less by default. Round 3 found that the factory with the shared spawn limit must be used.
- **Prompts and records.** Originally the agent wrote its own checking prompts and copied the answers into files. From round 3 the server builds each prompt from the meeting folder and records each answer. Rounds 4 to 6 closed the ways a confused agent could still claim "complete": re-asking until a clean answer came back, one edit "fixing" every finding, colliding finding ids, and replies that skimmed part of a window.
- **Sharing between machines.** This changed most. The original pushed meetings through git with locks and replication confirmations. Rounds 2 to 5 tried to make git sync safe: first a confirmed remote, then a one-tap approval with a signed record checked at staging. Each round closed one path and found another. Git pushes history along several paths, the agent holds the key and the PIN, and a project-bound agent's remote is its code repository. In round 6, meetings were taken out of git entirely. They now move only between the agent's own machines through the existing working-set handoff.
- **Commitments.** A re-run used to assume an update route that cannot change owner or text. Now `finish` withdraws and recreates entries, never reopens a delivered one, and reads every machine's commitments. One held commitment carries unsettled questions, and an agent-owned incomplete commitment carries an unfinished read.
- **Fixed counts.** Two readers, seven rounds, five retries, one call in flight and an eight-word limit were each replaced by a stated floor plus recorded judgment. The surviving numbers have external-constraint evidence: the 600-second request timeout, and an in-flight bound that leaves two host spawn slots free.
- **Rollout.** Luna is no longer named by flag. The design rests only on Justin's own words in message 145787. Any operator may switch it on for their own agent. The recurring feature-maturation review, with two independent model readings, decides graduation.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings (grouped) | Left behind | Spec changes |
|---|---|---|---|---|
| 1 | all six internal, codex, clean-door; gate 2 flags, fit weak | 19 groups | 12 precision | full rewrite (round-2 text) |
| 2 | all six, codex, clean-door; gate 4 flags, fit weak | 15 groups | 12 precision fixed in passing, 3 left | full rewrite (round-3 text): server-built prompts, own hardened connection, whole folder as agent state |
| 3 | all six, codex, clean-door; gate 2 flags, fit | 19 groups | 14 precision | full rewrite (round-4 text): re-roll refusals, typed failures, remote confirmation |
| 4 | all six, codex, clean-door; gate unavailable (empty response) | 15 groups | 5 | targeted edits (round-5 text): push approval card, dispositions, in-flight bound |
| 5 | all six, codex, clean-door; gate 1 flag, fit | 9 groups | 5 | meetings out of git, working-set handoff, start refusals and mesh freshness cut (round-6 text) |
| 6 | scalability, adversarial, integration, security (none safety-class); decision-completeness and lessons-aware: no blocking design finding; codex and clean-door on the pre-fix text; gate 0 flags, fit | 6 non-safety design items | see Left behind | corrected after the round, without a seventh review |

Standards-Conformance Gate: ran in rounds 1, 2, 3, 5 and 6 (2, 4, 2, 1 and 0 flags). It was unavailable in round 4: the route returned an empty response, which was not parseable. It was also rerun on the final text, after the round-6 corrections, at about 14:33 PT: 0 flags, verdict "fit".

Internal reviewers ran on the authoring session's model (claude-opus-5-5) in every round.

## Proportion

This is a Tier 2 change: a new route, a new skill, a script, gitignore and migration entries, and a client-data surface. The spec is about 56,000 characters. Six rounds were used, against a cap of six. ⚠ Six rounds is the full cap. Most of rounds 2 to 5 went to one surface, sharing meetings between machines, which round 6 removed instead of patching.

## Left behind

Round 6 raised design-class items after the last allowed round. None was safety, security or data-loss: the security reviewer found none, and every failure mode is "the read stays on one machine", which the design already reports. Each was corrected in the spec text after the round. They were not re-reviewed, and are listed here:

- **The handoff never makes rows fetchable on main** (scalability, integration). Fixed as a build item: record each file as `ready` with its hash, plus a two-machine test that a real file arrives.
- **Per-topic handoff caps** of 64 files and 32 MiB (scalability, adversarial, security, lessons, integration). Fixed: only about ten successor-needed files per run are shared. Replies go into one `rounds.jsonl`. A pulled run counts only when every listed file matches its hash, and the report lists `tooLarge`, `secretFlagged` and `filesTruncated`.
- **Wrong flag named for the handoff** (integration). Fixed: both flags are named, and `start` probes the route.
- **Re-recording does not extend the 30-day lifetime** (scalability, integration). Fixed: `finish` removes and re-records the rows.
- **Divergent reads across two machines leave a stale key** (codex). Fixed: every complete `finish` withdraws keys the current read does not hold.
- **Findings in a `bad-reply`** (codex). Fixed: they are kept, with server-qualified ids and no coverage credit.
- **A conversion leftover with a plausible but wrong reason** (codex). Fixed: word-bearing leftovers go to a verifier sources call.
- **Reader precedence stated twice** (clean-door). Fixed: one order.
- **Quote-in-commitment refusal on short quotes** (clean-door). Fixed: whole quotes of four or more words.
- **Tracked files and gitignore** (security, codex, clean-door). Fixed: the migration untracks them, the state-repo entry is rooted correctly, and `start` runs `git check-ignore`.
- **Precision, fixed in passing:** stale git-era lines, the test that would have restored a cut stop, log ownership for refusals, the topic id source, `seq` after a restart, whitespace-only "fixes", the credential scan's scope, the Inspec operator ask, the bound when the host cap is 2 or less.
- **Precision, left:**
  - A pre-spawn byte budget for oversize prompts. Main has no per-model limit table, and failures already lead to a split.
  - 202-plus-poll instead of a 600-second request. The log line plus the shell timeout cover it.
  - Hardened Claude keeps `--setting-sources user`. This is the existing reviewer posture.
  - The start probe uses status codes on an empty POST. It is tested.
  - Holding the items that depend on an unread mark is a judgment step. It fails safe.

## Full Findings Catalog

The per-round grouped findings, with the reviewer and resolution for each, are in the working notes kept alongside this report: `r1-findings.md` to `r5-findings.md`, and the round-6 items above. Every reviewer's full text is in the convergence session transcript. Highlights by perspective:

- **Security:**
  - The default provider call is not tool-less and puts the prompt on the command line (round 1).
  - The Codex non-exec-json path does the same (round 2).
  - Merge conflicts were going to an unhardened LLM resolver (round 3).
  - The push approval is enforced at staging, not push, and is forgeable with the agent's own key and PIN (rounds 4 and 5). This is resolved by removing git.
- **Scalability:**
  - The 30-second default timeout (round 1).
  - The request-timeout middleware (round 2).
  - The spawn-cap bypass, and draining the host cap (rounds 3 to 5).
  - The handoff caps and the missing ready rows (round 6).
- **Adversarial:**
  - Self-certified `complete` (round 1).
  - Agent-built prompts (round 2).
  - Re-roll by overwrite (round 3).
  - One edit fixing everything, and colliding ids (round 4).
  - Unread-picture holds with no check, and what counts as a fix (round 5).
- **Integration:**
  - The ungated installer (round 1).
  - `.instar/state/` never syncs (round 2).
  - The project-bound code remote, and gate files fighting in git (round 3).
  - Commitment replication rides another flag (round 4).
  - Several push paths (round 5).
  - The handoff flags (round 6).
- **Decision-completeness:**
  - Folder layout, model pin, oversize behaviour (round 1).
  - Quota values, the one-in-flight cap (round 2).
  - Fixture route, the eight-word limit (round 3).
  - Retry counts, elision bounds (round 4).
  - The fixture build waiting on Luna (round 5).
  - None blocking (round 6).
- **Lessons-aware:**
  - Images impossible, Close the Loop (round 1).
  - A same-surface fix (round 2).
  - Multi-machine carrier wrong (round 3).
  - The operator-handoff surface, redundant refusals (round 4).
  - Two refusals labelled irreversible without evidence, with cuts recommended (round 5).
  - Converges, simplestRobustRoute PASS (round 6).

## Experience fit

- **Source:** Justin, message 145787: "fix the transcript skill and start an official Instar project to maintain and improve it". It answered 145786, which proposed reading the full transcript, flagging disagreements and quoting every item.
- **Ordinary journey:** the operator asks for a read and gets one update. It carries the status, the client's open asks, the agent's actions and every held question together, plus a document link. Every approval and sign-off step that earlier rounds added is gone in the converged design. The operator answers only real disputes and can review Dispositions.
- **Contrasting cases:**
  - On a single-machine agent, and on a pool with the handoff off, the read is local and reported.
  - A project-bound agent no longer risks pushing a transcript into its code remote.
- **Evidence limits:** how often the operator is asked, and how many misses they find, are planned measurements at the dev-agent rung, not yet measured.
- **Disposition:** fits the owner's goal. The remaining gap is that the agent whose miss started this (Inspec) gets the skill only when its operator turns it on. The dev-agent rung now has the project ask that operator.

## Convergence verdict

Converged at the round cap (6 of 6). No safety, security or data-loss finding remains. The final round's design-class items were all non-safety, and each was corrected in the text after the round; they are listed above and were not separately re-reviewed. The Standards-Conformance Gate returned 0 flags with a "fit" verdict on round 6. The spec is ready for the approval decision: the operator's, through the Chief of Staff.
