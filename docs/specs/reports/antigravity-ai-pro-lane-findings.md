# Antigravity AI Pro lane: review findings and how they were resolved

Appendix to `docs/specs/antigravity-ai-pro-lane.md`. Each table maps a review round's findings
to the decision (D number, listed in the spec's §14) or text change that answers it. Newest
round first. Rows of earlier rounds that a later round changed say so in the row.

## Round 11 (final)

Finding ids: `codex11-n` is the Codex re-run of this round; `A11-n` adversarial; `R11-In`/`R11-n` integration and lessons-aware; `S11-n`
scalability; `SEC11-n` security; `DC11-n` decision-completeness. Every reviewer found the same
contradiction: the spec still accepted "up to one run's credit, or 5 minutes of a session" as
exposure after D117. All five places were rewritten; no text now accepts any credit exposure.

| Decision | Finding it answers | Where |
|---|---|---|
| D117 no-spend floor: an account above 0 is refused in every lane until the override is verified live for that `agy` version (written by E2 just before the round) | pre-round | §3.2 |
| D118 D117 completed: the five old exposure statements rewritten; a never-read balance counts as above 0; the verification is an owner decision, never a repair item; after it the watch is a tripwire that cancels the record and refuses credit-holding accounts; record keyed by code-signature hash, proxied-on-read; §9a row; tier-1 test | A11-1, A11-2, R11-I1, R11-I2, S11-1, S11-2, DC11-1, DC11-2 | frontmatter (P20 entry), §1a, §3.2, §6.4, §9a, §10, §12, §13, §14, decision points, Verify the state, companions |
| D119 a balance turning positive mid-session: spawns refused at once, the watch starts, live sessions stopped at the next turn boundary | SEC11-1b | §3.2, §12, §14, awareness |
| D120 verification only at a wall already reached, one minimal run, exclusive hold across machines; run under a recorded standing spend grant (Justin 2026-11-25 12:03, $50/day), else one Face ID card; §1a basis operator 19:57 plus the grant | R11-1 | §1a, §3.2, §12, §13, §14, Considered and declined, decision points, companions |
| P23 "slot 1 reads 0"; D117 in ELI16 and awareness; agy-only turn-off keeps held messages queued; older release ignores the record; replays staggered within a lease holder; adjacent run intervals merged; near-wall reads ahead of routine probes | merge | §1a, §3.2, §6.4, §9, §10, ELI16, awareness |
| P24 two-phase consent; unreadable balance admitted only for accounts never seen above 0; peer canary records only from identity-verified pool peers; identity probe re-run after slot hand-over | merge | §3.2, §3.3, §10, §12, Verify the state |
| P25 the engine-offer card states the cost when the engine needs a purchase | merge | §6.4a |
| D121 verification record keyed by (code-signature hash, account, launch mode), never reused across them; a run counts only when the settings page reads the account's overflow setting ON | codex11-1 (Codex re-run: a per-version record proved nothing for other accounts or modes, and a pass with the setting off proved nothing) | §0, §1a, §3.2, §6.2, §10, §12, §13, §14 |
| D122 hold handshake: every holder ACKs a durable admission hold and zero live runs by direct authenticated pool request; unreachable holder defers; 30-minute TTL, released on every exit | codex11-2 (the "exclusive hold" had no mechanism; the 10-minute pull cannot guarantee it) | §3.2, §10, §12, §13, §14 |
| D123 the D115 share subtracts all outstanding commitments, local and peer; test extended through a second pull against the same reading | codex11-3 (subtracting only peer outstanding let a second pull re-grant headroom already committed) | §6.4, §12, §14 |
| D124 spend bound: one turn, fixed prompt, 30 s timeout, ceiling ≤ $0.05 checked against the daily grant, through the pay-per-use proof-reservation and spend-ledger path; the "nothing spends money" claim names this one exception | codex11-4 (the verification spend was unbounded and had no dedupe) | §3.2, §12, §13, §14, Related work, companions |

## Round 10

Finding ids: `codex10-n` is the cross-model GPT review; `S10-n` scalability; `A10-n`
adversarial; `R10-In` integration; `L10-Fn`/`L10-Pn` lessons-aware; `DC10-n`
decision-completeness. This round also cut the spec from about 2,560 to under 2,300 lines:
§14 became a one-line index per decision, and "Decision points touched" and "Considered and
declined" were condensed, with every decision kept.

| Decision | Finding it answers | Where |
|---|---|---|
| D103 AI-credit card removed (supersedes the card in D93 and D102); `useG1Credits:false` on every launch with no exception; a full wall behaves like a Claude or Codex wall; moved to "Considered and declined" | DC10-1..4, codex10-2; dissolves A10-2, A10-3a | §1a, §6.4a, §11, §12, §13, §14, Considered and declined, decision points, all four companions |
| D104 the pacer sheds only advisory calls; gating calls on any lane go on to Google's 429; 1-in-10 probe while shedding with no 429 in the last hour | S10-1, DC10-5 | §1a, §5.3, §12, decision points, companions |
| D105 run intervals kept back to the oldest holder's last successful balance read, at most 7 days (replaces "about 40 minutes") | S10-3 | §3.2, §10, §12 |
| D106 only the lease holder replays a conversation's held messages; one session takes all; normal admission, lifeline and owner first, oldest first; deleted only once answered; a re-walled replay stays held | S10-4, A10-3b | §6.4, §12, companions |
| D107 the stand-in gate runs with `advisoryMigration` on: leak rules (B2, B5, B20) are recorded nudges, B15 blocks, credential guard unchanged; basis delivery outranks strictness (2026-09-17) | S10-5, DC10-6, L10-F1, R10-I3 | frontmatter, §5.3, §12, Considered and declined, decision points, companions |
| D108 balance above 0: sessions within one seed of the wall read `/credits` every 5 minutes; a drop pauses the account, stops the session and keeps its messages held (round 11: a tripwire after verification only, D117, D118) | A10-1, L10-F2 | §1a, §3.2, §12, Verify the state, ELI16, awareness, release note |
| D109 other-group re-admission on the same engine before any cross-engine fallback | A10-4 | §6.4, §12, companions |
| D110 peer `historyCompleteThrough` clamped to receive time; intervals padded by skew, at least 2 min | A10-5 | §3.2, §12 |
| D111 the engine offer is a one-tap card starting one `FrameworkLoginDriver` sign-in (Codex if a ChatGPT login is held, else Claude), or names the reset date | L10-F3 | §6.4a, §12, companions |
| D112 a setup "yes" writes consent; the AI Studio key is created at first boot | L10-P4 | §3.3, §12, ELI16 |
| D113 cross-engine mover is Never-Silent's `frameworkFallback` (not `UsageWallRescue`, same-engine only), filtered to enabled engines minus Antigravity; one wall voice (`markCovered('waiting')`, `describeQuotaWall` false) | R10-I1 | frontmatter, §6.4, §6.4a, §12, decision points, companions |
| D114 agent-wide reserve and reviewer ladder in a replicated record store on `ReplicatedRecordEmitter`; generation wins; `config.json` seeds once | R10-I2 | §6.4, §10, awareness, side-effects |
| D115 one share per pull, debited by each local admission (replaces the D100 per-admission recompute) | codex10-1 | §6.4, §12, §14, decision points, companions |
| D116 walls carry `publishable`; only publishable walls served and pushed | codex10-3 | §6.2, §6.4, §12, companions |
| P18 §1a `useG1Credits` row reworded; §13 override check gates removal of the D88 margin; lifeline commands (wall status, earliest reset, pause jobs); held-message cap 50 messages / 1 MB; at most 2 background probes per machine | merge | §1a, §3.2, §6.4, §6.4a, §13 |
| P19 §1a full-wall basis (D60 consent covers internal checks only); D89 extended to metered job fallback; peer lift replays only on the owning machine; "no spend detected"; override check repeated once a balance exists; consent token in memory, typeahead flushed; agent-id grammar, no slot merge, profile closed before the move; job prompt file under the slot, deleted on every exit; billing 429 re-checks the tier | merge | §1a, §3.3, §4.2, §5.3, §6.4, §12, §13, Verify the state |
| P20 the stand-in gate uses its own no-provider path whatever the tiered `failClosedMode`; ELI16 "no surprise charges" softened; the 50 % clamp stated as a runaway guard | merge | §5.3, ELI16 |
| P21 §9 turn-off notice through the §6.4a funnel; factory log wording; lifeline line folded into §6.4 | merge | §5.1, §6.4, §9 |
| P22 the paid key is `gemini_api_key_payg`; the D101 test plants distinct values and asserts the internal one reaches the transport | codex10-4 | §5.3, §12, awareness, release note |

## Round 9

Finding ids: `codex9-n` is the cross-model GPT review; `SEC9-n` security; `S9-n` scalability;
`R9-n` adversarial; `I`-prefixed (`R9-I1`...) integration; `L9-Fn` lessons-aware; `DC9-n`
decision-completeness; "gate 3" and "standards check" are the constitution standards check.

| Decision | Finding it answers | Where |
|---|---|---|
| D81 `recentRuns` on the quota route; released reservations kept ~40 min as run intervals (round 10: retention D105); stale peer data counts as overlap | S9-1 | §3.2, §6.2, §10, §12 |
| D82 `N_active` counts only machines with the framework enabled and signed in | S9-2 | §6.4, §12 |
| D83 one plain engine-offer line in a walled agy-only agent's wait notice (round 10: one-tap card, D111) | gate 3 | §6.4, §6.4a, §12 |
| D84 tool-less manifest recording refuses instruction files; `settings.json` checked against expected keys; canary (h) extended | SEC9-1 | §3.2, §4.3, §9a, §12 |
| D85 install-time consent captured by `setup.ts` with a one-time token; wizard-only records refused | SEC9-2 | §3.3, §5.3, §5.4, §12 |
| D86 review cleanup on every exit path; boot and daily sweep | SEC9-3 | §3.1, §4.3, §9a, §12 |
| D87 provisional slot renamed on the same volume before first boot; cross-volume refused; re-checks after rename | SEC9-4, L9-P1 | §3.3, §10, §12 |
| D88 §0 correction (binary string, not a log line); whose homes inherit `true` UNKNOWN; owner's account setting untouched; guard while the balance is above 0 | R9-1, standards check "Verify the State, Not Its Symbol" | §0, §3.2, §6.4, §13, §14, P20, considered and declined |
| D89 a review whose next door is metered is "no fallback" for the reserve | R9-3 | §4.3, §6.4, §12 |
| D90 unpinned session re-admitted on the other group's default model before the capacity wait | R9-4 | §6.4, §12 |
| D91 session-log walls pushed only with a matching pid and an agreeing CLI reading; newline fixture | R9-5 | §6.4, §7, §12 |
| D92 a lift replays held messages; 7-day held-message life; tier-3 test | R9-I1 | §6.4, §6.4a, §12 |
| D93 reachability subsection: floor unmet with respawn deferred, lifeline floor, §1a limit, AI-credit card only when the balance is above 0 (round 10: card removed by D103) | R9-I2, standards check "The Agent Is Always Reachable" | §1a, §6.4a, §9a, §11, decision points |
| D94 wall notice through the deterministic funnel with retries, outside the tone gate | R9-I3 | §6.4a, §12 |
| D95 the outbound gate always built around a throwing stand-in; §5.3's two statements corrected (round 10: run advisory, D107) | L9-F1, standards check "No Silent Degradation to Brittle Fallback" | frontmatter, §5.3, §12, decision points, considered and declined |
| D96 pacer refusals reach callers as provider errors; gating calls through the failure swap (round 10: only advisory calls shed, D104) | L9-F2 | §5.3, §12, decision points |
| D97 sheds recorded per lane and counted weekly; target raise on sheds with zero 429s; reserve tuning trigger | DC9-1, standards check "Judgment Within Floors" | §1a, §5.3, §6.4, §6.5, §12 |
| D98 `historyCompleteThrough`; uncovered gap → pause; "account activity" wording | codex9-1 | §3.2, §6.2, §10, §12, P20 |
| D99 the egress item never reused from a peer; §13 accepts a real pass or the documented move | codex9-2 | §4.3, §10, §12, §13, P20 |
| D100 admission formula replaces D26's bound (round 10: replaced by D115) | codex9-3 | §6.4, §12, §14, decision points |
| D101 shared HTTP transport, separate credentials; paid key never selectable; related work searched by transport symbol | codex9-4 | §5.3, §12, Related work |
| P14: identity refresh for accounts used in 24 h; `/credits` per machine intended; sheds counted daily; reader audit log retention in §10; D69 compares a stored hash | precision (S9) | §3.2, §6.5, §10 |
| P15: review run-log prompt trimmed after corroboration; agent replies with third-party or fetched content go to the floor; tier0 page checks in the pre-wizard sign-in | precision (SEC9) | §3.1, §3.3, §5.3 |
| P16: rollback writes `sessions.framework`; `reviewerModels` replicated; `enabledFrameworks` per machine; agy-only turn-off notice names the lifeline floor; Judgment Within Floors cited; "Operator Channel Is Sacred" named; first "credits balance is too low" saved as a fixture and routed to the credit check | precision (R9, I) | §1a, §3.2, §6.4a, §7, §9, §10 |
| P17: `config.json` git-ignored verified; capacity-wait notices bypass the LLM gate; 50 % clamp is a runaway guard; route 1 aligned with D18; decline reply line; one run's credit can be spent before a pause; walled behaviour matches Claude/Codex; brew install pointer | precision (L9, DC9) | §1a, §3.2, §3.3, §5.3, §5.4, §6.4, §6.4a, §9 |

## Round 8

Finding ids: `codex-n` is the cross-model GPT review; `SEC8-n` security; `S8-n` scalability;
`DC8-n` decision-completeness; `A8-n` adversarial; `L8-Fn` lessons-aware; `In` integration;
"standards check" is the constitution standards check run on the round-7 spec. Bracketed
merges in the decision record are shown as several findings on one row.

| Decision | Finding it answers | Where |
|---|---|---|
| D62 text everywhere: over a target background lanes are shed; owner-facing lanes stop only at a 429; per-minute target divided by live machines (larger count in churn); only the daily count changed by D60 | DC8-1, L8-F3, standards check "Judgment Within Floors" | §1a, §5.3, §10, §12, §14, decision points |
| D63 reader takeover keyed to the newest successful attempt; while suspect only the elected reader refreshes via CLI `/usage`, once per cadence per account | S8-1 | §6.2, §12 |
| D64 AI-credit decrease attributed only on an overlapping agent run (precautionary pause), else unattributed account activity; lift by a verification run or a logged agent reason; an increase is a new baseline; only spend claimed | S8-2, I1, DC8-2, A8-2, L8-F5, codex-4, standards check "Verify the State, Not Its Symbol" | §0, §3.2, §4.2, §9a, §12, §13, §14, P20, maturation |
| D65 canary retries: inconclusive or fail daily and after a version change; only a missing record on the reader tick | S8-3 | §4.3, §9a, §12 |
| D66 one agent-wide replicated reserve; "strictest" only for concurrent writes; clamp above 50 %; peer reservation sums capped (500 × largest seed) with a repair record | I2, A8-4 | §1a, §6.2, §6.4, §10, §12 |
| D67 `canaryRecords` on the quota route; canary posture proxied-on-read; boot canary waits for one peer pull | I3 | §4.3, §6.2, §10, §12 |
| D68 moving the default framework off Antigravity before a downgrade is a held field | I4, A8-5 | §9, §10, §12 |
| D69 MCP writer also before every work-lane spawn, under the per-home mutex, only on content change | I5 | §3.1, §3.2, §11, §12 |
| D70 log parsers match only `agy`'s anchored record format; first `applyAuthResult`; tool records ignored; structured error first; fixture test; live check on interactive logs | A8-1 | §0, §3.2, §4.1, §7, §12, §13 |
| D71 `resetsAt` sanity; unknown window uses the later known reset; a new wall within 15 min of a `resetsAt` lift counts toward the brake | A8-3 | §6.4, §12 |
| D72 tool-less hash covers instruction and config paths; named runtime-state set unhashed; unknown path is drift; canary plants a rule file in a runtime folder | SEC8-1 | §3.2, §4.3, P20, §12 |
| D73 review runtime state removed from the tool-less home; tools-home runtime pruned at 7 days / 200 MB | SEC8-2 | §3.1, §4.3, §9a, §12 |
| D74 no `INSTAR_*` variables for review, canary and probe launches; value-based test | SEC8-3 | §3.2, §12 |
| D75 owner-side class: the owner's messages plus the agent's replies in an owner-only conversation; ask wording names both; credential guard first | SEC8-4, L8-F4 | §1a, §5.3, §5.4, §12, decision points |
| D76 Secret Drop fallback removed; the agent creates the profile through subscription-signin, then the card | SEC8-5, L8-F2 | §5.3, §5.4, §11, §12, §13, considered and declined |
| D77 paid tier at creation: one retry in a fresh project, then floor, repair record and `/capabilities` note; no owner re-ask | SEC8-6 | §5.3, §9a, §12 |
| D78 pre-wizard bootstrap in `setup.ts`; step 4j asks only the yes/no; the agy driver never uses the person's own `HOME` | L8-F1, codex-3 | §3.3, §5.4, §9, §11, §12, §13 |
| D79 each machine admits job and reviewer work only against its share of the headroom between pulls; session lane undivided (round 9: divisor D82, formula D100; round 10: one share per pull, D115) | codex-1 | §6.4, §12, decision points |
| D80 external fetch open → the pass goes to the next door with no payload; re-test only at expiry or a version change (replaces D27b) | codex-2 | §4.3, §6.5, §9a, §12, §13, P20 |
| P8: `/credits` read 15 s cap, background, timeout unknown, once per account per machine, logs in the probe ring; zero balance marked ASSUMED; bound grows with N machines; suspect `/usage` deduped per account; per-minute target uses the larger count in churn | precision (S8, DC8) | §0, §3.2, §5.3, §6.2, §6.4 |
| P9: run logs under their own key; held pool rows `hardware-bound-resource`; `reviewerModels` agent-wide; election from `/capability-registry`; Antigravity-only turn-off = one notice + refused work; old-release `TopicProfileStore` check | precision (I) | §6.2, §9, §10 |
| P10: CLI `/usage` lift carries its own identity check and must show room in the walled group; samples discarded when the reading moved more than the run explains; over-reserve alert after 6 refused renewals | precision (A8) | §6.4, §6.5, §12 |
| P11: verification bound to project id + displayed key suffix; sign-in code through `tmux load-buffer` from stdin, sign-in pane `env -i`; explicit 0600/0700 on copied conversation files; consent principal "local setup operator = owner"; lease holder runs the daily verification; balance increase is a new baseline; `/credits` entries in the probe ring | precision (SEC8) | §3.2, §3.3, §4.1, §5.3, §5.4, §10 |
| P12: §14 keyed by D number with the FD map, finding tables moved here; "AI credits balance too low" a candidate signal; install-time console principal; the tone gate's no-door path named; roll-forward failure notice to the alerts topic; key and project creation under the External Operation gate | precision (L8, DC8) | §3.2, §5.3, §5.4, §7, §9, §14 |
| P13: related work searched by function (shared quota admission, Gemini HTTP transport); the pay-per-use transport reuse noted | precision (L8) | Related work |
| Spec-only: the unsourced "never Claude used on its behalf" quote removed, the fallback row based on parity and D8; clause-6 rows mapped to `external-constraint`; §13 credit acceptance claims only spend | precision (DC8) | decision points, §13 |

## Round 7

Finding ids: `codex-n` is the cross-model GPT review; `SEC7-n` security; `F-n` scalability;
`DC7-n` decision-completeness; `A7-n` adversarial; `L7-n` lessons-aware; `I7-n` integration.

| Decision | Finding it answers | Where |
|---|---|---|
| D23 no paid internal Gemini path; free tier verified, bound, expiring, re-checked | codex-1, SEC7-4, A7-9, DC7-1 (the undefined metered door is removed) | §5.3, §1a |
| D23b key made in a new no-billing project; paid tier → not stored, one re-ask (round 8: the re-ask is replaced by D77) | DC7-2, SEC7-4 | §5.3, §5.4 |
| D24 version before any account-touching call; post-run identity | codex-2 | §3.2 |
| D25 env built from an allowlist; `env -i` for tmux | codex-3 | §3.2, §4.1 |
| D26 best-effort cross-machine bound; stale-peer margin (round 9: the bound is replaced by the D100 formula; round 10: by D115) | codex-4 | §6.4 |
| D27 external fetch passes only on an observed denial | codex-5, SEC7-2, A7-2 | §4.3 |
| D27b context-reduced reviews when fetch cannot be blocked (round 8: replaced by D80, the pass goes to the next door) | SEC7-2 | §4.3 |
| D28 whole tool-less tree hashed against a manifest | SEC7-1 | §3.2, §4.3 |
| D29 neutral payload names; instruction names refused | SEC7-3 | §4.3 |
| D30 owner text only; ask says "which include your messages" | SEC7-5 | §5.3, §5.4 |
| D31 only the verified owner approves; profile identity checked; Secret Drop principal (round 8: Secret Drop removed, D76) | SEC7-6 | §5.4 |
| P7 precision: strict UUID and path containment; live logs kept; sign-in pane cleared | SEC7-7 (b, c, d) | §4.1, §3.1, §3.3 |
| §0 row: run-log content ASSUMED | SEC7-7 (a) | §0, §3.1 |
| D32 version gate cached against `stat` | F-1 | §2, §3.2 |
| D33 gates cheapest first; probe chosen candidate only, 15 s timeout | F-2 | §3.2 |
| D34 run-log retention by age and size; probe ring | F-3, DC7-5, SEC7-7 (c) | §3.1 |
| D35 reader skip at 60 min; liveness view | F-4 | §6.2 |
| D36 on-demand reads join; launch mode closes Chrome; one account at a time | F-5 | §6.2 |
| D37 wall push to matched peers | F-6 | §6.4 |
| D38 pacer in `LlmQueue`; out of budget = no door; per-minute split; model named (refined by D62: targets, not stops) | F-7, L7-3 | §5.3 |
| D39 canary keyed by binary and OS, reused, retried | F-8 | §4.3 |
| P9 precision: lock released on `applyAuthResult`; 500 guard basis; refused renewal | F-9 | §3.1, §6.4 |
| D40 seeds until 5 samples, then the 75th percentile | DC7-3 | §6.4, §6.5 |
| D41 reserve scaled by time left | DC7-4 | §6.4 |
| D42 rollback: generation stamps, default moved, roll forward, one notice | DC7-6, A7-8, I7-9 | §9 |
| D43 interactive exhaustion from the run log only | A7-1 | §4.1, §7 |
| D44 no default exemption; canary argv hash, 7-day expiry, pinned settings, ancestor MCP item | A7-2, A7-3 | §3.2, §4.3 |
| D45 suspect clears only at reset or on a CLI reading; published on the route | A7-4, A7-5 | §6.2, §6.4 |
| D46 peer sums ≤ 2 intervals; clock clamps; `until` cap | A7-6 | §6.4 |
| D47 lane `session` defined; refused renewal keeps the session | A7-7, F-9 | §4.1, §6.4 |
| D48 withdrawn pin re-admitted against the default's group | A7-10 | §2 |
| Spec-only: reader decision row matches §6.2; failover order; restart handoff in §13 | DC7-7, DC7-8 | Decision points, §6.4, §13 |
| D49 one internal route order; Jev not a general route | L7-1, L7-2 | §5.3, §5.5 |
| D50 pacer takes the caller's deadline | L7-3 | §5.3 |
| D51 dropped key verified, then served (round 8: withdrawn with the Secret Drop path, D76) | L7-4, DC7-1 | §5.3, §5.4 |
| D52 mismatch self-heals by re-signing the recorded identity | L7-5 | §3.2, §9a |
| D53 ask first in wizard step 4j; card only otherwise; 7-day expiry | L7-6 | §5.4 |
| D54 non-macOS steps; subscription-signin before `agy` sign-in | L7-7 | §3.3, §3.4 |
| Precision: §1a admits tunable defaults; owner-use estimate; canary basis P1; notice once per pin; ELI16 | L7-8, L7-9 | §1a, §6.5, §4.3, §2, ELI16 |
| D55 holds never edit tracked or replicated stores | I7-1, I7-2 | §9, §10 |
| D56 `ensureAgyHomes` sweep | I7-3 | §3.3, §11 |
| D57 MCP entries rewritten on boot and update | I7-4 | §3.1, §3.2, §11 |
| D58 strictest reserve among live peers (round 8: replaced by D66, one agent-wide value) | I7-5 | §6.4, §10 |
| D59 enrolment and placement by enablement | I7-6 | §6.4, §10 |
| D60 unified key record; agent-wide ask; day count proxied on read | I7-7, I7-8 | §5.3, §5.4, §10 |
| Precision: reader election among enabled machines; Accounts row; `configHome`; justification keys | I7-10, I7-12, I7-13, I7-11 | §6.2, §6.3, §3.1, §10 |
| D61 `useG1Credits` corroborated by the AI-credit balance, not the run log | measured 22:18: `agy` never logs the setting, so D24's log check was unmeasurable (codex-2 follow-through) | §0, §3.2, P20 |
| D62 internal key 10/min and 1000/day are pacing targets, not stops; background shed first, owner-facing lanes stop only at a 429 | standards check "Judgment Within Floors" at the close of round 7 (22:20) | §5.3, §1a |

## Round 6

Later rounds changed some of these resolutions; the change is noted in the row.

| Finding | Resolution |
|---|---|
| C1 codex: per-identity reservations across machines | D3: proxied on read, peers' walls and reservations in the gate (§6.4); bound stated in round 7 (D26) |
| C2 codex: spec said `-c` is used when no id; code never uses it | resume by id only; `-c` never, with the reason (§4.1) |
| C3 codex: `gemini-cli` third door unclear | only when no `gemini-api` door is configured (§4.3) |
| C4 codex: internal Gemini key billing unverified | D16 provenance and consent receipt; round 7 removed the metered branch: free tier only (D23) |
| S6-1: spec said Auto mode + approve-once; code passes `--dangerously-skip-permissions` | spec matches code; resolver only for prompts the flag leaves (§4.1, §9a, FD-9) |
| S6-2: review lane shared a home with MCP servers; no per-run toggle; config-drift and MCP install unbuilt | D1 two homes; D11 config gate; canary item (e) (§3.1, §3.2, §4.3); tightened by D28, D44 |
| S6-3: interactive run logs in `state/agy-sessions` (0644, email) | D12: all under `<slot>/run-logs/` 0700 (§3.1) |
| S6-4: conversation `.db` copy across homes unstated | D13 (§4.1) |
| S6-5 (with C4): internal key billing | D16, then D23 (§5.3) |
| S6-6 precision: env list and `useG1Credits` missing in spec | §3.2 launch rules (D14); env became an allowlist in round 7 (D25) |
| S6-7 / DC-P1 precision: attribution | fixed earlier; §0 and §1 cite sources |
| DC-D1: model pin snapshot | D15 (§2) |
| DC-D3: Antigravity-only failover destination | D8 (§6.4) |
| DC-P2 precision: on-demand reader | joins an in-flight read (D36, §6.2) |
| DC-P3 precision: seed wording and 500 cap | seeds until 5 samples (D40); cap is a corruption guard (P9) (§6.4) |
| SC-S1: internal provider trips the shared breaker | D16 pacing, `RetryInfo`, LA day; round 7: `LlmQueue` lanes, no door when out of budget, day count proxied on read (D38, D60) |
| SC-S2: reader cadence vs hourly floor; mutex; tab; budget | D6 (§6.2) |
| SC-S3: one reader per account across machines | D6, D35 (§6.2) |
| SC-S4 (= C1): cross-machine reservations and walls | D3, D26 (§6.4, §10) |
| SC-S5: conversation copy details | D13 (§4.1) |
| SC-S6: canary run count and reservation | D2, then D39: one canary per binary and OS key (§4.3) |
| SC-S7: threshold basis | D7: owner reserve, an agent-tunable default (§6.4, §1a) |
| S8 precision: session reservation rebasing | D10 hourly renewal (§6.4) |
| S9 precision: gate caching and configured thresholds | D7: thresholds from config, passed by `server.ts` (§6.4) |
| S10 precision: code/spec agreement (150 s, back-offs) | text matches code; timeouts and back-offs restated (§3.2, §4.3, §6.2) |
| AD-A1 (= S6-1, `-c` ban) | §4.1 |
| AD-A2: lost resume; copy after exit; cross-account ASSUMED | D13 (§4.1, §0, §13) |
| AD-A3: `useG1Credits` invariant, P20, tests | D14, D24 (§3.2, P20, §12) |
| AD-A4: absent `enabledFrameworks` fell back to Claude | D8 (§6.4) |
| AD-A5: page skeleton, plan mismatch, suspect readings, early lift | D6, then D45 (§6.2, §6.4) |
| AD-A6: bare quota words in stderr; flapping | D9 (§7, §6.4) |
| AD-A7 (= S8): session renewal; release ≥ 10 min after | D10 (§6.4) |
| AD-A8: canary blocks only on fail; per slot | D2: blocks unless valid; keyed per binary, OS and argv (D39, D44) (§4.3) |
| AD-A9: admission gates not built; brew path, signature hash | D11 (§3.2, §2, §3.4) |
| AD-A10: enrolment guard counts only online machines | D4: guard removed (§6.3) |
| AD-A11: Antigravity-only check binary-only | D18 (§5.4) |
| P1 precision: signed-in P20 entry | added (P20) |
| P2 precision: §7 order | table matches `errors.ts` order (§7) |
| IN-F1: cross-machine reservations; §10 justification wrong | D3 (§6.4, §10) |
| IN-F2: enrolment guard has no real path | D4: removed with wiring, tests and release-note text |
| IN-F3: rollback drops pins and jobs, runs Claude | D5, replaced by D42 and D55 (§9) |
| IN-F4: reader gated on pool rows too | D6: `enabledFrameworks` only (§6.2, §9) |
| IN-F5: thresholds and measured median not wired | D7, D40 (§6.4) |
| F6 precision: restore rows on a failed install | D5, D42 (§9) |
| F7 precision: other downgrade paths | version-skew recovery and manual downgrade named (§9) |
| F8 precision: 45-min text, reader location, dashboard machine, peer cache in §10 | §6.2, §6.3, §10 |
| LS-F1: Antigravity-only first install not one sign-in | D17 wizard step 4j (§3.3, §5.4) |
| LS-F2: nothing sends the one ask | D17 boot sender; round 7: wizard first, lease holder only (D53, D60) (§5.4) |
| LS-F3: `crossFamily: unknown` not representable | D19 (§4.3) |
| LS-F4 (= C1): all accounts on all machines | D3, D22, D59 (§10) |
| LS-F5: agent-fixable items reached Needs-you | D11: repair queue (§3.2) |
| LS-F7 (= DC-D1) | D15 (§2) |
| LS-F8 (= C4): ask names AI Studio terms and purpose | D17 text, extended by D30 (§5.4) |
| F6 precision (lessons): attribution | sources cited in §0, §1, frontmatter |
| F9 precision: OpenRouter/pi model pin | D20 (§5.3) |
| Precision: `-p` versus stdin for the review prompt | review prompt on stdin, like jobs (§4.3) |
| Precision: ELI16 lacks the Secret Drop fallback | added to the ELI16 (round 8: the fallback is removed, D76) |
| Precision: canary hold basis | P1 (§1a, decision points; restated in round 7, L7-9) |

## Round 5

Round 5 ran on the phased design. Each finding either applies to the parity design and is
fixed above, or names machinery that was removed.

| Finding | Resolution |
|---|---|
| Adversarial D1 / security 1 / lessons F3: the owner check trusts a caller-supplied or forwarded session | §3.2 owner-work gate: local, server-confirmed session, `self-reported:*` refused, no forwarding (§4.3) |
| Adversarial D2: the restore skip list could carry planted instructions | restore machinery removed; the tool-less home (Considered and declined) |
| Adversarial precision: seed vs median | seeds until 5 samples, then the 75th percentile (§6.4, round 7) |
| Adversarial / decision-completeness / scalability: the cap could drop outstanding reservations; a crashed run's reservation is never released | only released or expired entries are pruned; expiry and release rules (§6.4) |
| Adversarial precision: a bare "limit" sets a quota wall | quota from structured errors, the run log or recorded fixtures only (§7) |
| Security 2 / codex 1 / codex 2: forwarded payload names, lost replies, a crash between launch and recording | forwarding removed (§4.3) |
| Security 4: file permissions | slot folder 0700, umask 077 (§3.1) |
| Security 5 / gate "Verify the State" / decision-completeness 5 / integration 5 / lessons F5: backup claim checked by path name | whole slot folder excluded and checked with `tmutil isexcluded` (§3.1, T4) |
| Security 6: shared `TMPDIR` | per-pass `TMPDIR` (§4.3) |
| Security 7: reader does not check which site it landed on | final-URL check (§6.2) |
| Decision-completeness 1 / lessons F7: grant revocation on sign-out | the owner's decision, FD-11 (§9) |
| Decision-completeness 2: config drift has no reopen rule | tools home: Instar entries rewritten on boot and update, drift only for entries Instar did not write; tool-less home: manifest re-recorded at sign-in and upgrade, with no default exemption (§3.2, round 7) |
| Decision-completeness 3 / gate "Judgment Within Floors" / lessons F4: two probes then Attention | backoff re-probes, re-sign-in, then a 24 h repair-queue record (§3.2) |
| Decision-completeness 4 / lessons fixed-limit: one blind pass per five hours | removed; stale or missing readings admit as `unmeasured` (§6.4) |
| Decision-completeness 6: topic-pin notice contradicts §2 | interactive sessions are in scope (§4.1) |
| Integration 1: rollback text contradicts the pool-row design | pool holds the row; skip-tolerance and rollback hold (§6.3, §9) |
| Integration 2 / scalability 4: silent slide to the paid door | version drift self-heals; every fallback reason counted weekly (§6.5) |
| Integration 3: surfaces with no multi-machine posture | §10 covers every surface |
| Integration 4: owner check only on the route | an admission gate run by every lane (§3.2) |
| Integration 6: awareness reaches agents that have it off | the entry says it is off unless enabled (§11) |
| Scalability 2 and 3: archive compression and size walks | removed with the restore machinery |
| Lessons F1: the payg "personal AI Pro stays out" rule is reversed silently | §1b |
| Lessons F2: follow-me could copy the login | follow-me signs in, never copies (§10) |
| Lessons F6: benefit not stated | §0a |
| Codex 3: canary attribution and production-shape check | per-layer record and a `--json-schema` run (§4.3) |
| Codex 4: an unknown window hides a known refusal | known evidence first (§6.4) |
| Gate "An Instar Agent Always Serves a Team" | T3 and the owner-work gate |
| Gate "Never Silently Cut the Data" | refuted by every reviewer |
