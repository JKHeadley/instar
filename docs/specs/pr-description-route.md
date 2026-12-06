---
title: "CMT-2708 PR Description Route (a complete diff card for connector description edits, readback, and a shell guard)"
slug: "pr-description-route"
author: "echo (session echo-one-decision-card)"
eli16-overview: "pr-description-route.eli16.md"
status: draft
parent-principle: "Structure beats Willpower; Signal vs. Authority"
lessons-engaged: "P3,P10,P19,P20,L11,L15"
review-convergence: "2026-12-06T12:46:46.827Z"
review-iterations: 6
review-completed-at: "2026-12-06T12:46:46.827Z"
review-report: "docs/specs/reports/pr-description-route-convergence.md"
related-work-review-sha256: 8cb15b4af398083df35f6034ff5487df70b366f76c658d1b139aad042e8d396b
cross-model-review: "codex-cli:gpt-6.2-astra"
approved: true
approved-by: "echo (agent-approved after reading the convergence report, 2026-12-06 04:50 PT, re-approved after the three non-design post-stamp edits it records: the health surface name, the carrier excerpts, and reader version 3 after #4224 took 2; scope per Chief of Staff decision 26863821 option A; touches no constitution text or CODEOWNERS path)"
---

# PR Description Route

Change class: capability. Ladder: the card, readback and shell guard all ship off and are switched on rung by rung (§6).

## 1. Problem and basis

Agents must keep pull request descriptions truthful, because the merge checks read the Change class, UX Impact, ELI16, evidence and member lists from them. Today there are two ways to edit one, and both are broken:

- **Connector** (`codex_apps` `github_update_pull_request`, either spelling, flattened by `deriveEffect`). It is gated: `effect-kinds.ts:49` classifies it as repository-scoped `modify`, so `TrustJourneyRuntime.admit` asks the owner per call. But a real description is longer than the 2,500 characters a one-action card can show (`MAX_ONE_ACTION_INPUT_CHARS`), so `admit()` marks the call uncardable and returns `too-large` with no card at all. For real descriptions the governed path is a dead end.
- **Raw shell** (`gh pr edit --body*`, `gh api` PATCH, curl). It is ungoverned. Six edits went this way between 3 and 6 December 2026, partly because the connector path was a dead end.

**Basis.**
- Chief of Staff correction a4dd5fe4 (2026-12-06 01:36 PT), verbatim: "The ONLY path is the GitHub connector with its Changes approval, until CMT-2708 teaches the connector the narrow own-pull-request, body-only case. No raw gh pr edit or gh api PATCH description edits by anyone, from this minute."
- Chief of Staff decision 26863821 (02:36 PT), verbatim: "Build the shell guard, the complete Face ID diff card for description edits (so the connector path stops being a dead end for bodies over 2,500 characters) and the readback, by Monday 7 December 18:00. Two conditions: the shell guard does not go live before the card works end to end on a real long description, so we never have a state with no route at all; and you prove the card on #3826's pending edit as the first live case."
- Identity 3da27fe4, R5 and R6: a readback mismatch never restores automatically, and the guard classifies by method and endpoint even when the payload is opaque.

**Not in this spec.** A standing approval that lets Echo edit its own descriptions without asking each time was designed through six review rounds and did not converge. The open findings were security ones, rooted in the connector's account being unknowable before an edit (write-up: `docs/specs/reports/pr-description-route-convergence.md`, first version, commit 47d5999e8e). The Chief is putting an option to Justin to run such edits through the server's own credential instead. That design is CMT-2831. <!-- tracked: CMT-2831 -->

## 2. What ships

1. **The `pr-description-diff` card** (§3): one complete Face ID card per long description edit, through the existing approve-once path.
2. **Readback** (§4): after every dispatched description edit, whether it came through this card or an ordinary small one-action card, the server reads GitHub itself and records whether the approved text is live. No hook is involved.
3. **The shell guard** (§5), off at ship, switched on per §6.
4. **Agent awareness**: one file, `src/data/awareness/pr-description-route.md`. It says to edit descriptions through the connector; that a long edit gets one complete card for the owner; that a change too large for a card is made as smaller edits, one at a time, each waiting for the previous one to land; and that raw edits are refused once the guard is on.

## 3. The `pr-description-diff` card

A new proposal kind, used when `admit()` would otherwise return `too-large` for a `github_update_pull_request` call.

**Who approves, and how.** The card goes through the account path like every proposal. Justin can approve it in the Instar app with Face ID: `AccountPathService.onPresenceApproval` (:759) approves any open request from a paired device with a current acceptance, under the paired-device exception in `docs/specs/app-trust-approval.md` (Justin, topic 143810, 2026-11-16 20:35 PST, constitution text approved 22:13 PST). This supersedes trust-journey §2's "phone taps admit nothing" for paired devices. The `approve <code>` reply on a messaging adapter still works where he uses one. Nothing in this spec changes who may approve.

**Scope.** Only a body-only call: `tool_input` holds exactly `repository_full_name`, `pr_number` and `body` and no other key. A null value counts as another key, so the call keeps `too-large`, until the real envelope is captured as `tests/fixtures/connector-envelopes/github_update_pull_request.json` from the test agent's first connector call (§6). After that, a null counts as absent only for the fields the capture shows the connector sends as null. Any other shape keeps today's `too-large` result.

**Reading the old body.**
- Reader: a new `githubReader` dependency of `TrustJourneyRuntimeDeps`. It uses the credential `src/core/githubRuntime.ts` resolves: `GITHUB_TOKEN`, then the vault keys `github_token` / `github.token`.
- With no token, or a token whose account cannot read the repository (403/404), the result is `baseline-unreadable`. Its text says the card needs a GitHub read credential on the server.
- Budget: the read is done only on the lease holder (see At dispatch) and gets at most 5 s, or 3.5 s on a forwarded call (header `x-instar-trust-admission-forwarded`, whose forward allows 6 s, routes.ts:1326). The remainder of the hook's 8 s abort is left for proposing and delivering the card. A late or failed read gives `baseline-unreadable`.

**What the card shows.** Every changed character, and nothing cut:
- **Header:** "Change the description of pull request #N, "title", in owner/repo". The title comes from the old-body read, is escaped like the diff, and is stored in the change for display only; it is not bound.
- **Line endings:** each line keeps its own terminator (CRLF, LF or none at the end). GitHub's web editor saves CRLF and the connector usually sends LF. The content diff compares lines without terminators, and the terminators are shown separately, so nothing is lost:
  - When every old CRLF becomes LF and no CRLF remains (or the reverse), the card carries one fixed entry, "All line endings change from CRLF to LF" (or the reverse).
  - In any other case, each line whose terminator changes is shown as a changed line, with its terminator visible as `⟨CRLF⟩` or `⟨LF⟩`.
  - The hashes bind the exact bytes.
- **Short lines:** the line diff of the old body to the new body. It starts with three lines of context and shrinks to one, then none, before the card is judged too large, so a typical multi-section fix fits on one card. A stretch of unchanged lines between changes is shown as "… 12 unchanged lines …".
- **Long lines:** a changed line longer than 380 characters is shown as a character-level diff of that line instead. Each changed span is shown in full as `- ` (removed) and `+ ` (added) entries, with up to 40 characters of context either side. Unchanged runs longer than that are shown as "… 1,240 unchanged characters …". So a one-character change inside a 6,000-character line costs two short entries, not the whole line. A changed span longer than 380 characters wraps losslessly across entries, each continuation starting with `↪ `.
- **Escaping:** each entry starts with a fixed `+ `, `- ` or `  `. Every code point of Unicode category Cc, Cf, Zl or Zp in a diff line or the title is shown as its `\u` code. That is wider than `escapeForCard` (TrustJourneyRuntime.ts:139), which relies on JSON having escaped control characters first, and it covers ESC, mid-line `\r`, U+0085, U+061C and U+00AD. Wrapping happens after escaping, counted in code points, and never splits a grapheme or an escape code. Trailing spaces and tabs show as `⟨space⟩` and `⟨tab⟩`, and a `\r` shows as `⟨CR⟩`. Any literal `\`, `⟨`, `…` or `↪` in the body itself is shown escaped (`\\`, or its `\u` code), so neither the card's markers nor its escape codes can be imitated by body text.
- **Footer:** fixed text outside the diff: "It approves this one change only; the next change asks again."

**Limits.** The card is used only when the complete summary fits:
- at most 3,000 characters (`MAX_CARD_SUMMARY`);
- at most 40 entries;
- at most 400 characters per entry.

Above 40 entries, `appApprovalSummaryLines` (~138) joins and re-wraps entries, which would destroy the one-line-per-entry layout the escaping relies on. So 40 is the renderer's capacity, not a policy choice.

A larger change gets no card, and its result is `too-large-change`. The refusal tells the agent to make it as smaller edits, one at a time, splitting at whole sections so that every intermediate description is a complete, truthful description in its own right. Because the character-level diff counts unchanged text instead of showing it, a part with few enough changed spots always fits. The refusal computes and states, after escaping and counting the header and footer, how much of the change did fit, so the agent knows where to cut. Merge checks re-run when a description is edited, so an intermediate description is re-judged by the final one. A change that cannot be split into publishable parts is a stated limit of this route (§9); a single approval spread across several pages needs the app to show more than 40 entries, which is part of CMT-2831's design. <!-- tracked: CMT-2831 -->

**Results the agent can tell apart.**
- `too-large-change`: the diff does not fit a card.
- `baseline-unreadable`: no read credential, a 403 or 404, or a timeout.
- `too-large`: today's result, for any call outside this card's scope.

Each result carries its own plain sentence for the agent.

**Binding.**
- **What is stored.** The stored change carries:
  - the entries as shown;
  - the action identity (`actionIdentityOf`, which covers the full new body);
  - `oldBodySha` and `newBodySha`, SHA-256 of the exact bytes with no normalization.

  `derivedSummary` and the SEC-141 re-check (~747) rebuild the summary from the stored entries, so the full bodies are never stored.
- **De-duplication.** `proofSubject` for this kind is exactly: the entries, the escaped title, `actionIdentity`, `oldBodySha` and `newBodySha`. Everything the card shows is therefore bound, and a title change makes a new card. `proofSubject` includes `oldBodySha`, so proposal de-duplication (`proposalHash`, ~221) treats a drifted body as a new card and an unchanged one as the same card.
- **Separate record types.** Applying the card writes a new record type, `pr-description-approval` (`{approvalId, actionIdentity, consumptionId, expiresAt, oldBodySha, newBodySha}`). It is not an `action-approval` with extra fields. An older lease holder that does not know the type therefore ignores it entirely, and asks again rather than admitting a baseline-bound approval as an ordinary one. Its dispatch or void is a `pr-description-resolution` record (`{approvalId, outcome, reason?, actionIdentity, prNumber, repository, oldBodySha, newBodySha, caller?, at}`), and a small edit's readback target is a `pr-description-target` record, for the same reason. All are added to `TRUST_RECORD_TYPES` the way `request-carrier` was, with `KNOWN` fields and fold cases. An older reader rejects unknown record types through its schema, which is the safe failure: an extra ask. The `request` record that carries a `pr-description-diff` proposal is different, because older readers accept `request` records but cannot summarize this kind. So that one record is stamped `minReader: 3`, and this build raises `TRUST_READER_VERSION` to 3 (version 2 is the bound board-policy card, docs/specs/bound-board-policy-approval.md). Version 3 is recorded in trust-journey §6a as "reads `pr-description-diff` requests". No other record of ours carries `minReader: 3` (the bound board-policy records keep their 2), and `trust-journey-proof-check.test.ts:81` keeps main's `TRUST_READER_VERSION + 1` for "a newer build". Category grants take the next free version when they ship (trust-journey §6a). An older reader then closes the request as superseded instead of failing to render it.
- **Lookup.** A new store method, `unusedDescriptionApproval(actionIdentity)`, returns the unused, unexpired, non-voided `pr-description-approval` for that identity, whatever its baseline. The baseline comparison happens at dispatch.

**At dispatch.** The read and every record it leads to happen only on the lease holder:
1. For an eligible call, `admit()` (async) first checks the blocked level from local config, which answers first as today. It then checks `holdsLease()`. A non-holder does no read and returns `{ask, holder-unreachable}`, which starts today's forward (routes.ts:39968); the holder does the rest.
2. The holder reads the live body once (budget above). That one read serves the card, the baseline check and the readback.
3. Before `decideAdmission`, the holder looks up `unusedDescriptionApproval` and computes only whether that approval's `oldBodySha` equals the live hash. The synchronous `unusedApproval` callback (~393) returns the approval's id only on a match. For an eligible call this branch runs before the uncardable check, which otherwise returns null for every uncardable call. So blocked kinds, unreadable history and the other checks inside `decideAdmission` (admission.ts:53-57) keep their order and answer first.
4. Then:
   - **`proceed-once` on a match:** the server re-checks that it still holds the lease (the read was asynchronous). A handoff between that re-check and the write is the same window every `one-action` dispatch has today under decision 13. This spec neither widens nor closes it: during a handoff, two machines could each admit one approved edit, and readback reports the result. Both edits were approved by the owner, so neither is unapproved. The server then writes the approval's single resolution record under the immutable key `tj:pr-description-resolution:<approvalId>` with `outcome: 'dispatch'` (~408), and the call proceeds. One key per approval carries either outcome, the pattern app-trust-approval §B uses, so a dispatch and a void can never both win. If two calls race, the second write fails and that call asks.
   - **One dispatch per baseline:** the lease holder serializes description admissions per pull request with an in-process lock held from the dispatch-time read to the resolution write. Under that lock it refuses a second dispatch against a baseline that another approval's `dispatch` resolution on the same pull request used within the last 15 minutes. The second approval is voided (`reason: 'baseline-taken'`) and a fresh card is proposed against the live body. There is no separate claim record, so a crash can never leave a claim that blocks later edits, and after 15 minutes a person's restored text can be edited again. Split parts are ordered by their baselines: part k+1's baseline is part k's new text, so part k+1 can dispatch only while the live body already equals part k's result. Another writer publishing identical bytes while part k is in flight could defeat that inference. That case is a stated limit (§9), and readback reports it.
   - **`ask`, with an unused approval whose baseline differs:** in the post-decision `ask` branch (and, for `baseline-taken`, under the per-PR lock in the proceed-once branch), the server re-checks the lease and writes the same resolution key with `outcome: 'void'` (reason `baseline-changed`), then proposes a fresh card against the live body. The agent is told the description changed since the owner approved, and that a new card is waiting.
   - **Read fails:** the approval stays unused, nothing is proposed or voided, and the result is `baseline-unreadable` ("try again shortly").
- **The used set.** The store folds resolution records, whatever their outcome, into one used set. A resolution record this build cannot read still restricts: the fold's unreadable branch (store.ts:261-272) puts its `approvalId` in the used set, as it already does for `dispatch`, because a record that only restricts is never dropped. Every field of every new record type, including `caller`, is listed in `KNOWN`. `unusedDescriptionApproval` excludes any approval with a dispatch or void record, including one still pending write, so a voided approval is never returned again, even if the body later returns to the original text.
- **The caller.** `admit(toolName, toolInput, caller?)` receives the `sessionName` from the evaluate request. The dispatch record stores it as a delivery hint only, with no authority, so readback can post to that session's topic (`telegram.getTopicForSession`). With no topic, the attention item alone carries the result.

**Split edits and readback together.** On the holder, each dispatch-time read also observes earlier unsettled dispatches on the same pull request:
- If it sees an earlier dispatch's `newBodySha`, that dispatch is settled as `match`.
- If it sees the earlier dispatch's old text, that is not final, because the earlier write may still land. Polling continues, and only the 15-minute poll may record `previous-text`.

**Code paths:**
- The proposal union in `TrustJourneyStore.ts` (~47).
- `summarize`, `raisesOf`, `proofSubject`, `derivedSummary`, the `ProposeResult` case, and the apply case.
- In `admit()`: the `uncardable` early return (~418) proposes `pr-description-diff` for an eligible call. Before that, the `unusedApproval` callback (~393) consults `unusedDescriptionApproval` for an eligible call. `admit()` is async, so the dispatch-time read is awaited there.
- The dispatch check above.

**Order.** The card follows `one-action` exactly: it appears wherever a `one-action` card would be proposed (including on repositories other than instar, which `admission.ts:61` sends to `ask`), and never where blocked, unreadable history or the lease check (decision 13) answer first.

**Open requests.** `MAX_OPEN_REQUESTS` is 3. The awareness file tells agents to propose split edits one at a time, each after the previous one lands. The live-body match at dispatch enforces that order, whatever the proposal order.

## 4. Readback

The server reads back every description edit that went through a card: this card, or a small one-action card. Edits admitted by a standing grant or a legacy grant are outside this route. No hook and no callback is involved, so the check works the same in every framework (Claude, Codex, Gemini, native) and cannot be forged by a session.

- **Trigger:** each resolution record with `outcome: 'dispatch'`. A small description edit that goes through an ordinary `one-action` card also gets a readback. Before `admit()` writes its ordinary `dispatch` for a `github_update_pull_request` call carrying `body`, it first writes a `pr-description-target` record under `tj:pr-description-target:<approvalId>`, holding `newBodySha`, `repository`, `prNumber` and the caller. A crash between the two writes leaves a target whose approval is still unused. The approval is then dispatched later under the same key (the target write fails harmlessly as already present), or it expires, and the target is dropped quietly when its approval expires unused. Readback polls a target only once its ordinary `dispatch` record is durable, so an orphan target never records an outcome, even if GitHub already shows its text. For small edits the results are `match` or, when the 15-minute read shows any other text, `not-matched`. A `not-matched` is handled like a `mismatch`.
- **Schedule:** a reader on the lease holder reads the live body at 1, 5 and 15 minutes after dispatch, unless a later dispatch-time read already recorded the result (§3, split edits). The pending reads are rebuilt from resolution records with `outcome: 'dispatch'`, and from target records, that have no readback record, through an index by approval id kept by the store's fold. They are rebuilt at boot and again whenever this machine acquires the lease. Each of those records carries `repository` and `prNumber`, so the reader knows what to read.
- **Each read:**
  - If the live hash equals `newBodySha`, it records `match` and stops.
  - If the 15-minute read still shows `oldBodySha`, it records `previous-text`. The last read found the previous text, which can mean the write never happened, or that it happened and someone restored the old text; the route does not guess which. Nothing unapproved is public.
  - Any other body at 15 minutes records `mismatch`.
  - A failed read retries at most 6 times, with delays doubling from 30 seconds, or after GitHub's `Retry-After` when that is longer. When `Retry-After` points past the 30-minute mark, exactly one more read is scheduled at that time. After that, it records `unknown`.
- **Self-heal before the Chief hears:** a `previous-text`, `mismatch`, `not-matched` or `unknown` result is first posted once to the session or topic that made the call. That session checks the pull request, since a person's own edit can explain a mismatch, and does one of two things:
  - makes the edit again with a new card;
  - closes the result with a reason through `POST /github/pr-description/readback/<approvalId>/resolve` (`superseded-by-person`, `no-longer-wanted` or `made-again`; `made-again` is accepted only when a newer dispatch on the same pull request exists). This route is bearer-authenticated and changes nothing on GitHub. A closure is a signal, not an erasure: it is stored as its own `pr-description-closure` record, written on the lease holder (forwarded there from other machines), naming the closing session and its reason. It stops the alert, but every closed `mismatch`, `not-matched` or `unknown` is still listed, with who closed it and why, in the Chief of Staff's next hourly item. Any session holding the bearer token can therefore quiet an alert but never hide one.
  
  A result reaches the Chief of Staff only when it is still open an hour later, or at once when the caller has no topic to post to. A caller that has a fresh card pending for the same pull request counts as still working, and the hour restarts once, at most. A later edit to the same pull request closes a result only when that edit's own readback is `match` and its old text was the live text at the time, never merely by being made.
- **Duplicate actions:** two dispatches with the same action identity expect the same `newBodySha`, so their reads cannot disagree about what was approved. Each dispatch gets its own record, keyed by its approval id. The first record for an approval wins, and a later one is logged and dropped.
- **No restore (R5):** a mismatch is never restored automatically, since that would be a second, unapproved public write that could overwrite a person's own edit. GitHub's edit history keeps every version.
- **Record:** `pr-description-readback`, carrying `{approvalId, prNumber, repository, result, observedSha, at}`. A `match` means GitHub held exactly the approved bytes when read. That is the state this route cares about, whoever wrote them. The type is added to `TRUST_RECORD_TYPES` the way `request-carrier` was: older readers reject the unknown type through the schema, and its fields go into `KNOWN` with a fold case.
- **Attention:** a result still open an hour after it was posted to the caller is raised in the Chief of Staff conversation, with the PR link and the hashes. Further ones within the same hour are added to that item rather than raising new ones. A mismatch is not proof of harm, since a person may have edited the description in between; it is a prompt to look.
- **Load:** at most 4 reads run at once across all pending readbacks (a rebuild after boot or lease acquisition queues behind that limit), and at most three scheduled reads per dispatch, plus retries capped at 30 minutes, through the existing GitHub client's rate-limit handling.

## 5. Shell guard (raw description edits refused on configured repositories)

A new rule goes in the dangerous-command guard. The matcher is one shared constant in `src/core/prDescriptionGuard.ts`. `PostUpdateMigrator.getDangerousCommandGuard()` (updated agents, always overwritten by `migrateHooks`) and `src/commands/init.ts` (new agents) both import it rather than holding copies. The shipped template `src/templates/hooks/dangerous-command-guard.sh` is a tracked file that carries the constant byte for byte; a parity test fails the moment they differ, and asserts exactly one interpolation in each source and one copy in each installed guard. It sits before any safety-level branch, so at level 1 and level 2 alike it is governed only by its own switch (§6). It applies only to the configured repositories: `github.prDescriptionGuard.repositories` joined with a constant fallback (the instar repository). Config can add repositories but never remove the fallback. An unreadable config means the switch is off; the fallback only matters once the switch is on. The repository is resolved from `-R`/`--repo`, a PR URL, `GH_REPO`, or the checkout's remotes, including a `cd` earlier in the same command. Another owner's repository is not touched, so no agent loses raw edits on its own repositories, where no governed route exists.

**Refuse** (exit 2; the message names the GitHub connector `github_update_pull_request`, whose long-description edits get the diff card (§3), as the route):
- `gh pr edit` with `--body`, `--body-file`, `-b` or `-F`, in any position.
- Any `gh api` PATCH (`-X PATCH`, `-XPATCH`, `--method PATCH`, `--method=PATCH`, case-insensitive) on `repos/<owner>/<repo>/pulls/<n>`. The endpoint can be written with or without a leading `/`, as `https://api.github.com/repos/...`, or as `repos/{owner}/{repo}/pulls/<n>` when the cwd's git remote resolves to a configured repository. Owner and repo are matched case-insensitively. The refusal applies whatever the payload: `-f`, `-F`, `--raw-field`, `--input`, or none (R6).
- `gh api` PATCH on `repos/<owner>/<repo>/issues/<n>` whose payload sets `body` or is opaque (`--input`, or an `@file` value), when a live `gh api repos/<owner>/<repo>/pulls/<n>` (3 s timeout) shows `<n>` is a pull request. If the check cannot run, those body or opaque cases are refused. Label-only and state-only payloads always pass. Stated over-block: while offline, a body edit on an issue in a configured repository is refused.
- `gh api graphql` whose visible command text contains `updatePullRequest`, when the command runs in a checkout whose remote is a configured repository, or names a configured repository. The mutation addresses a node id, not a repository, so elsewhere it is allowed (stated gap: a node id for a configured repository's PR, sent from another checkout).
- `curl` with `-X PATCH`, `-XPATCH` or `--request PATCH` (case-insensitive) to `api.github.com/repos/<owner>/<repo>/pulls/<n>` for a configured repository.

**Allow** (each is an explicit test row):
- GETs, `gh pr view`, `gh pr checks` and `gh pr list`;
- `gh pr comment`, `gh pr create` and `gh pr review` with `--body`, since comments are how holds are lifted;
- `gh api` on `pulls/comments/<n>` and `issues/comments/<n>`;
- `gh pr edit` with only label or reviewer flags. Title edits (`-t`) are outside this rule; the guard leaves them alone;
- the same strings appearing only as data in a heredoc, a commit message, `echo` or `printf`, using the guard's existing command-context handling.

**Stated over-blocks:** a title-only `gh api` PATCH on `pulls/<n>` is refused (R6 classifies by method and endpoint; `gh pr edit -t` stays open for titles). A GraphQL `updatePullRequest` sent from a configured checkout for an unrelated repository's PR is refused. Once the guard is on, any agent editing an instar PR description loses the raw path and uses the connector and its card.

**Stated gaps (a chokepoint, not a sandbox):** GraphQL from `-f query=@file` or `--input`, wrapper scripts, and Python or Node HTTP calls.

**Decision point:** refusal of a matched raw edit is classified invariant; basis: enumerable-domain; evidence: the refused forms are an exact list of write syntaxes, and an unmatched raw PATCH publishes an ungated public write that the Chief's a4dd5fe4 ruling forbids, and a refused call has a governed alternative (the connector). It holds blocking authority only over exact syntax, with the authority being Chief a4dd5fe4 (Signal vs Authority: an exact-syntax chokepoint that routes the call, with no judgment).

**Tests:** `tests/unit/dangerous-command-guard-pr-description.test.ts` has refuse and allow rows covering every bullet above, including another owner's repository allowed, `{owner}/{repo}` in and out of a configured checkout, issues/N label-only allowed, and the offline case. It also has a stub `gh` on PATH for the issues/N live check (a PR, an issue, and a check that cannot run), and a template/installed parity check. Every existing guard test (`git grep -l dangerous-command-guard -- tests`) is in the focused proof. Migration parity: `migrateHooks()` overwrites the installed guard on update.

## 6. Rollout and the Chief's conditions

- **Switches.**
  - The card and readback: `trustJourney.prDescriptionCard`. It ships off on every agent and follows the maturation ladder below: first the test agent, then Echo after the test agent's matrix passes, then the fleet after the maturation review.
  - The guard: `github.prDescriptionGuard.enabled`. It ships unset, and unset means off on every agent.
- **Proof before the owner sees it** (Live-User-Channel Proof): after the release, a throwaway test agent with the card switched on, connected to demo Telegram and demo Slack channels, runs the whole journey before Justin is asked anything, and only then is the card switched on for Echo:
  - a long body-only edit produces a complete card, including the wrapped-line and escaped-character cases;
  - the card is approved three ways: the `approve <code>` reply in the demo Telegram channel, the same in the demo Slack channel, and in the real Instar iPhone app running in the iOS Simulator, paired to the test agent, with simulated Face ID enrolled (Features → Face ID → Matching Face). That second way exercises the real app surface, rendering and biometric step end to end;
  - the edit lands on a disposable draft pull request in the instar repository, closed afterwards, and readback records `match`;
  - a baseline change while the card is pending voids the old approval and proposes a fresh card.
  The signed PASS/FAIL matrix is recorded before the card is switched on for Echo.
- **First live case:** #3826's pending description edit, as the Chief required. It goes through the connector; Justin approves the complete card with Face ID; the edit lands; readback records `match`. If the change does not fit one card, it is made as smaller edits, one at a time, and the proof covers each.
- **Then the guard goes live, by the maturation ladder:**
  1. Test agent: the guard switched on, with the refuse and allow rows run live.
  2. Echo (development agent): the guard switched on, and a raw `gh pr edit --body` confirmed refused.
  3. Fleet: the card's switch and the guard's default turn on in a later release. Readiness is checked continuously, not once:
     - Every 15 minutes, the lease holder checks four things: the card switch; that an approval path is available (a paired device with a current acceptance, or an adapter acceptance, as `propose` would find); a baseline read of every protected repository with its credential; and that the write path works, meaning a connector description edit on this agent has had readback `match` within the last 14 days. That last one is first met by the live proof on each rung. It writes a `pr-description-readiness` record to the trust journal, naming itself as holder, only when the result or the holder changes, plus one heartbeat every 6 hours. That is at most a few records a day rather than one every 15 minutes.
     - Each machine's server copies the latest record to `.instar/state/pr-description-guard-readiness.json`.
     - The guard on that machine refuses only while the switch is on and that file shows `ready` from within the last 7 hours (one heartbeat plus margin), written by the machine the file also names as the current holder. A lost credential or approval path is a change, so it is published within 15 minutes, and a lease move makes the new holder publish within 15 minutes.
     - If the lease moves to a machine without a working credential, or readiness lapses, the guard allows raw edits again, and a DegradationReporter entry (component `pr-description-readiness`) names the failed condition in plain words. The entry clears when readiness returns. A state with no working route at all is therefore corrected within about 15 minutes of the holder noticing it. Only a holder that stops publishing without losing the lease is bounded by the 7-hour freshness window instead. During such a lapse, the Chief's prohibition on raw edits (a4dd5fe4) still stands as an instruction, and the health report says so. Only the mechanical refusal pauses. The same readiness rule applies on every rung, including the test agent and Echo.

     The fleet change happens only after a maturation review of two independent readings from Echo: at least 5 cards approved with readback `match` and no unexplained `mismatch`, and at least 7 days of guard refusals with no over-block reported. Every agent then gets the guard only in a version that already has the working card. This is CMT-2832. <!-- tracked: CMT-2832 -->
- The guard's create rule is not in this spec. With no server create route, it has nothing to point to.
- **Rollback:** turning the guard's switch off restores today's raw path at once. The card and readback revert with the release. A wrong card only ever costs an extra owner tap, never an unapproved write.

## 7. Tests

- **Unit:**
  - **Eligibility.** The card is proposed only for body-only calls over the one-action limit. Calls with other keys keep `too-large`.
  - **Rendering.** Every diff line is present with its prefix. A uniform CRLF-to-LF change gives one line-ending entry; `"A\r\nB"` to `"A\nC"` shows both the content change and the terminator change. A literal backslash-u sequence in the body renders differently from an escaped control character. Context shrinks 3 → 1 → 0 before a refusal. Category Cc/Cf/Zl/Zp code points, including ESC, U+061C and U+00AD, show as codes in diff lines and the title. A one-character change in a 6,000-character single-line body produces a card of a few entries with counted unchanged runs. Changed spans over 380 characters wrap losslessly with `↪`. Literal marker characters in the body are shown as codes. `escapeForCard` makes bidirectional controls and zero-width characters visible. Trailing whitespace and `\r` are visible. A body line copying the footer's wording still sits inside the prefixed diff.
  - **Limits, on both sides:** 3,000 characters; 40 entries; 400 characters per entry. A too-large change gets no card and the split advice.
  - **Binding.**
    - `proofSubject` changes with `oldBodySha`.
    - `unusedDescriptionApproval` excludes dispatched, voided and pending keys. The callback returns an id only when the baselines match.
    - A drift writes the resolution key with `outcome: 'void'` in the `ask` branch, and `baseline-taken` under the per-PR lock; nowhere else and proposes one fresh card. The stale approval is never returned again, so there is no repeat loop.
    - A blocked kind never voids or proposes. A non-holder never reads or writes.
    - Two racing identical calls, and a dispatch racing a void: exactly one resolution wins. A lease lost during the read writes nothing.
    - One dispatch per baseline: two distinct approvals with the same `oldBodySha` race on the holder, and exactly one dispatches while the other is voided with a fresh card. Part k+1 proposed before part k landed is voided at dispatch. A crash mid-dispatch leaves nothing that blocks the next edit. A restored baseline can be edited again after 15 minutes.
    - A delayed first write: an early observation of the old text keeps polling, and a late landing records `match`.
    - A crash between the target and the ordinary dispatch: the target survives and is resolved.
    - Self-heal: a result goes to the caller first, closes through the resolve route with a reason, and reaches the Chief only an hour later.
    - Readiness: a missing credential, no approval path, a lease move to a machine without one, a record from a machine that is no longer holder, no matched connector edit in 14 days, or a record older than 7 hours each let raw edits through and name the reason in health. A fresh `ready` record makes the guard refuse.
    - Closure: a closed mismatch still appears, with closer and reason, in the next hourly item.
    - An older reader (version 1 or 2) closes a `minReader: 3` card request as superseded.
    - A failed read at dispatch leaves the approval unused and proposes nothing (`baseline-unreadable`).
    - Approval at body A, retry at B (void), body back at A: the voided approval is never returned.
    - An older reader folding a log with `pr-description-approval` ignores it, and the next call asks again.
    - A second identical call after dispatch asks again.
  - **Old-body read.** No token, a 403/404, a timeout and a forwarded-call budget each give `baseline-unreadable`.
  - **Order.** Blocked, history and lease outcomes win; a non-instar repository gets the card exactly where `one-action` would ask.
  - **Readback.**
    - Each result: `match` at the first read, `previous-text`, `mismatch`, `not-matched` for a small one-action edit, and `unknown` after 6 attempts or 30 minutes, with doubling delays and `Retry-After` honoured.
    - Two same-identity dispatches each get their own record.
    - First record wins.
    - Rebuild at boot.
    - The attention item is raised on first occurrence and folded within the hour.
    - The rebuild on lease acquisition.
    - Split edits k and k+1 both landing inside one polling interval: part k records `match` from part k+1's dispatch-time read.
    - `previous-text` posts once to the calling session and reaches attention only after an hour with no new card or edit.
- **Integration:** the full HTTP pipeline through `/operations/evaluate`, with a stub GitHub:
  - a 6,000-character body with a 10-line change produces a complete card;
  - approving it lets the next identical call proceed once;
  - readback records `match`;
  - a body changed between approval and dispatch voids the approval and proposes a fresh card.
- **E2E lifecycle:** the real server init path. A long body-only update produces a `pr-description-diff` card rather than `too-large`, and the readback reader is running.
- **Wiring:** `githubReader` and the readback reader are non-null, and delegate to the real implementations.
- **Guard:** the helper's test file covers 34 refuse rows and 28 allow rows across all three writers, plus the issues/N live check, repository scope and parity. Switch rows: unset, false, the string "true" and unreadable all allow; true refuses.
- **Live:** the test-agent matrix, then #3826 (§6).

## 8. Migration parity

- No hook is added; readback is server-side.
- `migrateHooks` always overwrites the guard, which now includes the switch-gated block.
- `migrateConfig` adds nothing, since an unset switch means off.
- An older holder rejects the six new record types (`pr-description-approval`, `-resolution`, `-target`, `-readback`, `-closure`, `-readiness`), which fails safe: it asks again and never admits.
- The card's `request` record carries `minReader: 3` (the reader version is raised to 3; 2 is the bound board-policy card), so an older holder closes it as superseded rather than failing to render it.
- Rollback with an unused card approval: the older version ignores it and asks again. Tested by a fold with an older reader (§7).

## 9. Side effects

- **Over-block:** the card adds no block. A call that got `too-large` before now gets a card or the same refusal with split advice. The guard's over-blocks are listed in §5, and they apply only once it is switched on.
- **Under-block:** a long edit whose diff exceeds the card limits still has no card; the remedy is smaller edits. The guard's gaps are listed in §5. The guard also allows edits when its readiness file is missing or unreadable, and any session can rewrite that file. That is the same class as the config switch and the HTTP-library gaps already listed in §5: a chokepoint, not a sandbox.
- **Identical bytes from another writer:** if someone else publishes exactly part k's text while part k is still in flight, part k+1 can dispatch, and part k may then overwrite it. Readback reports `mismatch` to the caller.
- **Lease handoff:** as with every `one-action` dispatch (decision 13), two machines could each admit one owner-approved edit during a handoff. Readback reports the outcome.
- **Lost-update limit:** GitHub has no conditional PATCH for pull requests. The `oldBodySha` check at dispatch narrows the window in which a person's edit can be overwritten to the moment between that read and the connector's write. In that case readback still reports `match`, and GitHub's edit history keeps the overwritten text.
- **Owner experience:** each long description edit costs Justin one Face ID tap on a card that shows the whole change, where today he gets no card at all. Making the ask-free path is CMT-2831.

## Related work

```related-work-json
{
  "observedAt": "2026-12-06T09:58:00Z",
  "paths": [
    "src/server/routes.ts",
    "src/core/trustJourney/",
    "src/data/effect-kinds.ts",
    ".instar/hooks/instar/external-operation-gate.js"
  ],
  "keywords": [
    "github_update_pull_request",
    "pull request description",
    "own-pr",
    "pr body edit",
    "standing grant"
  ],
  "semanticScope": "Owner-scoped body-only admission of connector PR description edits",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Echo project registry and handoffs: card-standard-audit (CMT-2708 outline, the source of this spec) and the PR Description Guard helper (shell half).",
      "locator": "evidence:handoffs/card-standard-audit/cmt-2708-description-route-outline.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "CMT-2708 outline 6516fe52 + R1-R6 addendum",
          "decision": "extend",
          "reason": "This spec is the build form of that outline."
        },
        {
          "ref": "pr-description-shell-guard (helper echo-pr-description-guard)",
          "decision": "extend",
          "reason": "Integrated as section 5 of this spec and shipped in the same PR (Chief ea0cc43f and 26863821); the helper builds it, switched off at ship."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs listing for description, trust, governed-effect and standing-send specs.",
      "locator": "repo:docs/specs/",
      "matchCount": 4,
      "matches": [
        {
          "ref": "docs/specs/eli16-pr-description-gate.md",
          "decision": "set-aside",
          "reason": "Reads PR bodies to gate ELI16 sections; it does not write descriptions or admit connector calls."
        },
        {
          "ref": "docs/specs/app-trust-approval.md",
          "decision": "reuse",
          "reason": "Owner Face ID approval surface (onPresenceApproval) reused to approve each pr-description-diff card once."
        },
        {
          "ref": "docs/specs/trust-journey.md (+ trust-journey-amendments.md)",
          "decision": "extend",
          "reason": "Adds the pr-description-diff proposal kind and six record types; no change to existing grant or proposal kinds."
        },
        {
          "ref": "docs/specs/secure-a2a-verified-pairing.md",
          "decision": "set-aside",
          "reason": "Governs standing peer sends; this spec adds no standing authority, so nothing is reused."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "gh pr list open search for description/github_update_pull_request; results were unrelated titles.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": [],
      "limit": "Title/body keyword search only; not exhaustive over all open PRs."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "git log since 2026-11-29 on trustJourney and effect-kinds: fe07053517 (GitHub compare as read), e3e81200c4 and 5fbd7b7f0d (Threadline standing sends).",
      "locator": "repo:src/core/trustJourney/",
      "matchCount": 1,
      "matches": [
        {
          "ref": "5fbd7b7f0d / e3e81200c4 Threadline standing sends",
          "decision": "set-aside",
          "reason": "Its standing branch is not used: this spec adds a one-use card only. The standing design is CMT-2831."
        }
      ],
      "limit": "Path-limited history (trustJourney, effect-kinds) over 7 days."
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Registry lists projects by name; matched on the card-standard-audit project only.",
      "evidence": "Card Standard Audit project owns CMT-2708.",
      "locator": "evidence:handoffs/card-standard-audit/PROJECT.md",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Maturation plan

- **test-agent-live:** a throwaway test agent with `trustJourney.prDescriptionCard` and the guard switched on, on demo Telegram and Slack channels and the iOS Simulator app with simulated Face ID. It runs the §6 matrix: a complete card for a long edit, approval three ways, the edit landing on a disposable draft PR in the instar repository with readback `match`, a baseline change voiding the approval, and the guard refusing a raw edit. It also captures the connector envelope fixture.
- **dev-agent-live:** Echo, after the test-agent matrix passes. The card is switched on first; #3826's pending edit is the first live case, approved by Justin with Face ID and read back as `match`. The guard is switched on only after that, and only while readiness is `ready`.
- **fleet:** a later release turns on the card switch and the guard default for every agent, each guarded by continuous readiness (§6). Tracked as CMT-2832. <!-- tracked: CMT-2832 -->
- **graduation criterion:** on Echo, at least 5 cards approved with readback `match` and no unexplained `mismatch`, and at least 7 days of guard refusals with no reported over-block. Two independent readings: readback records and guard refusal logs. A zero count is not a pass.
- **dark-window:** at most 21 days from merge to the fleet decision. If the criterion is not met by then, the reason and a new date are recorded on CMT-2832.
- **ladder:** trustJourney.prDescriptionCard

The ladder entry `trustJourney.prDescriptionCard` is added to `src/data/feature-ladders.json` in the implementation PR, with the guard switch `github.prDescriptionGuard.enabled` as a second rung-tracked flag on the same entry. Rungs are moved by switch, never by a bare config write on the fleet.

> **Carriers (frozen excerpts — the work the tracked markers in this spec point at):** <!-- tracked: CMT-2831 -->
> **CMT-2831** — "Write and converge a new spec for the standing own-PR description grant built on a dispatch-bound identity (option C: the server EchoOfDawn credential as a governed trust-journey effect, if Justin says yes), within 3 days of his answer."
>
> **CMT-2832** — "After the #3826 live proof of the pr-description-diff card, switch the PR description shell guard on for Echo and ship the release that makes it on by default for the fleet, within 2 days of the proof."
> (Regenerate `docs/specs/carriers/pr-description-route.json` with `node scripts/refresh-carrier-ledger.mjs pr-description-route CMT-2831 CMT-2832`.)

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Card eligibility (body-only; fits 3,000 characters, 40 entries, 400 per entry) | invariant; basis: external-constraint; evidence: the app and the account path refuse summaries over `MAX_CARD_SUMMARY` and 40×400 lines, and disclosure must never be truncated (AccountPathService.ts:136) | Outside the limits, no card, with split advice. |
| Approval use at dispatch (`oldBodySha` still matches) | invariant; basis: irreversible-consequence; evidence: an approval of a diff against text that has since changed would publish a change the owner did not see | On drift, propose a fresh card. |
| Old-body read budget | invariant; basis: external-constraint; evidence: the hook's fetch abort (8000 ms) and the forward deadline (routes.ts:1326, 6000 ms) bound the reply | On a timeout or failed read, `baseline-unreadable`. |
| Readback schedule (1, 5, 15 min; at most 6 retries within 30 min), the one-hour self-heal window, the read concurrency of 4, and attention folding | judgment-candidate | Floor: every dispatch gets a recorded result, reads are bounded, nothing is restored, and nothing reaches the Chief before the caller has had its chance. Conservative default: a result reaches the Chief one hour after it was posted to the caller unless resolved, or at once when the caller has no topic; repeats within the hour fold into one item. Arbiter: the Chief of Staff reading the item. These numbers are judgment, tuned by the maturation review. |
| Promotion thresholds (5 matched cards, 7 days of guard readings) | judgment-candidate | Floor: no fleet change without two independent readings from Echo. Conservative default: stay at the current rung. Arbiter: the maturation review (CMT-2832), which may accept fewer cards on a low-volume week with a written reason. |
| Readback mismatch handling | invariant; basis: irreversible-consequence; evidence: an automatic restore is a second unreviewed public write that can overwrite a concurrent human edit (Identity R5) | Record it and raise attention; never restore. |
| Shell guard refusal (§5) | invariant; basis: enumerable-domain; the decision logic lives in the TypeScript constant `PR_DESCRIPTION_GUARD`, and its unit tests run that exact shell text, so the checks see the deciding code; evidence: the refused forms are an exact list of GitHub write syntaxes on configured repositories, each with a governed alternative (the connector and its card) | An exact-syntax chokepoint, active only when switched on; the authority is Chief a4dd5fe4 and 26863821. |

## Frontloaded Decisions

1. The scope is Chief decision 26863821, option A: the card, readback and guard. The standing no-ask approval is CMT-2831. <!-- tracked: CMT-2831 -->
2. The card shows the whole change or does not appear; there is no truncation. Larger changes are split.
3. An approval binds the action identity and the old body's hash.
4. Readback is server-side and never restores. A result goes to the caller first and reaches the Chief of Staff an hour later if it is still open, or at once when the caller has no topic.
5. The guard ships off. It goes on for Echo after the #3826 proof, and for the fleet in a follow-up release, CMT-2832. <!-- tracked: CMT-2832 -->
6. The guard's create rule is dropped. There is no server create route in this scope.

## Symbol vs state (P20)

| Detector | Symbol | Claimed state | Independent corroboration | Unmeasurable |
|---|---|---|---|---|
| Card eligibility | key set and diff size | the owner sees the whole change | the same limit functions the card renderer uses | Old body unreadable: `baseline-unreadable` |
| Dispatch binding | `oldBodySha` (exact bytes) | the approved diff is still the diff being written | a live body read at dispatch | Read fails: the approval is not used and nothing is proposed |
| Readback | body hash read by the server at 1, 5 and 15 minutes | the approved text is live | the server's own GitHub read, independent of anything a session reports | `unknown` after bounded failed reads, raised to attention; `previous-text` when the old body is live at 15 minutes, which does not say whether the write failed or was reverted |
| Small-edit readback | body hash at 1, 5 and 15 minutes against the target's `newBodySha` | the small approved edit is live | the server's own GitHub read | `unknown` after bounded failed reads; `not-matched` (no baseline, so failed and overwritten writes look alike), posted to the caller first |

## Multi-machine posture

- Card proposals, approvals, dispatch and readback records: unified, through the trust journal, like every trust-journey record. The card is proposed and approved where the lease is held (decision 13).
- The readback reader runs on the lease holder, rebuilds its pending reads at boot from the trust journal, and moves with the lease.
- The guard's switch is read from each machine's config, like every guard setting. It is not a state surface: the guard is a hook script installed on each machine by `migrateHooks`, and holds no state.
- Attention uses the existing one-voice path.
- The readiness record is unified through the trust journal. Each machine's `.instar/state/pr-description-guard-readiness.json` is a local copy of it for the shell guard to read, rewritten from the journal, and holds no state of its own.

## Open questions

*(none)*
