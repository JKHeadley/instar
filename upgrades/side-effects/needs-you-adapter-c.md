# Side-Effects Review — Needs-you owner source adapters, piece 4 (adapter c: a sign-in only the owner's phone can approve)

**Version / slug:** `needs-you-adapter-c`
**Date:** `2026-11-30`
**Author:** `Echo (Design Standards build session, Mac M5)`
**Second-pass reviewer:** `Codex (codex exec, GPT family, read-only sandbox), see the Second-pass review section`

## Summary of the change

Piece 4 of the converged, approved spec `docs/specs/needs-you-owner-source-adapters.md` (§7, with §3's closed instruction-template map and typed detail, §4's per-serve read, the appendix sample, and the decision-points row for adapter c). Built on pieces 1 and 3 (`1444eb165`, not pushed). Tier 2.

**Design question, built conservatively (admission held).** Codex round 2 showed, and the code confirms, that the browser driver records `phone-confirmation` for any "check your phone / phone verification / text message / send a code to your phone" page (`ChromeCdpReloginBrowser.ts` page classes), and that it always closes the browser in its `finally` before the orchestrator moves the episode to `waiting-operator-only` (`AnthropicReloginBrowserDriver.ts`, `SubscriptionReloginOrchestrator.ts`). So no stored fact proves a live prompt the owner can still approve, and an SMS code has no page left to enter it in. The fixed steps "Approve it. Wait here; this item clears by itself." could leave the owner waiting on nothing, while today's link starts a fresh sign-in that works. Following the brief and the spec's decision row (conservative default: legacy), the admission is built and tested but **held** in production (`SUBSCRIPTION_SIGNIN_PHONE_ADMISSION_HELD = true`): such a row stays exactly as today, with its link. It opens only after Machine Stewardship, the §7 arbiter, rules, and a stored fact proves the prompt is live and approvable (for example the driver keeping the page open and recording that the provider is waiting for an approval tap, not a code). Everything else in §7 is live: automatic repair is hidden, and every other case stays as today. Size: 8 source and model files, about 110 lines of source and 230 lines of tests.

- `dashboard/console/accounts-model.js`, `dashboard/console/needs-model.js`: each `accounts` Needs-you row carries `relogin` = `{ episodeId, accountId, machineId, action, independent, account, machine }`, taken from the Accounts page's own owner action. `independent` says whether the owner must sign in for a reason other than the episode (a benched device, or a login proven gone: identity drift `owner-relogin-required` or `missing-local-login`). `episodeId` is the repair episode's stable id, so a row maps to exactly one episode by id, never by its position in the list. `account` and `machine` are the names the page already verified before it offered "Sign in" (`actionable`). Data only: `toItem` never copies it, so schema 1 rows are unchanged (tested against the gate-off answer).
- `src/server/needsRoutes.ts`: the provider's context gains `results`, the reads each source made on this call (§4: "the source results this read already fetched"), only for sources built from a good read on this call (`surfaced.built`). A grace copy never appears there.
- `src/server/ownerNeedsSources.ts`: adapter (c). `accounts` is now `adapter`. `accountsSignInCandidate` finds the row's episode by id in this read's pooled relogin record (`GET /subscription-relogin?scope=pool`), checks that its account and machine match the row, and keeps the row as today unless `independent` is `false` (a real sign-in ask that does not depend on the episode is never hidden or replaced). Then:
  - an episode the agent is repairing by itself (`approved` through `auth-verifying`) is hidden as agent work;
  - (built, held in production; see the design question above) an episode in `waiting-operator-only` with failure class `phone-confirmation`, for which the Accounts page offered "Sign in", with both names present, and which is the ONLY such episode in a complete pooled read (every machine answered, `pool.failed` empty, and no machine returned 100 or more episodes, the store's default list size, so none can be cut off), is admitted as `{ kind: 'instructions', template: 'subscription-signin-phone' }`, presentation `subscription-signin-phone`, typed detail `{ account, machine }`. Admission turns the template into its fixed steps, and the composer puts the `template` key beside the two-key action (piece 1);
  - everything else stays as today: two or more pending phone-confirmation episodes (both rows), an incomplete pool view, an independent or unknown sign-in reason, any other failure class, any other state (`suggested`, `failed`), another action on the row, no episode id, a missing or duplicated record, a record for another account or machine, a failed or absent relogin read.
  - The verifier, called by `admitOwnerNeedsCard` on every admission, finds the record again in the snapshot and, for an episode on this machine, re-reads the live relogin store: `succeeded`, `cancelled`, `refused`, gone, or automatic repair = resolved, and the row retires; `failed` or another class = still an ask but not this one, so it throws and the composer keeps the row as today with its link.
- `src/server/routes.ts`: the provider receives the relogin store. The pooled `GET /subscription-relogin?scope=pool` answer gains `pool.episodesUnknown`: a peer that answered without an episode list is named there instead of being read as "no repairs" (additive; the Accounts page does not read it).
- `dashboard/console/needs-model.js`: `independent` is `false` only when the row's machine's blockers were actually read (`pool.blockersUnknown` does not name it); otherwise it is unknown (`null`), which keeps the row as today.
- `dashboard/console/needs-actions.js`, `needs-strip.js`: an admitted sign-in row also shows "<account> on <machine>" under its reason, quoted from the typed detail, so the owner can match the prompt on their phone (§7).

Per-serve read (§4): schema 2 is composed per request with fresh reads (the shared cache serves only schema 1, which never carries an instruction row), so the relogin record is re-read on every serve. A test proves two serves read it twice and that the row retires once the episode leaves `waiting-operator-only`.

## Decision-point inventory

- Owner-admission provider, `accounts` source (`createOwnerNeedsSourceProvider`): **modify**. From "kept as today" to "admit one proven phone sign-in, hide automatic repair, keep the rest".
- Needs-you composer, provider context: **modify** (additive `results`).
- Console strip, admitted sign-in row: **modify** (one quoted line).

---

## 1. Over-block

The only hide is an episode in automatic repair, a stored known-negative state on the relogin record, and only on a row whose sign-in has no other reason (`independent === false`). Codex round 1 found the case that matters: the page's "signing in" state lists older state names, so a cell whose login is proven gone while an episode is `browser-driving` still gets a "Sign in" row naming that episode. That row is a real ask; it is now kept as today (tested through the real composer against the gate-off answer).

A row admitted on one serve is dropped (not held) when the live record says the episode resolved or went into automatic repair before admission. A `failed` episode, or one whose class changed, is never dropped: it throws and stays as today with its link, because a failed repair is the "Try again" ask.

## 2. Under-block

- Two concurrent phone-confirmation episodes anywhere in the pool keep both rows as today (spec: the owner could not tell the prompts apart). Noise, not loss. So does any read that cannot prove there is only one: a machine that did not answer, or a machine whose list reached the store's default size.
- An episode on another machine is checked against this read's pooled record only (proxied on read); if it resolves between the pooled read and the owner's tap, the instruction row shows until the next serve. The instructions have no device action to execute, so nothing acts on a stale row; "this item clears by itself" is true on the next poll.
- A sign-in row whose cause is not an episode (a benched device, a lost login) has no episode id and stays as today.

- Release condition, recorded beside the hold (Codex round 3): "only one prompt pending" must also account for every registered machine. The pooled relogin read asks only peers with a usable address, so a registered machine without one appears in neither `failed` nor `episodesUnknown`. While admission is held this changes nothing.
- Schema 2 has no grace copy for any source (piece 1: it composes fresh on every serve). If the relogin read fails after a good poll, a schema 2 client loses the account rows for that serve, while schema 1 keeps them for the grace period. The source is named in `couldNotCheck`, so the list says it is incomplete, never "nothing waiting" (tested). This is piece 1's behaviour for every source, not something this piece adds; it is raised with Design Standards (Codex round 3).

## 3. Level-of-abstraction fit

The row-to-episode binding is made once, where the Accounts page decides the owner action (the same place the page's own "Sign in" button reads `episodeId`), so the Needs-you row and the page cannot disagree. Admission reads the relogin record the composer already fetched for that row; it makes no extra loopback call (§4 read budget). The live re-check uses the store that owns the record.

## 4. Signal vs authority compliance

- [x] No new brittle check holds blocking authority.

Admission is an allowlist over stored, enumerable facts (state, failure class, episode id, a count of episodes). There is no wording test. An admitted row is instructions only: it approves nothing and calls no route. Hiding happens only on a known automatic-repair state.

## 4b. Judgment-point check

The spec's decision-points row for adapter (c) is a judgment-candidate with a floor (admit only `waiting-operator-only` + `phone-confirmation`; other operator-only classes legacy; automatic repair hidden) and a conservative default (legacy). This change implements exactly that floor, plus the §7 rule for concurrent episodes. No new heuristic.

## 5. Interactions

- **Piece 1 floor and schema 1 cache.** The provider reads no request principal, so the schema 1 shared-cache seam still holds. In schema 1 an admitted candidate is simply kept (the noise filter only asks whether a row is hidden). The composer's agent-work floor does not cover `accounts` (no `ownerAction` flag there), so the adapter's own hide is the only one.
- **Piece 3 one-row-per-card pass** reads only `workBoard` and `chief-of-staff` rows; unaffected.
- **Context results.** `results` lists only sources built on this call, so a source in its grace period (a failed read keeping its last rows) never feeds a candidate; its rows stay as today.
- **Account page.** `accountName` is added to the page's owner action objects; the Accounts page and its sheet do not read it (all accounts page tests pass unchanged).

## 6. External surfaces

- **Owner clients:** flag off, nothing changes. Flag on: while admission is held, no client sees a new row kind from this piece; an automatic-repair row with no other reason to sign in is left out (none reaches the list today). Once released, `in-place-v2` clients may see one `subscription-signin-phone` row exactly in the appendix shape (`template` outside the action, `detail: { account, machine }`, no `legacy`). Schema 1 clients see no change from this piece.
- **Relogin pool read:** `pool.episodesUnknown` (additive). `tests/integration/subscription-relogin-routes.test.ts` gains two assertions for it; that file starts local HTTP listeners, so it was not run on the M5 (line rule) and waits for the test line.
- **Console strip:** an admitted row shows the account and machine line (pictures below). While admission is held the strip receives no such row, so the line is ready for the release and changes nothing today.
- **Persistent state:** none. No new route.

## 6b. Operator-surface quality

1. **Leads with the primary action?** Yes: "Approve the sign-in on your phone", then the reason, the account and machine, and three numbered steps.
2. **Zero raw internals as primary content?** Yes: the account's email or name and the machine's name are quoted data the Accounts page already shows; no ids.
3. **Destructive actions de-emphasized?** No destructive action.
4. **Plain language + phone width?** Yes, verified at 390 wide.

## 6c. Delight the user

1. **Clear visual hierarchy:** title, reason, which account on which machine, then the steps.
2. **One obvious next action:** the numbered steps; nothing to tap here.
3. **Calm spacing and type:** existing `needs-why` style; no new CSS.
4. **No internal ids:** none.
5. **Polish matched across surfaces:** the Mac and iPhone apps render this row from the frozen appendix sample in their own `in-place-v2` builds (Apple app rebuild session); the detail fields are the ones that sample names.

Pictures: the same schema 2 answer in both (an admitted sign-in row, two legacy rows, two hidden), list opened, rendered headless from the console's own `needs-strip.js` and `console.css` at the base commit (Before) and on this branch (After), phone 390x844 and desktop 1280x728. Before, the row says to approve "the sign-in" without saying which. After, it says "luna@sagemind.example on Mac Studio" under the reason.

- Before: docs/specs/images/needs-you-adapter-c-strip-before-390.png
- After: docs/specs/images/needs-you-adapter-c-strip-after-390.png
- Before: docs/specs/images/needs-you-adapter-c-strip-before-1280.png
- After: docs/specs/images/needs-you-adapter-c-strip-after-1280.png

## 7. Multi-machine posture

**Proxied-on-read**, unchanged: the composer reads the pooled relogin record (`NEED_SOURCE_POSTURE.accounts`, pool-merged) on the serving machine. The live re-check applies only to an episode the pooled read marks as this machine's (`remote: false`). The concurrent-episode count is pool-wide. No state, notices or URLs are added.

## 8. Rollback cost

The flag off restores today's list for every client. Reverting the code needs no migration: nothing is stored.

## Conclusion

Implements §7 as converged, with the phone-confirmation admission held behind one constant on a recorded design question (above). Tests: one new unit file (27 tests) and 26 affected unit files, all passing through the M5 heavy-job wrapper in batches of at most five; type check clean. No server-starting suite was run (line rule). Clear to commit locally; no push, no pull request.

## Second-pass review (if required)

**Reviewer:** Codex (codex exec, codex-cli 0.172.0, GPT family, read-only sandbox, stdin closed with `< /dev/null`, prompt passed as an argument)

Round 1 (finished 08:06 PT, whole change): **concern**, 1 blocking and 2 should-fix. All accepted:
- Blocking 1: an Accounts row can need the owner's sign-in for a reason other than its episode (a benched device, a login proven gone) while naming an episode the agent is driving (`browser-driving` is not in the page's "signing in" list), so the adapter would have hidden a real ask. Fixed: the row carries `independent`, and the adapter keeps the row as today unless it is `false` (tested through the real composer against the gate-off answer).
- Should-fix 2: "only one prompt pending" was inferred from an incomplete pool view (a peer that timed out; a list cut at the store's 100-episode default). Fixed: an incomplete view keeps the row as today (tested).
- Should-fix 3: test gaps (an automatic episode with an independent blocker; a grace copy). Added, including a schema 1 grace copy that never reaches the provider.

Round 2 (finished 08:09 PT): **concern**, 2 blocking and 1 should-fix. Codex confirmed the round 1 fixes and tests.
- Blocking 1 is a design question: `phone-confirmation` is recorded for any "check your phone / text message / send a code" page, and the browser is closed before the episode waits on the owner, so no live prompt is proven. Built conservatively: admission held in production (Summary). Reported to Design Standards for Machine Stewardship.
- Blocking 2: an unreadable blocker list counted as "no independent blocker". Fixed in `needs-model.js` (unknown keeps the row as today; tested).
- Should-fix 3: a peer answering without an episode list counted as zero episodes. Fixed: `pool.episodesUnknown` in the pooled read, required empty by the adapter (unit tests; integration assertions added for the test line).
A first round 2 launch was stopped seconds in and rerun because its prompt had dropped two of the six review points (my prompt assembly error, not a tooling failure); log kept as /tmp/needs-c/codex-review-2-aborted-bad-prompt.log. Likewise, the very first round 1 launch was restarted at once to pass the prompt as an argument with stdin closed (log /tmp/needs-c/codex-review-0-restarted.log).

Round 3 (finished 08:12 PT): **concern**, 2 should-fix, no blocking. Codex verified that the production provider cannot admit, that the hold keeps the row with its link, and both round 2 fixes. Both findings were disposed without a behaviour change, with reasons recorded in section 2: a registered machine without a usable address is a release condition for the held admission; schema 2's lack of a grace copy is piece 1's behaviour for every source and is raised with Design Standards.

Round 4 (finished 08:13 PT): **concur**. "Can this patch hide a real owner ask that today's list shows? No, with the shipped hold in place." It judged both round 3 dispositions sound. One should-fix for the release path, applied: a local episode whose live store is unavailable stays as today instead of trusting the pooled record (tested). Two nits recorded (the release condition; the automatic-repair composer fixture produces no row, so the hide decision is covered by the direct provider tests).

Round 5 (finished 08:15 PT, delta): **concur**. One nit, applied: a composer test with no live store and with a throwing store, both keeping the row as today with its link.

Tooling: every round ran to completion (exit 0); no tooling-failed run. Logs: /tmp/needs-c/codex-review-{1..5}.log on the M5.

Picture review (Codex with the four images attached, finished 08:13 PT): it named and reviewed needs-you-adapter-c-strip-before-390.png, needs-you-adapter-c-strip-after-390.png, needs-you-adapter-c-strip-before-1280.png and needs-you-adapter-c-strip-after-1280.png. **Concur**: "After reads better for the owner because it gives them the context to match the prompt on their phone", no ids or raw formatting. One nit: the extra line pushes the steps down slightly; spacing still calm. Ran to completion (exit 0). Log: /tmp/needs-c/codex-pictures.log on the M5.

**Independent read of the artifact: concur** (rounds 4 and 5).

## Evidence pointers

- Unit: `tests/unit/needs-adapter-c.test.ts`; affected files run through `with-heavy-turn.sh needs-c`: needs-owner-source-adapters, needs-adapter-b, console-accounts, console-accounts-order, console-accounts-lifecycle, console-needs-first-screen, console-needs-pages, needs-read, console-warning-paths, console-front-doors, console-live-check-fixes, design-screen-registry, usage-tone-parity, app-first-approval-discovery, capabilities-discoverability, console-unreachable-model, console-chief-of-staff-needs, console-health, console-context, console-learned-pending, console-learned-skills-model, console-project-apps-model, console-work-model, console-work-slice2, cos-owner-pause, work-board-cards-appear, work-board-wiring, chief-of-staff-surfaces-wiring.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect: not applicable. No self-triggered controller is added: the adapter runs only inside an owner's Needs-you read.
