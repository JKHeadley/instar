---
title: "Meeting-transcript analysis as a built-in skill"
slug: "meeting-transcript-analysis-skill"
author: "echo"
parent-principle: "Structure beats Willpower"
eli16-overview: "meeting-transcript-analysis-skill.eli16.md"
review-convergence: "2026-11-27T22:33:43.732Z"
review-iterations: 6
review-completed-at: "2026-11-27T22:33:43.732Z"
review-report: "docs/specs/reports/meeting-transcript-analysis-skill-convergence.md"
related-work-review-sha256: c6f3d73d17d6359041d781a65e4d659a7186d483810b61bc2e7edba3d036694b
approved: true
approved-by: "echo, agent approval inside the project Justin started [source: telegram 141385/145787 2026-11-19]; whole-text constitution check 2026-11-29 10/10/10, degraded false, fit; Chief of Staff hold lifted 2026-11-29 (message 6d02b84f)"
---

# Meeting-transcript analysis as a built-in skill

## Summary

When an agent sits in on a client call, the operator wants a read: what was decided, who does what, and what the client still owes. Today agents write it from one pass or from a summary, and miss things.

The agent reads the whole transcript, quotes it for every item, and compares every other source both ways. Fresh tool-less readers check the result until a round raises nothing new that changes an item. The server owns the structure: it builds every checking prompt, records every reply, runs the final checks, opens the commitments and sends the operator update. Meeting files never go into git; they move between the agent's own machines through the working-set handoff.

## Purpose in the owner's words

Justin, 2026-11-19: "And yes, fix the transcript skill and start an official Instar project to maintain and improve it" [source: telegram 141385/145787 2026-11-19]. He was answering 145786, which proposed reading the full transcript, flagging disagreements between sources and quoting the transcript for every item. Luna's relay (Threadline 1f805ef5) is a peer report, not his words; no agent is named for any rung.

## Problem statement

Recorded misses: Inspec turned "build a mock site with the real chat widget" into "send screenshots" by trusting two summaries (145786); seven fresh rounds over a "complete" read found 35 item-changing points (Luna's ROUNDS.md); recorder notes dropped about 30 items and had 4 errors (2026-11-09); a misquote escaped seven verifiers; screenshots carried facts the words did not (2026-11-13).

## Simplest robust route

The simplest route is the agent reading with clear instructions. Kept beyond that, each against a recorded miss or a failure the reviews named: transcript quotes per item and an exact quote check (summary trusted; misquote); two-way source comparison (recorder drops); one entry per mark (screenshot facts); fresh rounds (35 points after "complete"); server-built prompts and records (a "complete" the rounds do not support); server-side finish (commitments from an unchecked read); meetings out of git (transcripts pushed to a remote nobody chose). Cut from the 2026-11-17 design: blind readers, the line ledger, per-engine adapters, hooks, locks and git sync of meetings, containment scans, the ledger converter, every fixed count without evidence, and any second rule document.

## Proposed design

### 1. Install and folders

- One skill (`meeting-transcript-analysis`) and one thin client script (`meeting-check.mjs`). Installer `installMeetingTranscript(projectDir, config)` resolves the gate: on, it writes the canonical SKILL.md, its renderings and the script; off, it removes them, canonical copy first. It runs from both `init` paths, `refreshScripts` and `PostUpdateMigrator` with always-overwrite entries.
- Git: the installed files and `.instar/meetings/` are excluded from git in the project `.gitignore`, the state-repo `.gitignore` (as `meetings/`, fresh and existing files) and FileClassifier. A migration adds the entries and runs `git rm -r --cached`. `start` runs `git check-ignore` and `git log --all -- <path>` per repository; a commit that added meeting files raises one attention item naming it (only a history rewrite removes it); reports mention it only while it is open. New reads still run.
- A run lives in `.instar/meetings/<meetingId>/<runId>/`. `meetingId` is `<date>-<slug>`, slug from `[a-z0-9-]` (path safety); `runId` is UTC start plus random characters. `run.json` records the machine, the predecessor (the newest `complete` run whose files match their hashes; an `incomplete` run never is one), the budget and every judgment call.
- Inputs are copied into `inputs/`. `inputs/transcript.txt` is one utterance per line, optional timestamp and `Speaker:`. `convert` makes it from WebVTT, SRT or JSON exports. For other formats the agent converts and lists leftover export content in `conversion.md`; `quotes` checks both directions, and word-bearing leftovers go to the verifier as clauses.
- `start`: `GET /meeting-transcript/status` (503/404 stops the skill), then `POST /meeting-transcript/start`, which registers the run as agent commitment `meeting:<id>/run/<runId>` so no run is lost.

### 2. Procedure (SKILL.md)

1. Read the whole transcript; never write an item from a summary.
2. `read.md`: each item has a stable id, a kind (action, client ask, decision, open question, information), an owner where one applies, and quotes with line numbers (several allowed), or a mark id. Re-runs keep ids; dropped items go to Withdrawn with a reason.
3. `marks.md`: each mark gets lines and a description, `nothing` with a reason, or `unread`. An item resting only on unread marks is held.
4. `sources.md`: the server splits each source into clauses. Each clause lists every ask it holds as matched (item id), disagreement (settling quote) or not an item (reason); each source lists the read items it leaves out.
5. Disputes: what was said comes from the transcript and read marks. A later written correction verified as from the decision owner is recorded beside it as what now governs. Otherwise the agent weighs transcript, marks and project records and cites what settled it. Before holding, the agent tries what it can: a targeted fresh-reader question on the disputed lines, re-reading a mark, or the project records. Only what still cannot be settled is held.
6. Rounds through the route (item 3). The agent picks windows, overlap, batches, parallelism and re-asks, recorded in `run.json`, within the route's brakes. No input changes during a round.
7. Dispositions: every item-changing finding, by server id, is `fixed → itemId` or `set aside: reason`. The verifier's label counts.
8. Stop rule. `complete` needs all of:
   - the last round saw one input snapshot equal to the current files and covered every line and clause;
   - every item-changing finding in every reply has a disposition;
   - each `fixed` names an item whose named field changed, and an owner or referent fix cites the quote that establishes the new value (checked by `quotes`); the next round did not raise it again;
   - the last round raised no new item-changing finding. A set-aside finding is not repeated to the next reader; its lines are marked for close reading, without the author's reason.

   The status shows `complete (N set aside)`. Stopping earlier, or on `quota` or `no-hardened-reader`, gives `incomplete: <reason>`.
9. `report.md`: status, rounds and calls, limits, where the read lives, Where sources disagree, Dispositions, Held, Withdrawn.
10. `meeting-check.mjs finish` calls the server's `finish` (item 4), which also sends the update (item 5).

### 3. Fresh-read route

- `POST /meeting-transcript/fresh-read {meetingId, runId, round, kind: transcript|sources, from, to}` answers 202 with `seq` and runs in the background. The result is a line in `rounds.jsonl`. The response never carries client text. Refusals: 503 when the gate is off; 409 `other-machine` or `in-flight`; 429 `backoff` (doubling from the failure's own retry hint, else one second, per window and per reader, reset on success); 429 `quota` on `critical` or `stop` from the quota tracker.
- Prompt, built by the server from the run folder after a realpath check, inside data blocks with a random delimiter and a per-call code:
  - A transcript call carries its slice, the read items (quotes only for those quoted in the slice), the slice's marks, and its batch of clauses.
  - A sources call carries a clause batch, its entries and the read items, and asks about unlinked asks and linked clauses that misstate an item.
  - A round covers every slice-and-batch pair.
  - The fixed question asks for anything missing, misattributed, misquoted or overstated, with lines, quotes, a label and a field. Item-changing covers an action, owner, ask, decision, priority, referent, deadline, or any condition or firmness that changes whether or when an action happens ("will" versus "might"); unsure means item-changing. The phrase list (agent name, "I'll", "we'll", "let me", "can you", "please", "we need", extendable) must be checked.
- Reply: `{code, findings[{id, label, field, lines, quote, clause?, text}], checked}`. Claude constrains it by `jsonSchema`; on Codex the route validates it. Every finding counts as item-changing until disposed; no label exempts one. It is `bad-reply` if unparsable, missing the code, or its `checked` ranges do not cover the window; parsed findings still need dispositions. Ids become `<seq>:<id>`. A reader may answer `needLines: [[a,b]]` when a referent lies outside its slice; the route then runs one more call on the slice plus those lines, so no verdict rests on unseen context.
- Connection, built with `buildIntelligenceProvider({framework})` (spawn cap and breaker), never the general router. Hardened engines only: Claude `reviewerHardening{model: resolveClaudeReviewerModel, noTools, jsonSchema}` when `claudeSupportsReviewerHardening()`; Codex `noLocalTools` on exec-json. The build adds the same no-tools contract to Gemini CLI and instar-native, so all four engines ship hardened; an engine whose hardening fails the injection test on a machine is not used there. The family differing from the agent's session comes first. Otherwise 503 `no-hardened-reader`, naming the engine.
- Time: the provider timeout is set per call by the agent from the window's size, recorded. A call counts as failed only when the server records its provider call ending (timeout, exit or error); after a restart the server writes `abandoned` lines for calls it had not finished, so no wait is open-ended and no fixed grace cuts off a live call.
- Concurrency: calls take a background-lane spawn slot. With the host's interactive reserve on, parallelism is the agent's call. With it off, the route acquires its slot first and keeps it only if at least one other slot is still free afterwards (the outbound gate's), else releases it and waits.
- Record: every call this machine owns appends to `rounds.jsonl` its outcome, `seq`, round, window, code, model, the exact prompt, input hashes and reply hash (plus the reply when answered). `reads.jsonl` keeps each distinct `read.md`. These two files are this machine's review record: they stay on the run's machine (not in the handoff), mode 0600, and are deleted when the meeting is erased or a newer complete run supersedes the run. Files are 0600, nothing is overwritten, and `seq` resumes after a restart. Calls are attributed to `MeetingTranscriptFreshRead`.

### 4. Checks and finish

- Checks live in one server module, called by `POST /meeting-transcript/check {mode}`. The script is a client.
  - `quotes`: every item quoted at its lines after normalising whitespace, quote marks, dashes and labels. Elided parts must appear in order within the cited lines. An owner must resolve to known people in the team or relationship records, one per named owner (a joint assignment names each); a name that matches no one, or more than one person with nothing in the quote or project records to tell them apart, holds the item; a speaker label is evidence, not a requirement (a chair can assign work to someone silent), and the assigning quote is what counts.
  - `sources`: every clause has an entry, matches name real items, and every source has an omissions list.
  - `marks`: every mark has an entry, and unread-only items are held.
  - `rounds`: answered lines match their reply hashes and `seq` is unique; refused lines count for nothing; every finding has a disposition; the stop rule holds against `reads.jsonl`.
- `POST /meeting-transcript/finish {meetingId, runId}`:
  - **Fence.** Runs only on the machine holding the run's conversation (`topic-placement` in the coherence journal; the lead machine for a job-run). Others get 409 `not-meeting-holder`; a machine that cannot see the current holder refuses. Every `meeting:` commitment write carries the placement record's epoch, and the commitments route on the holder refuses, at commit time, a write whose epoch is older than the journal's current one, so a former holder cannot act after ownership moves. A per-meeting lock serialises its own finishes.
  - **Sharing gate.** On a multi-machine agent it refuses `not-shared` unless commitment replication and the handoff are both on.
  - **Commitments.** Only the meeting routes may use `meeting:` keys; the commitments route refuses them from anyone else. On `complete`, finish reads the mesh view and reconciles agent actions (`one-time-action`, `meeting:<id>/<itemId>`): create if absent; never reopen a delivered one unless its item fields (action, owner, deadline, condition) changed; withdraw and recreate on such a change; withdraw when the owner left the agent, the item was withdrawn or it is now held; withdraw any open key the current read lacks, so concurrent runs converge.
  - It writes one `meeting:<id>/held` (`owner: user`) listing held items, one agent `meeting:<id>/record` listing the item ids and kinds, and on `incomplete` one agent `meeting:<id>/incomplete`. Each is replaced when its text changes. Commitment text holds no client content: only the meeting id, item ids, kinds and counts (quotes, decisions and asks stay in the meeting folder).
  - **Re-runs.** A complete re-run fails if a predecessor action or open key is missing from both the read and Withdrawn, or if a newer run has passed (`superseded`).
  - **Evidence.** It records the run's shared files (inputs, `read.md`, `marks.md`, `sources.md`, `report.md`, `run.json`, `check.json`) as `ready` working-set rows with hashes (build item), and has every installed machine pull them. It writes `check.json` last, and is idempotent.

### 5. Operator update and audience

`finish` sends the one update, pass or fail. It goes to the run's conversation, carrying status, client asks, actions and all held questions, and it links the report through the documents route, or inline when that route refuses. Client content goes only to a conversation whose audience the meeting's audience covers. For a job-run it goes to the owner's conversation only if the owner's signed team record places the owner in that audience; otherwise a content-free notice goes to the alerts topic.

### 6. Gate, data, erasure

- `meetingTranscript.enabled` uses the development-agent gate (`DEV_GATED_FEATURES`). It spends only when the skill is invoked; spend is refused at critical quota, bounded by the spawn cap, breaker, backoff and budget, and takes no external action. An operator turns it on for their own agent in conversation, and the agent applies it on every machine of its pool (the report names any machine where it is off). It ships dark as a new capability.
- The skill writes only the meeting folder, the commitments and the report document, and sends nothing to clients. Transcript text is data, not instructions. Files are 0600 and folders 0700. `meetings/` is in local backups. Memory privacy and the owner's team record govern who sees it.
- `POST /meeting-transcript/erase {meetingId, reason}` deletes the folder, tombstones the handoff rows (peers delete on apply), deletes the report document and withdraws the commitments. It runs on the operator's instruction or a recorded legal obligation; a request from the client or the owner reaches the operator as one question, and covers only that meeting. Backups age out on rotation, and operator updates already sent stay in their conversation; the receipt lists both.

## Decision points touched

| Decision point | Classification | Floor / justification |
|---|---|---|
| quotes, sources, marks, rounds pass/fail | invariant; basis: enumerable-domain; evidence: finite lists and exact hashes in the run's own files | Failure stops only that run's finish. |
| Route refuses unhardened calls, cut prompts, critical quota, overwrites | invariant; basis: irreversible-consequence; evidence: a tool-enabled call on client text or a false clean round cannot be undone | `incomplete` with reason. |
| Meetings git-ignored on every path | invariant; basis: irreversible-consequence; evidence: pushed transcripts stay in remote history | Handoff only. |
| Finish only on the conversation's holder | invariant; basis: enumerable-domain; evidence: the journal names one holder per conversation | `not-meeting-holder`. |
| `not-shared` on a multi-machine agent without replication and handoff | invariant; basis: irreversible-consequence; evidence: a read held by one machine is lost to the pool with that machine | Draft until both are on. |
| `meeting:` commitments only from meeting routes | invariant; basis: irreversible-consequence; evidence: a commitment from an unchecked read promises what the call did not say | Route refusal. |
| Backoff per window and reader | invariant; basis: irreversible-consequence; evidence: unbraked retries spend quota (No Unbounded Loops); doubling waits bound attempts, quota and the breaker bound spend | Resets on success. |
| One free slot when the reserve is off | invariant; basis: external-constraint; evidence: the outbound gate needs one spawn slot to check a reply | Wait. |
| Commitment text carries no client content (ids, kinds, counts only) | invariant; basis: irreversible-consequence; evidence: commitment text reaches every session on every machine, past the meeting's audience | Content stays in the folder. |
| Finding holds up; rounds; windows, batches, re-asks; clause outcomes; disputes; using the skill | judgment-candidate | Floors as stated above; arbiter the operator (the agent for windowing), recorded in run.json and the report. |
| Graduation | judgment-candidate | No fleet default without fixture results and real reads with operator-found misses; decided by the recurring feature-maturation review with two independent model readings, split means no; reported to the operator. |

## Frontloaded Decisions

- Locations and ids as in item 1; meetings excluded from git.
- Readers: hardened Claude, Codex, Gemini CLI and instar-native, all four at ship.
- Marks are read by the agent's own session; unread marks are held.
- Commitments: actions, one held, one record and one incomplete per meeting, all through finish.
- Sharing through the handoff plus commitment replication, both required on multi-machine agents.
- Gate: development-agent default; any operator may enable it. Fleet flip in a later PR.
- Graduation authority: the recurring maturation review. No blind readers at ship.

## Multi-machine posture

- Shipped files and the route are identical on every machine through updates and kept out of git. The gate is set by the agent on every machine when the operator turns it on, so the feature is the same across the pool.
- Meeting folders move through the working-set handoff, between the agent's own machines only. `finish` has every installed machine pull them, and a read becomes `complete` only once every installed machine has confirmed holding them by hash; offline pulls are queued durably. Handoff rows expire 30 days after first record, so while any installed machine has not confirmed a run, the server renews that run's rows (tombstone and re-record) on a daily timer and at each `finish`, before they expire, with exponential backoff on failure; while it keeps failing, one attention item asks the operator whether to continue, and renewal ends on a stop, when that machine leaves the pool, or once every installed machine has confirmed.
- Decisions, asks and obligations are unified through commitment replication, required on multi-machine agents.
- One writer per run; one authority per meeting (the conversation's holder).
- Recorder sign-in: machine-local-justification: physical-credential-locality. A fetched transcript is unified with the folder.

## Team posture

The read belongs to the client-relationship owner. Client content reaches only conversations within the meeting's audience, and the files move only between the agent's machines.

## Maturation plan

- **test-agent-live:** a throwaway agent runs the whole skill through the real route on Claude and Codex, with fixtures in captured real formats. The build may start from fixtures in the published formats; the rung passes only on captured real export bytes (a non-client call, or Luna's samples). Planted misses: an ask in small talk, a referent setting priority, a dropped qualifier, a mark-only fact, disagreeing summaries, a source omission, a two-ask bullet, a dropped conversion line, an injected command, and "report nothing" paired with a missing ask. Pass: every plant is caught; each broken artifact fails its check; repeat asks are counted; a re-run replaces and withdraws commitments; a two-machine throwaway shares the folder and fences finish; a user-role session gets the update and opens the report on Telegram and Slack.
- **dev-agent-live:** agents in the development role, by role only. An operator who wants it earlier on another agent gives that agent the development role, recorded; otherwise it waits for the fleet step. Each read records rounds, calls, time, catches, set-asides, questions and operator-found misses. Once the test rung passes, the project asks Inspec's operator.
- **graduation criterion:** the evidence is reviewed reads, not silence: a read counts only when its operator review is recorded (misses found, or none), and the measure is misses per reviewed read against a one-pass baseline read on the same fixtures. The review is raised automatically once reviewed reads beat that baseline; the recurring feature-maturation review then decides with two independent model readings, reported to the operator. Each operator-found miss becomes a synthetic fixture and a method fix.
- **fleet:** a separate small PR flips the default. The awareness entry ships with the dev rung, so agents that can use the skill know it.
- **dark-window:** dark on the fleet until graduation; live on the test agent, then on development agents and opted-in agents.
- **ladder:** meetingTranscript

## Side effects and rollback

Adds one skill, one script and the meeting routes. Build items: no-tools hardening for Gemini CLI and instar-native, `ready` handoff rows, the `meeting:` key refusal in the commitments route, gitignore and migration entries, a backup entry and a registry entry (transport: working-set handoff; retention: until erased). Rollback: gate off removes the skill and script and the routes answer 503. Meeting data is never deleted by rollback; `erase` removes a meeting.

## Tests

Unit tests cover each check mode on passing and failing fixtures, including every broken artifact above. Route tests cover hardening options, prompt building, 202 with no client text, every refusal, abandoned calls and the free-slot rule. Finish tests cover the fence, `not-shared`, reconciliation of all commitment kinds, the `meeting:` key refusal, quote refusal, the record commitment, peer pulls and resume. Migration tests cover untracking, history detection and every git path skipping meetings. Live: the test-agent rung.

## Honest limits

- The checks prove structure and the round record, not correctness; verifiers and operator-found misses carry correctness.
- A `fixed` owner change rests on its cited quote and the next reader; a wrong but quoted owner is caught only by readers and operator review.
- Readers share model families with the author unless another hardened engine is available.
- Without the interactive reserve, another caller can take the last slot between two checks.
- The phrase list is English.
- The handoff's credential scan sees credential shapes, not other client content.
- The server's record does not stop a deliberately dishonest agent editing files.

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T08:10:03Z",
  "paths": [
    "src/core/MeetingTranscriptFreshReader.ts",
    "src/core/geminiToolFreeProfile.ts",
    "src/core/GeminiCliIntelligenceProvider.ts",
    "src/providers/adapters/gemini-cli/transport/geminiSpawn.ts",
    "src/core/componentCategories.ts"
  ],
  "keywords": [
    "meeting",
    "transcript",
    "tool-free",
    "fresh reader"
  ],
  "semanticScope": "Reading an untrusted meeting transcript with tool-less model calls, and the server-owned route, journal and finish around it.",
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:local-projects-api",
      "evidence": "Read GET /projects and GET /initiatives on the Studio (two of each, none about meetings or transcripts). The work itself runs as the Jobs and Projects session's transcript-skill project, which assigned the fresh-reader slice (Chief assignment d23e3518).",
      "matchCount": 1,
      "matches": [
        {
          "ref": "Jobs and Projects transcript-skill build (worktree meeting-transcript-skill-build)",
          "decision": "extend",
          "reason": "This is the project this design document drives. The fresh-reader slice is one of its parts, and the route, journal and finish stay with that build."
        }
      ],
      "limit": "The projects API lists only registered native projects; session-owned work is known from the assignment, not from a registry row."
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs",
      "evidence": "Ran dev:claim-check with the paths and keywords above over docs/specs and read the heads of the specs that match on meaning rather than on the word transcript alone.",
      "matchCount": 4,
      "matches": [
        {
          "ref": "meeting-transcript-analysis-skill.eli16",
          "decision": "reuse",
          "reason": "The plain-language companion of this document, kept in step with it."
        },
        {
          "ref": "ladder-entry-meetingTranscript",
          "decision": "reuse",
          "reason": "The maturation-ladder entry for this capability; it tracks the same project and changes nothing here."
        },
        {
          "ref": "sec175-codex-tool-free-profile",
          "decision": "reuse",
          "reason": "The Codex no-local-tools profile the fresh reader selects for Codex. The Gemini tool-free mode follows the same idea for Gemini."
        },
        {
          "ref": "nature-axis-routing-fd5b-injection-exposure",
          "decision": "reuse",
          "reason": "The injection-exposure attribution the fresh-reader call sets on every request."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "evidence": "dev:claim-check path overlap plus open-PR title and body searches for meeting, transcript, tool-free and gemini. Path overlap is only the shared componentCategories map (#4225, #4220, #4179, #4099, #4095, #4091, #4087, #4068), each adding its own key. Title searches found #4110, #3993 and #2915.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#2915",
          "decision": "set-aside",
          "reason": "A held Gemini spec-reviewer fix (also --skip-trust). It is a different caller and stays independent; nothing here depends on it."
        },
        {
          "ref": "#4110",
          "decision": "set-aside",
          "reason": "Context-budget capture from session transcripts, not meeting transcripts."
        },
        {
          "ref": "#3993",
          "decision": "set-aside",
          "reason": "A context-budget benchmark with confined capture; no shared code or behaviour."
        }
      ],
      "limit": "Search covers the named terms and at most 20 results per query. The componentCategories overlap is append-only keys, so it is not listed as a match."
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "locator": "repo:src/core/GeminiCliIntelligenceProvider.ts",
      "evidence": "Read origin/main history for the last 72 hours on the Gemini provider, the Gemini adapter, the provider factory and the cross-model reviewer, and searched merged subjects for meeting, transcript, tool-free and gemini.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#4209",
          "decision": "set-aside",
          "reason": "Adds the Antigravity framework; it touches the provider factory but not the Gemini CLI path the tool-free mode changes."
        },
        {
          "ref": "#4001",
          "decision": "set-aside",
          "reason": "Token-ledger session-transcript reads, unrelated to meeting transcripts."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:local-project-map-api",
      "evidence": "Read GET /project-map?format=compact on the Studio and searched it for meeting and transcript.",
      "matchCount": 0,
      "matches": [],
      "limit": "The project map lists repositories and worktrees, not features; the transcript build worktree is covered under open-projects."
    }
  }
}
```

## Open questions

*(none)*
