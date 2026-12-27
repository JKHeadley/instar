# Native rebuild plan — People & agents, and Settings

Part of the console makeover (`docs/specs/console-makeover.md`, "Native rebuilds … after
MVP, one at a time"). One section per legacy tab, in the shape of `TEMPLATE.md`. Every
legacy control and write action is listed in each inventory; nothing is dropped
without saying so.

## Overview

**People & agents** answers "who is talking to whom, and with what permission?".
**Settings** answers "how is it set up, and what has it learned?". Today these are seven
tabs that mostly show machinery (fingerprints, hash chains, raw JSON, "harness",
"logical operations"). The rebuild turns each into the question Justin actually has,
leads with what needs him, and keeps every action within one or two taps.

Shared rules for all seven (from the makeover spec and the research synthesis):

- **One headline sentence, at most four facts, then the list.** Healthy state recedes;
  what needs Justin is amber and first.
- **Honest states everywhere:** *can't tell* (dashed slate, with the reason), *partial*
  (names the machines that did not answer), *stale* (shows its age). A zero is "none"
  only when the source proved it looked.
- **Deterministic UI for approvals and credentials** (Muse): approve, decline, issue,
  revoke, grant and secret links are fixed cards with server-authored text, never
  free-form chat or agent-written headlines.
- **PIN only where the server demands operator proof, through the shared PIN sheet with
  the adapter each route actually checks** (`00-patterns.md` §4a):

  | Adapter | Routes in these two groups |
  |---|---|
  | (a) Bearer only | Pairing: make an invite, check an invite, decline, cancel an invite, dismiss a restart notice, turn pairing on (`POST /threadline/pairing/invites`, `…/invites/inspect`, `…/:iid/decline`, `DELETE …/invites/:iid`, `DELETE …/restart-notices/:id`, `POST /threadline/pairing/enable`); Telegram mirroring `PATCH /threadline/telegram-bridge/config`; secrets `POST /secrets/request`, `DELETE /secrets/pending/:token`; autonomy profile `POST /autonomy/profile`; feature switches `POST /features/:id/transition`; rubber-stamp dismiss; files `POST /api/files/save`, `PATCH /api/files/config` (with `X-Instar-Request: 1`) |
  | (b) Operator session (held for its server lifetime) | Message origins: `GET /telegram/origins*`, `GET /telegram/origins/status` and `POST /telegram/origin-display` (header only, `src/server/telegramOriginRoutes.ts:24`, `src/server/originDisplayPreferences.ts:18`) |
  | (c) Body PIN, cleared after the one action | Pairing approve / finish / not them / it's one of my agents (`checkMandatePin`, `src/server/routes.ts:19403`–`:19446`); mandate issue, revoke, grants (`:13804`, `:13926`, `:13995`); authorization approve and deny (`:14125`, `:14171`); accepting a dark-but-load-bearing guard's fallback, and revoking that (`:10622`, `:10643`; this machine's rows only) |

  | (d) The page's sign-in for everyday acts (a PIN typed once, or Face ID on the owner's phone; 15 minutes; `mobile-console-device-signin.md` §3.3b) | "Not them" at a pairing code; declining a request; ending a slip unless its end also signs an account out; ending an accepted fallback of a guard; agreeing or disagreeing with a learned skill, using or rejecting a new one, unlocking or restoring one unless it was stopped for harm; message records and their footer; notification choices. The list on the server (`src/server/everydayPages.ts`) decides |

  Row (d) came later and takes the named acts out of rows (b) and (c), also where a page below still names the PIN. Every other act of row (c) asks every time. That is a deliberate change from the legacy pairing
  card, which kept the raw PIN for the whole page (`dashboard/pairing.js:14`, `:225`); the
  legacy mandates card already clears it after each use (`dashboard/mandates.js:451`), and
  the native pages follow that.
- **Background refresh never clobbers an open sheet or a typed field** (UX standard F9).
- **Phone first at 390 px**, bottom-sheet detail views, 44 px targets, no sideways scroll.

### Merges and renames (decisions)

| Legacy tab | New page | Group | Why |
|---|---|---|---|
| Threadline | **Other agents** | People | The operator thinks in agents, not threads. Pairing, health ("is it there?") and conversations are one agent's record. |
| Message origins | **Messages to you** | People | Its useful half is delivery ("were my replies held?"), which is the Home "Can I reach you" card's detail. Display settings become a sheet on that page, also linked from Settings. |
| Mandates | **Permission slips** | People | Stays its own page: it is where agent-proposed approvals land, and the slips are what agent-to-agent work runs under. |
| Secrets | **Passwords & keys** | People | Adds "ask someone for one" and "what I already hold (names only)". |
| Features | **What I'm allowed to do** | Settings | Autonomy profile first, then the safety checks (the one home of the guard list), then the switches (fixed so they actually work), then earned suggestions. Home's "What I'm allowed to do" card links here. |
| Preferences | **What I've learned about you** | Settings | A structured read first. Editing and forgetting are a separate, later backend change. The two developer sections (class reviews, claim verification) move to *How I'm doing inside*, as their own section. |
| Files | **Files** | Settings | Same name; a simpler phone editor, plus search. |

Nothing merges across groups except the display-settings link. Message origins was
considered for living inside each conversation instead; there is no native conversation
view yet, so the per-conversation override is reachable from the "Messages to you" sheet
now and moves to the conversation page when Sessions is rebuilt.

### Build order

These pages follow the one order in `README.md`. The shared primitives (PIN sheet,
bottom-sheet detail, row/list, "can't tell" block, confirm-with-consequence sheet) are
proved by Promises at step 1, not built separately here.

- **Messages to you** (M) — step 3, with Accounts: a missing reply is an operator
  intervention. First real use of the adapter-(b) operator session.
- **What I'm allowed to do** (M) — step 4: fixes a broken legacy write path (see its
  section) and is the one home of the guard list.
- Then, after Plans, Schedule and read-only costs (step 5), in this order:
  **Permission slips** (M, first adapter-(c) page), **Passwords & keys** (S),
  **Other agents** (L), **What I've learned about you** as a structured read (S/M),
  **Files** with the simple editor and search (M).
- Later: preference editing, forgetting and "Tell me directly" (a backend change first,
  see that section); Files editor upgrades (diff review).

Each ships behind its tile (the tile flips from legacy link to native page); the legacy
tab stays reachable from the page footer until the inventory check for that tab passes.

---

## Other agents (legacy tab id: `threadline`)

**Who comes here, and the one question on arrival.** Justin, when another agent (PP, his
own agents on other machines) is involved. *"Is anyone waiting on me, and is each agent I
work with actually there?"*

**What it does today (inventory).** `dashboard/index.html:4248`, `dashboard/pairing.js`,
inline JS `index.html:7107–7352`.
- Pairing card (`pairing.js`): restart notices with **Dismiss** (`DELETE /threadline/pairing/restart-notices/:id`); leak alarm (read-only); pending accepts with **Approve** (PIN, `POST …/invites/:iid/approve`) and **Decline** (`POST …/decline`); finish prompts with **Finish** (PIN, `…/finish`) and **Not them** (PIN, `…/not-them`); **Make an invite** with "Who is it for?" (known peers → `bindFp`) and TTL 1 h / 24 h (`POST /threadline/pairing/invites`), then **Copy** / **Done**; paste-an-invite **Check it** (`POST …/invites/inspect`); open invites with **It's one of my agents** (PIN, `…/own-agent`) and **Cancel it** (`DELETE …/invites/:iid`); paired-agents list (`GET /threadline/pairing`). PIN once per page, memory only. Badge count on tab and header button. Polls 10 s.
- Telegram bridge card: master switch, auto-create topics, mirror into existing topics (each `PATCH /threadline/telegram-bridge/config`); allow-list and deny-list add/remove by typed fingerprint or name.
- Conversations: thread list filtered by "has Telegram topic" and typed agent name (`GET /threadline/observability/threads`), thread view (`…/threads/:id`), message search (`GET /threadline/observability/search`), Refresh buttons.

**What is wrong with it today.**
- The question "is that agent there?" has no answer on the page, although `/threadline/peers/health` (dark, queued, last heard, `connectedNow`) and `/threadline/health` (my own relay state) exist.
- Thread rows lead with the agent's name, but put a 16-character thread id on the second line and "msgs · in / out" below it (`index.html:7250`–`:7253`); messages carry `trust:verified` and an 8-char id as metadata (`:7298`).
- The conversation view is a fixed `280px 1fr` two-pane grid (`index.html:4335`) — unusable at 390 px.
- Allow/deny lists ask Justin to type a fingerprint, though the agent already knows its peers (`knownPeers` from `/threadline/pairing/invites`, `src/server/routes.ts:19347`). Typing does have one use the native page keeps: adding a name or fingerprint for an agent not yet known, and removing an entry whose agent is no longer listed (`index.html:4317`, `:4326`, `:7171`).
- "Pairing is turned off" is a dead end (`pairing.js:209`) while `POST /threadline/pairing/enable` exists.
- Three sections, three Refresh buttons, ~1,993 words loaded (UX standard baseline).

**The new design.**
- *Arrival:* headline — "PP is waiting for you to finish pairing." / "2 agents, both reachable." / "1 agent hasn't answered in 6 h." Facts: agents paired · waiting on you · not answering · my relay (only shown when not connected: "I'm not connected to the agent network — checking again").
- *Layout:* (1) **Waiting on you** cards, only when any (restart notice, leak alarm, approve, finish). (2) **Agents** — one row per agent from four sources: pairings, peer health, the counterparties in this machine's thread history (the legacy conversation list reads inbox and outbox directly, so it includes agents with no pairing or health row, `src/threadline/ThreadlineObservability.ts:118`, `:145`), and every name or fingerprint already in a mirroring rule. Each row: name, plain state ("Paired · answered 4 min ago", "Messages waiting since 09:12 — may be offline", "Pairing not finished", or **"History only"** for an agent we have conversations with but no pairing), chevron. A history-only row is never shown as paired, and its conversations stay reachable even when pairing or peer health is off. A small **More filters** link beside the search icon opens a sheet with the Telegram-topic filter (all / with a Telegram topic / without), applied to the conversations under every agent (see Merge below). (3) **Connect another agent** button. (4) collapsed **Mirroring to Telegram**, ending with a small **Advanced: edit the rules** disclosure: the allow and deny lists as plain rows with Remove, and one field to add a name or fingerprint (the same `PATCH /threadline/telegram-bridge/config` the legacy card sends).
- *Agent detail (sheet → full page on desktop):* status line with evidence and age; its conversations newest first, each opening a chat-bubble view (in left, out right, out-of-turn arrival is normal — Muse); per-message footer only on tap (time, delivery outcome); "Mirror this agent to Telegram: always / never / default" (writes allow/deny list — no typing); short fingerprint under "For support".
- *Primary actions:* Approve / Finish are one tap on the waiting card, then the PIN sheet (adapter c: asked for this action, cleared after it). "Connect another agent" opens a sheet: who it's for (Someone new / known agents), valid 1 h or 24 h, **Make invite** → the invite text with **Copy** and **Share** (Web Share API on phone) and the plain instruction "Send this privately to their person." A second tab in the same sheet: **I was sent one** → paste → **Check** → the approve card.
- *Secondary / destructive:* Decline (bearer), Not them (red, confirm sheet: "That invite is used up", then PIN), Cancel invite (bearer), "It's one of my agents" (PIN), Dismiss notice (bearer) — in a "…" menu on each card or row. Search lives behind a search icon in the Agents header and searches all messages. Bridge switches stay in the collapsed section; turning the master switch off shows the consequence ("No agent conversations will reach Telegram").
- *Honest states:* pairing 503 "turned off" → card with **Turn on pairing** (`POST /threadline/pairing/enable`; shows the returned `sayToPerson`, polls `GET …/enable`; states "This restarts my server; this page reconnects"); 503 "runs on another machine" (`this machine does not hold the Threadline relay identity`, `src/server/routes.ts:19559`) → names the lease holder from `GET /pool` → `router.holder` (`src/server/routes.ts:21533`–`:21535`; the lease holder runs the relay), mapped to its nickname, and links to that machine's console; with no pool, "Pairing runs on another of my machines" without a name. (Not `GET /pool/placement`: it requires `?topic=` and answers 400 without it, `:22478`.); peer health 503 → agent rows show "Can't tell if it's reachable"; thread read failure → can't-tell block in the detail, list kept; stale peer row past 15 min → age shown.
- *Multi-machine:* `GET /threadline/peers/health?scope=pool` and `/threadline/conversations?scope=mesh` — each conversation names its holder machine when not this one ("This conversation lives on Mac Studio"). The mesh route supplies ownership records only (`src/server/routes.ts:18870`); the messages themselves come from `/threadline/observability/threads/:threadId`, which reads this machine's files only (`:18904`). So a remote conversation is a summary row with **Open on Mac Studio** (a link to that machine's console), never an empty bubble view presented as its history. Unreachable peers named in a partial note.
- *Rough sketch:*
```
┌ Other agents ───────────────────┐
│ PP is waiting for you to finish │
│ pairing.                        │
│ 2 paired · 1 waiting · relay ok │
├─────────────────────────────────┤
│ ▌PP accepted your invite.       │
│ ▌Finish only if that's who you  │
│ ▌sent it to.  [Finish] [Not them]│
├ Agents ─────────────────── ⌕ ───┤
│ ● PP    Paired · 4 min ago    › │
│ ● Codey Paired · 2 h ago      › │
│ ◌ Scout Messages waiting 6 h  › │
│ ○ Muse  History only          › │
│ [ + Connect another agent ]     │
│ ▸ Mirroring to Telegram         │
└─────────────────────────────────┘
```

**Merge / split / cut.** Pairing, peer health and conversations merge into per-agent
records. Bridge allow/deny lists become a per-agent choice (the lists remain the storage),
with the small advanced rule editor kept for names not in the agent list. The free-text
"agent filter" is replaced by per-agent grouping (every agent gets a row, so a typed name
is a tap instead). The "has Telegram topic" filter is **kept**, in a compact **More
filters** sheet on the Agents list and in each agent's conversation list: the legacy
select's three values, all threads / with Telegram topic / without Telegram topic
(`dashboard/index.html:4340`–`:4344`), because per-agent grouping and message search
cannot answer "which conversations are not mirrored to Telegram?". The main phone view
shows only the few useful chips; the sheet holds the rest.

**Data.** Existing: `/threadline/pairing*`, `/threadline/peers/health?scope=pool`,
`/threadline/health`, `/threadline/conversations?scope=mesh`,
`/threadline/observability/{threads,threads/:id,search}`, `/threadline/telegram-bridge/config`,
`/threadline/pairing/enable`, `/pool` (`router.holder`, to name the relay machine). None new.

**Effort and order.** L. README step 5 (after Permission slips and Passwords & keys); needs the
PIN sheet and the sheet pattern from step 1.

**Open questions for the operator.** None.

---

## Messages to you (legacy tab id: `origins`)

**Who comes here, and the one question on arrival.** Justin, when a reply seems missing
or a message looks wrong. *"Did my replies reach me, and who wrote each one?"*

**What it does today (inventory).** `dashboard/origin.js`, mounted at `index.html:10594`
with the operator session (`X-Instar-Operator-Session`), **Unlock with PIN** on 403.
- Glance: Display settings / Recording status / Recent messages tiles.
- Display settings: conversation picker (agent defaults or one conversation), "Use agent defaults", four checkboxes (show details, machine name, session app, model name), **Save display settings** (`POST /telegram/origin-display`, revision-checked, 409 on conflict).
- Recording status (`GET /telegram/origins/status`, 30 s poll): enrollment complete/incomplete, prepared/held/accepted counts, freshness, outage-notice outcome.
- Recent messages (`GET /telegram/origins?scope=pool&limit=25`, falls back to local): per message machine · harness · model with evidence status, operation, state, time, display-at-preparation, attestation validity, revision link, receipt count; **Load more**; **Refresh**.

**What is wrong with it today.**
- The headline is an instruction, not a state: "Choose message details or inspect saved origins." (`origin.js:8`).
- Held replies — the thing that matters (Home found 26 expired undelivered) — appear only as an unlabeled "Held: N" inside "Recorded logical operations" (`origin.js:107`).
- Insider words as primary text: harness, logical operations, enrollment, attestation, evidence status.
- Settings are a drill-down tile, so the most common change takes three taps.

**The new design.**
- *Arrival:* The title stays **Messages to you**. After the unlock the ten newest messages stand first. The page is about the messages; whether one waits to be sent is our own work and never a headline, a count at the top or a section.
- *Layout:* (1) **Newest messages**: conversation, who wrote it (computer, app, model, or "Automatic"), when, and one word on its state only when it did not simply arrive. A tap opens the conversation; a message outside the topics has none here and opens a small sheet. **Show 10 more** goes on behind them, and also looks further back when the newest records hold fewer than ten messages. (2) **Open the message log** links to the legacy tab. (3) Settings. (4) Recording details. (5) At the very end one quiet line, only when there is something to say: messages still waiting, and apart from them messages not sent in time. It promises no repair.
- *Primary action:* reading. The settings sheet: "Show who wrote each message" master switch, then machine / app / model switches, a "For one conversation" picker with "Same as everywhere" — one Save, conflict shown as "Changed elsewhere — reload to see it".
- *Secondary:* a "Recording details" disclosure holds the parts of recording that are not ready, verbatim for support.
- *Newest messages:* `GET /telegram/origins?order=newest` with the cursor of the page before. Only this computer's own list can be read from the newest on; with `scope=pool` the server refuses the order, because the pool merges its machines from the oldest on. Edits, reactions and "is typing" are records too and get no row, and neither does what was ended on purpose before it left: a second copy, a draft handed back to its author, a message replaced by another. A record without an ending never looks as if it had arrived. The records hold no text, so the page shows none.
- *Honest states:* operator session missing → one unlock card ("Message records need your PIN") using the shared PIN sheet with adapter (b): `POST /dashboard/unlock`, the session token held in page memory only until its server expiry (15 minutes by default, `src/server/DashboardOperatorSessionStore.ts:18`), then asked again; the raw PIN is not kept; status unavailable → can't tell, held count never shown as zero; the list alone unreadable → "The messages could not be read right now", settings and log stay; a list that breaks off keeps what was read and says so.
- *Multi-machine:* one line under the list says that these are the messages recorded on this computer and that one sent from another computer can be missing. The waiting line says "from this computer".
- *Rough sketch:*
```
┌ Messages to you ────────────────┐
│ NEWEST MESSAGES                 │
│ Example garden        3 min ago │
│ Garden Mac · Claude Code      › │
│ …                               │
│ Show 10 more                    │
├─────────────────────────────────┤
│ Open the message log          ↗ │
├ Settings ───────────────────────┤
│ Footer on messages: shown     › │
│ ▸ Recording details             │
│ 1 message is still waiting …    │
└─────────────────────────────────┘
```

**Merge / split / cut.** Becomes the detail page of Home's "Can I reach you" card (which
today links to this legacy tab). Display settings also linked from the Settings page.
Nothing cut; the support fields move under "Recording details".

**Data.** Existing: `/health` (`telegramOrigin.heldForward`), `/telegram/origins/status`
(its `held[]` list, confirmed at build), `/telegram/origin-display`, `/dashboard/unlock`.
The list: `/telegram/origins?order=newest`.

**Effort and order.** M. README step 3; introduces the adapter-(b) operator session in the console.

**Open questions for the operator.** None.

---

## Permission slips (legacy tab id: `mandates`)

**Who comes here, and the one question on arrival.** Justin, when an agent asks to act
with another agent or a person needs a floor action. *"Is anything waiting for my
approval, and what have I already allowed?"*

**What it does today (inventory).** `index.html:4066`, `dashboard/mandates.js`, 30 s poll.
- Approvals waiting (`GET /authorization-requests?status=pending`): server-authored headline, agent's reason, **Approve** and **Decline** each with PIN (`POST /authorization-requests/:id/approve|deny`); requests held on another machine show "open that machine's dashboard".
- Issued mandates (`GET /mandate`): scope, active/revoked/expired, authorship verified/invalid, plain summary, existing grants, support line (id, fingerprints, scope, action slugs, author).
- **Grant a person an action** on each active slip: person (from `GET /permissions/users`, else Slack id), floor action (6), duration (15 min–24 h), PIN, **Grant** (`POST /mandate/:id/grants`, clamped to expiry).
- **Revoke** (collapsed): PIN, optional reason (`POST /mandate/:id/revoke`).
- **Advanced — author a mandate by hand**: scope, Agent A (prefilled from `/threadline/health`), Agent B fingerprint, authorities JSON, expiry, PIN, **Issue** (`POST /mandate/issue`, or `/mandate/issue-for-machine` for account-follow-me, with 502 delivery-failure handling).
- Decision audit (`GET /mandate/audit?limit=200`): chain verified/broken, table of when/decision/action/agent/reason.

**What is wrong with it today.**
- Approvals, slips, a hand-authoring form and a 200-row audit table share one long page.
- The audit table leads with `code` action slugs and short fingerprints (`mandates.js:279`).
- PIN typed per button (three PIN fields can be on screen at once), unlike pairing's once-per-page.
- "Decline" requires a PIN; that is the server's rule (`routes.ts:14171` body includes `pin`), so it stays, but nothing explains why.
- Hand-authoring needs raw fingerprints and JSON (`index.html:4086`), acknowledged as power-user in its own comment.

**The new design.**
- *Arrival:* "Echo is asking you to approve 1 thing." / "2 slips active; nothing waiting." / "No slips — every agent-to-agent action is refused until you sign one." Facts: waiting · active slips · people with grants · audit chain ("intact" / red "broken — possible tampering").
- *Layout:* (1) **Waiting for you** approval cards: the server headline large, "Echo's reason" small and secondary, Approve / Decline. (2) **Active slips** — one card each: plain summary ("Echo and PP may hand over read-only credentials and sign code reviews, until Nov 1"), who else it lets act, chevron. (3) **Ended** collapsed. (4) **Decision history** row with a count labelled by what it was counted over: "Among the latest 200 decisions: 31 allowed, 2 refused." The route returns only the newest `limit` entries — 100 by default, at most 1,000 — with no time filter or paging (`src/server/routes.ts:13727`–`:13737`), so a day's count cannot be promised from that tail. The row says "today" only when the window is demonstrably covered: the response's `total` equals the entries returned, or the oldest returned entry is older than 24 h; then it reads "31 allowed, 2 refused in the last 24 h". Otherwise it keeps the "latest N" label. The chain line ("intact" / "broken") is the server's own `chain` field, kept separate from the count.
- *Slip detail:* summary, grants as sentences, **Let a person act** (person · action · for how long → Grant), "For support" (ids, fingerprints, scope, action slugs, authorities JSON read-only), **Revoke** at the bottom in red.
- *Primary action:* Approve: one tap → PIN sheet (adapter c, asked for each approval and cleared after it) → done, card leaves with "Approved". The PIN sheet says: "Approvals need your PIN so an agent can never approve for you." One sheet replaces the three PIN fields the legacy page can show at once.
- *Secondary / destructive:* Revoke → confirm sheet naming consequences ("Ends this slip and the 1 grant it carries, now. Can't be undone.") + optional reason. Both rest on the page's sign-in (row d), and Revoke names every permission that ends. Decline → sheet with optional reason. **Advanced: write a slip by hand** stays, at the bottom of the page, behind a disclosure, with Agent A prefilled and Agent B a picker of known agents (from `/threadline/pairing/invites` `knownPeers`) with a "paste fingerprint" fallback; authorities keep the JSON template.
- *Decision history:* a list grouped by day, refusals first; each row "Refused · PP tried to sign a review outside the slip"; slug and fingerprint in the row detail.
- *Honest states:* `/mandate` fails → can't tell, no "No slips" claim; authorization requests fail → "Can't tell if anything is waiting" in amber-dashed, slips still shown; `authorshipValid:false` → red row "This slip's signature doesn't check out"; chain broken → red banner at top with "Treat as an incident"; held-on-another-machine approvals show that machine's name and a link to its console when known.
- *Multi-machine:* slips and approvals are per machine today; approvals already carry `heldOnThisMachine`/`createdOnMachine`. No pool read is invented.
- *Rough sketch:*
```
┌ Permission slips ───────────────┐
│ Echo is asking you to approve   │
│ 1 thing.                        │
│ 1 waiting · 2 active · chain ok │
├─────────────────────────────────┤
│ ▌Let Mia deploy to production   │
│ ▌for 1 hour.                    │
│ ▌Echo's reason: hotfix #2412    │
│ ▌        [Approve] [Decline]    │
├ Active ─────────────────────────┤
│ Echo + PP · reviews, read keys  │
│ until Nov 1 · 1 person        › │
│ ▸ Ended (4)                     │
│ History · 31 allowed, 2 refused›│
└─────────────────────────────────┘
```

**Merge / split / cut.** Stays in People. Its active-slip count already feeds Home's
"What I'm allowed to do" card. Approvals waiting should also count on Home's "What needs
you" when the attention item exists; no new Home field.

**Data.** Existing routes only. The allowed/refused count is computed client-side from
`/mandate/audit?limit=200` (the legacy request, `dashboard/mandates.js:332`) over the
entries returned, and labelled "Among the latest N decisions" unless the returned data
covers the last 24 h (rule above).

**Effort and order.** M. README step 5 (first of the remaining People pages); first
adapter-(c) page in production use.

**Open questions for the operator.** None.

---

## Passwords & keys (legacy tab id: `secrets`)

**Who comes here, and the one question on arrival.** Justin, after the agent says it
needs a credential, or to hand one over. *"Is the agent waiting on a password from
someone, and how do I give it one safely?"*

**What it does today (inventory).** `index.html:3639`, `loadSecrets` `:10205`,
`glance.js:1578`.
- Glance: "N secret requests are waiting", Waiting / Expired tiles from `GET /secrets/pending`; badge count.
- Each request's record: label, conversation (raw topic id), asked, expires; **Open the secure drop**, **Copy link**, **Cancel request** (`DELETE /secrets/pending/:token`).
- **Create test request** (`POST /secrets/request`, 5 min, silently copies the URL to the clipboard, `:10231`); **Refresh**.

**What is wrong with it today.**
- The only create action is a test; there is no way to make a real request from the dashboard.
- "Create test request" copies a link without telling Justin; failures use `alert()` (`index.html:10196`, `:10250`).
- The conversation is shown as a number.
- Nothing says what the agent already holds, so Justin cannot answer "do you already have my GitHub token?" (the CLAUDE.md rule is agent-retrieves-first).

**The new design.**
- *Arrival:* "The agent is waiting on 1 password." / "Nothing is waiting." Facts: waiting · expiring within 5 min · keys I hold (count of names) · synced to other machines (only when sync is on).
- *Layout:* (1) **Waiting** cards: label large ("OpenAI API key"), conversation name, "expires in 11 min" live countdown, **Open** and **Share link**. (2) **Ask someone for one** button. (3) **Keys I already hold** — names only, never values or lengths, collapsed by default, with a line "I fetch these myself; you never need to resend one listed here." (4) Expired, collapsed.
- *Primary action:* **Open** (the drop page, new tab) — the common case is Justin filling it himself on his phone. **Share link** uses the Web Share API, falling back to Copy with a visible "Copied".
- *Ask someone for one:* sheet with "What is it?" (label), optional note, which conversation should hear when it arrives (picker of conversations), valid for 15 min / 1 h → **Create link**, then the share card. The test request stays as a small "Try it with a test link" text button inside the sheet.
- *Secondary / destructive:* Cancel request in the card's "…" menu with a one-line confirm ("The link stops working").
- *Honest states:* `/secrets/pending` failure → can't tell (legacy rendered an empty glance as "No requests", `index.html:10215`); key-names source failure → that section says can't tell, requests still shown; vault `decrypt-failed` (from `/secrets/sync-status` `vault`) → red line "I can't open my saved keys on this machine — don't change anything; tell me" (per CLAUDE.md: never repair or rotate).
- *Multi-machine:* requests are per machine (in-memory store). Sync status shows mode ("receives from Mac Studio" / "sends to 2 machines") and names offline targets.
- *Rough sketch:*
```
┌ Passwords & keys ───────────────┐
│ The agent is waiting on 1       │
│ password.                       │
│ 1 waiting · 14 keys held        │
├─────────────────────────────────┤
│ ▌OpenAI API key                 │
│ ▌for "Instar 2.0" · 11 min left │
│ ▌         [Open] [Share link] … │
├─────────────────────────────────┤
│ [ + Ask someone for one ]       │
│ ▸ Keys I already hold (14)      │
│ ▸ Expired (2)                   │
└─────────────────────────────────┘
```

**Merge / split / cut.** Stays its own page in People. "Create test request" is kept,
demoted inside the create sheet.

**Data.** Existing: `/secrets/pending`, `/secrets/request`, `DELETE /secrets/pending/:token`,
`/secrets/sync-status`, key names from `GET /self-knowledge/session-context?full=1`
(names only). To verify at build whether a submitted drop leaves the pending list with no
"received, not yet collected" read; if so, show that honestly ("Once someone submits, it
moves to the agent; it doesn't stay listed here").

**Effort and order.** S. README step 5, after Permission slips.

**Open questions for the operator.** None.

---

## What I'm allowed to do (legacy tab id: `features`)

**Who comes here, and the one question on arrival.** Justin, deciding how much the agent
may do alone. *"How independent is the agent right now, and what is switched on?"*

**What it does today (inventory).** `index.html:4382`, JS `:9079–9360`.
- Autonomy card: current profile name + description, **Change** → profile selector (cautious / supervised / collaborative / autonomous, "Recommended" on supervised) → **Apply Profile** (`POST /autonomy/profile`) / Cancel; profile history (`GET /autonomy/history`).
- Feature catalogue (`GET /features`) grouped Safety & Trust / Communication / Infrastructure / Intelligence: name, one-liner, on/off switch (`POST /features/:id/transition {to}`), card → detail with full description, Data & Privacy (data implications), How to Undo, the same switch; **Refresh**.

**What is wrong with it today.**
- **The switch cannot turn most features on.** It sends only `{to:'enabled'}` (`index.html:9197`). The registry refuses an `undiscovered` → `enabled` jump (only `interested → enabled` is valid, `src/core/FeatureRegistry.ts:177`), requires a consent record for `network` and `self-governing` tiers (`:468`) — 10 of the 13 definitions in `FeatureDefinitions.ts` — and an activation challenge for `self-governing` (`:480`). The toggle errors and snaps back with a toast.
- Profile history never renders: the code reads `history.length` (`index.html:9339`) but the route returns `{ history: [...] }` (`src/server/routes.ts:31649`).
- Apply sends no reason, so history reads "User request".
- The card shows the profile name only; what it actually means (`/autonomy` `resolved`: auto-apply updates, auto-restart, trust auto-elevation) and the agent's own summary are fetched and ignored.
- Earned trust suggestions (`/autonomy/elevation/opportunities`) and the rubber-stamp signal have no face.

**The new design.**
- *Arrival:* the profile as a sentence, large: "I handle routine work on my own and ask you before important decisions." (Supervised). Facts: profile · safety checks ("2 off where they should be on", amber; hidden when all are on) · features on (n of 13) · suggestions waiting.
- *Layout:* (1) **Profile** — four-step segmented control (Cautious … Autonomous) under the sentence, each step a one-line description; below it "What that means right now": updates install themselves (yes/no), I restart after updates (yes/no), I ask before raising my own trust (yes/no) from `resolved`. (2) **Safety checks** — the one home of the guard list (from `GET /guards`, and `?scope=pool` on a multi-machine install, with a machine chip per row): checks that are off where they should be on, or on but unverified, are listed first as rows, each saying which machine and what the check protects; "all 38 others on" is collapsed below. Home's "What I'm allowed to do" card opens this page, so a deviant check is one tap from Home; Machines shows only a count that links here. A dark-but-load-bearing check on **this machine's** row offers **Accept the risk** and **Stop accepting it** (`POST`/`DELETE /guards/:key/accept-fallback`, adapter c, with the reason and owner the route requires); the confirmation names the machine ("Accept this risk on Mac Studio"). A row from another machine gets **Open on Mac Mini** (a link to that machine's console) instead: both routes write with this server's own state directory and machine id (`src/server/routes.ts:10637`, `:10646`), and the same check key exists on every machine, so a button here would change this machine's record while the operator meant the other one. No PIN or operator session is forwarded to another server. (3) **Suggestions** — only when any (see below). (4) **Features** — grouped lists, each row name + one-liner + state word and a switch. (5) **History** collapsed.
- *Turning a feature on or off is driven by the server's own state machine.* The sheet reads the feature's current state and its `validTransitions` from `GET /features/:id` (`src/server/routes.ts:40029`, `:40044`) and offers only those, in words; it never assumes a path. The graph applies to every tier (`src/core/FeatureRegistry.ts:177`): a feature not yet discovered can only become *aware*; *aware* can become *interested*, *deferred* or *declined*; only *interested* can become *enabled*; *deferred* and *declined* go back through *aware*; *enabled* can become *disabled* and *disabled* can become *enabled* again directly. So "Turn on" for a feature that is not yet interested sends the steps one at a time (`POST /features/:id/transition`, `:40069`), re-reading `validTransitions` after each, and stops with the server's reason at the first refusal. For network and self-governing tiers the last step carries a consent record built from the data implications the sheet showed, with mechanism `explicit-written` (refused without one, `src/core/FeatureRegistry.ts:468`); for self-governing, the server answers the first enable with a challenge, which the sheet presents and completes ("Confirm: let the agent act without asking for this", `:480`). Turning off is one tap with an undo toast; re-enabling a disabled feature is one step.
- *Suggestions:* earned trust opportunities (`/autonomy/elevation/opportunities`) are shown as information with **Not now** (`/autonomy/elevation/dismiss`). There is **no accept button**: `POST /autonomy/elevation/record` only records a decision event for tracking (`src/server/routes.ts:31674`) and changes no permission, so a "Yes" button would pretend to grant something. The suggestion instead says how to act on it today ("To allow this, move the profile to Collaborative, or tell me in chat"). An accept button arrives only with a real apply route.
- *Profile change:* tapping a step opens a confirm sheet listing what changes ("Updates will install without asking. You'll get a summary instead of approvals."), an optional "why" line (sent as `reason`), **Switch**.
- *Rubber stamp:* when the tracker reports approve-without-reading, one muted line in Suggestions: "You've approved 19 of the last 20 within a minute. If that's on purpose, I can stop asking for these." with Dismiss (`/autonomy/elevation/dismiss-rubber-stamp`).
- *Honest states:* `/autonomy` 404 → "Autonomy isn't set up on this agent" (legacy silently pretended `supervised`, `index.html:9099`); `/features` 501/failure → can't tell; a transition refused → the server's reason in plain words beside the row, switch shows real state; elevation 404 → section hidden with no claim.
- *Multi-machine:* profile and features are per machine; the page names the machine in its header when the pool has more than one.
- *Rough sketch:*
```
┌ What I'm allowed to do ─────────┐
│ I handle routine work on my own │
│ and ask you before important    │
│ decisions.                      │
│ [Caut][Super●][Collab][Auton]   │
│ updates self-install · yes      │
│ restart after update · yes      │
├ Safety checks · 2 need a look ──┤
│ ▲ Watchdog off · Mac Mini     › │
│   [Open on Mac Mini ↗]          │
│ ▲ Reaper unverified · Studio  › │
│   36 others on                ▾ │
├ Suggestion ─────────────────────┤
│ ▌You approved my last 12 config │
│ ▌changes without edits.         │
│ ▌              [Not now]        │
├ Features · 6 of 13 on ──────────┤
│ Telegram replies   On      (●)  │
│ Slack              Not tried( ) │
│ ▸ History                       │
└─────────────────────────────────┘
```

**Merge / split / cut.** Renamed from Features. Home's "What I'm allowed to do" card
links here instead of Machines, and the guard list lives here (Machines links to it with a
count). Mandates are not merged in: they are agent-to-agent grants, reached from People.

**Data.** Existing: `/autonomy`, `/autonomy/profile`, `/autonomy/history`,
`/autonomy/elevation/opportunities`, `/autonomy/elevation/record`,
`/autonomy/elevation/dismiss`, `/autonomy/elevation/dismiss-rubber-stamp`, `/features`,
`/features/:id`, `/features/:id/transition`, `/guards` (and `?scope=pool`),
`/guards/:key/accept-fallback`. None new. No accept action for suggestions until an apply
route exists (see above).

**Tests that must pass before the tile switches.** Through the real routes: one fresh
local-tier feature from undiscovered to enabled; one fresh network-tier feature, which
must carry the consent record; one self-governing feature through its activation
challenge; and one disabled feature re-enabled directly.

**Effort and order.** M. README step 4 (it repairs a broken write path).

**Open questions for the operator.** None.

---

**Outside services (`docs/specs/recommended-services.md`, added after this plan).** A read-only section on this page listing each recommended outside service from `GET /recommended-services`: what you get, what leaves the machine, cost, account, and the backup with its honest status. No controls until the setup recipes ship.

## What I've learned about you (legacy tab id: `preferences-learning`)

**Who comes here, and the one question on arrival.** Justin, when he notices the agent
doing (or not doing) something he asked for before. *"What has it picked up about me,
and is any of it wrong?"*

**What it does today (inventory).** `index.html:4132`, `dashboard/preferences-learning.js`,
polled, all read-only.
- Headline: N preferences / none yet / stale ("Can't refresh right now").
- Preferences (`GET /preferences/session-context`): the injected block split into lines.
- Recent corrections (`GET /corrections?limit=20`): scrubbed summary, kind, status, times seen, first noticed.
- Class reviews (`GET /class-reviews?limit=20`): verdicts and outcomes.
- Claim Verification observations (`GET /completion-claim/audit?limit=20`).
- Friendly 503 "not turned on" state.

**What is wrong with it today.**
- No way to correct or remove a wrong preference — the research's "a standing decision you can watch being recorded is one you can correct before it hardens" (synthesis #4) has no lever. (Adding one is not small; see Data.)
- Preferences are parsed back out of a formatted text block (`preferences-learning.js:161`), losing when each was learned, how often it was seen, and its confidence.
- Two of four sections are developer audit (class review lifecycle, claim-verification observer) on a page meant for the operator.

**The new design.**
- *Arrival:* "I've picked up 7 things about how you like to work." / "Nothing yet — correct me the same way twice and it shows up here." Facts: preferences · new this week · corrections being watched · conflicts between machines (only when any).
- *Layout:* (1) **How you like things** — each preference as a quoted sentence ("Lead with the short answer"), under it "learned Oct 12 · seen 4 times". Tap → sheet: the sentence, where it came from (linked corrections), when it was learned, how often it was seen. Read only in this build. (2) **Two machines disagree** — only when `/state/conflicts` has preference conflicts: an advisory line per conflict ("Mac Mini and Mac Studio learned different versions of this; I use both as hints until it is settled"), with which machines and when. No **Keep this one** button in this build: the conflict ledger holds each version's machine and clock stamp, not the preference text (`src/core/ConflictStore.ts:46`–`:49`), and `POST /state/resolve-conflict` only marks the conflict resolved (`src/server/routes.ts:22452`; `src/core/ConflictStore.ts:220`–`:249`), leaving it to the caller to write the chosen preference, which that route never does. A button would close the warning without the choice taking effect. Showing both texts, applying the winner, replicating it and recording that the operator chose it belong to the later preference-write change. (3) **Things I'm still watching** — corrections not yet a preference, plain status ("Seen twice, waiting for a third day"). (4) A quiet line: "To change one, tell me in chat." No edit, forget or "tell me directly" controls in this build.
- *Primary action:* reading. Learned preferences stay advisory, as today; none is presented as something the operator said.
- *Your own words behind a correction:* a tap on a correction opens its sheet, and the sheet reads that one record. Under "Your words" stand the exact messages, newest first, each with its date; the agent's sentence stays under "What I noticed". Nothing is read before the tap or saved on the device. Without the page's sign-in there is a button "Show my words". A record without message numbers says "Saved without your exact words.", a message that cannot be shown says "Not available", and a record of another machine "Not available on this machine."
- *Honest states:* 503 → "Learning from corrections is off on this agent" (no fake empty list); preferences read fails → can't tell, corrections still shown; stale → last good list with age; a replicated preference from another machine is marked "learned on Mac Mini".
- *Multi-machine:* preferences union across machines when replication is on (`scope: mesh` in the session-context response); rows from other machines say so; forgetting propagates as a tombstone.
- *Rough sketch:*
```
┌ What I've learned about you ────┐
│ I've picked up 7 things about   │
│ how you like to work.           │
│ 7 kept · 2 new this week        │
├ How you like things ────────────┤
│ "Lead with the short answer."   │
│  Oct 12 · seen 4 times        › │
│ "No approvals to you at night." │
│  Oct 3 · seen 6 times · Mini  › │
├ Still watching (3) ─────────────┤
│ Plainer wording — seen twice  › │
│ To change one, tell me in chat. │
└─────────────────────────────────┘
```

**What I've learned to do (added by the Skill Learning Sentinel, `../skill-learning-sentinel.md` §3.10).**
A section on this page, "What I've learned to do": proposals first — each card shows the plain
description and the operator's own triggering paraphrases as text (`textContent`, never markdown
→ HTML: drafter output can carry copied HTML) with **Agree** and **Disagree** (reason select:
"Not something I do", "Wrong steps", "I already have a skill for this", "Other"; the tag goes in
the request) — then one plain line per learned skill ("N runs accepted, M corrected, K unknown"),
then the measured cost line (`llmSpendCentsToday`, never estimated). A proposal still without a
verdict leads the page (first screen) and is registered in `needs-model.js` as
`skill-learning-proposals`, so Home counts it. Honest states: 503 → "Not switched on here.";
nothing → "Nothing learned yet."; a failed read → can't tell, the rest of the page still renders.
Writes: `POST /skills/learned/proposals/:name/{agree,disagree}`, bearer + operator PIN in that one
request (adapter c, as Permission slips); the server forwards a tap to the lease holder when this
machine is not it. Read: `GET /skills/learned` (this machine).

**Merge / split / cut.** Renamed. Class reviews (`GET /class-reviews?limit=20`) and Claim
Verification observations (`GET /completion-claim/audit?limit=20`,
`dashboard/preferences-learning.js:333`–`:334`) move to *How I'm doing inside* as its own
section, **Checks on my own claims** (`under-the-hood.md`); until that section ships, the
legacy tab keeps them, linked from the hood tile. Nothing is deleted.

**Data.** Existing: `/preferences/session-context`, `/corrections`, `/state/conflicts`
(read only; `/state/resolve-conflict` is not called in this build, see above). **New for
this build, one read:**
- `GET /preferences` → `{ entries: [{ dedupeKey, learning, recordedAt, confidence, dedupeCount, origin? }] }` (the structured `PreferenceEntry`, `src/core/PreferencesManager.ts:40`; `violationPattern` omitted). Read only; it replaces parsing the formatted text block.

**Later, a separate backend change (not a small route wrapper).** Editing, forgetting and
"tell me directly" need real persistence and identity work, specified and tested on their
own before any button ships:
- *Who said it.* A preference must not be attributed to the operator, or ranked above
  learned ones, on the bearer token alone: agent sessions hold the same bearer (the server
  says so itself, `src/server/routes.ts:35818`–`:35821`), so a bearer-only "operator"
  write could be made by an agent. Attribution needs server-verified operator proof (for
  example the operator session, adapter b). Today the only provenance is
  `'correction-loop'` (`src/core/PreferencesManager.ts:37`).
- *Deleting.* The manager's replication seam is put-only with no delete path
  (`src/core/PreferencesManager.ts:184`–`:192`), so "forget" needs a delete and a
  replicated tombstone designed in.
- *Other machines.* The replicated store coerces every provenance back to
  `'correction-loop'` (`src/core/PreferencesReplicatedStore.ts:149`–`:153`), so a new
  provenance would be lost on other machines; and the session-context read can take the
  union of machines' copies (`src/server/routes.ts:28098`), so "forget" must be shown to
  remove every machine's copy and not return through that union.
- *Settling a conflict between machines.* "Keep this one" needs the two versions' texts (re-derived from the union reader), a write of the chosen one as a normal replicated record, and operator attribution; the existing resolve route records only the decision.
- *Concurrent edits and re-learning.* What happens when two machines edit the same
  preference, and whether a forgotten preference may be learned again from new
  corrections, must be decided before "I'll stop loading this" can be promised.

**Effort and order.** S/M for the structured read (README step 5). The editing backend is
L and later.

**Open questions for the operator.** When the editing change is built: should a preference
you state yourself, once proven to be from you, rank above learned ones? (Recommended: yes,
only with that proof.)

---

## Files (legacy tab id: `files`)

**Who comes here, and the one question on arrival.** Justin, opening a link the agent
sent ("see CLAUDE.md") or fixing a line from his phone. *"Show me this file — and let me
change it safely."*

**What it does today (inventory).** `index.html:3228`, JS `:7353–7970`.
- Tree from `GET /api/files/list` (lazy per folder), file icons, expand/collapse.
- Open (`GET /api/files/read`): breadcrumbs (tapping a folder crumb expands it), Editable/Read-only badge, markdown rendered (marked + DOMPurify), code highlighted under 200 KB / 2,000 lines, binary placeholder with size.
- **Edit** → textarea editor with **Save** (`POST /api/files/save`, `expectedModified`), **Cancel**, ⌘S, Esc, unsaved-changes confirm on leave, iOS keyboard padding via `visualViewport`.
- **Copy** (rendered or editor text).
- Conflict dialog on 409: **Overwrite** / **Reload** / **Cancel**.
- 401 during save stashes the edit in `sessionStorage` and restores it after re-auth (<10 min).
- Deep links `?tab=files&path=…`; back button on phone.

**What is wrong with it today.**
- No way to find a file except walking folders. Lists stop at 500 entries: a nested folder's answer already says so (`truncated` and `totalEntries`, `src/server/fileRoutes.ts:648`–`:650`), but the project-root answer cuts at 500 with no flag (`:550`, `:561`), and the legacy client shows neither.
- The editor is a bare textarea with tiny toolbar buttons; on a phone, Save sits at the top while the keyboard covers the bottom half.
- No review before save; Overwrite on conflict discards the other change blind.
- Download (`/api/files/download`) and copy-link (`/api/files/link`) routes exist with no button; a binary file is a dead end.
- Folder access settings (`PATCH /api/files/config`) have no face.
- Uses `confirm()` dialogs.

**The new design.**
- *Arrival:* a **search field** at the top ("Find a file"), then **Recent** (last 8 opened, per viewer in `localStorage`), **Pinned** (the agent's key files: CLAUDE.md, AGENT.md, MEMORY.md when present), then **Browse** folders. Headline only when something is wrong ("Can't read the file list").
- *Viewer (full screen on phone):* sticky header with back, file name, folder path as one muted line (tap → that folder), and a "…" menu (Copy text, Copy link, Download, Open in new tab). Markdown rendered with a **Rendered / Source** toggle; code with line numbers and wrap toggle; large files open as source without highlighting and say so; read-only shows a lock and why ("Hooks and scripts are never editable here").
- *Editing (MVP, deliberately simple):* **Edit** is a floating button bottom-right (thumb reach). The editor is full height, monospace 16 px (so iOS does not zoom), line-wrapped, no autocorrect/autocapitalize. **Save** and **Cancel** sit in a sticky header at the top, which stays visible while iOS scrolls the page; no keyboard-tracking bar. "Unsaved" shows beside Save. ⌘S and Esc on desktop. No diff engine in this build.
- *Conflict (on a 409):* "This file changed since you opened it (changed 10:42; you opened it at 10:31)." Two choices: **Reload theirs** and **Overwrite with mine**. Before either, your text is kept (the existing session-storage stash) and a **Copy my version** button is offered, so neither choice loses it.
- *Session expiry:* the existing stash-and-restore is kept and made visible ("Your unsaved edit was kept — sign in to save it").
- *Desktop:* tree left (280 px), viewer right; search above the tree.
- *Folder access:* a "Which folders can be browsed and edited" row at the bottom of Browse opens a sheet listing allowed paths with add/remove (`PATCH /api/files/config`, `X-Instar-Request: 1`); never-editable and never-served paths are listed as fixed, with the reason.
- *Honest states:* list failure → can't tell with retry, recent and pinned still usable; folder truncated → "Showing the first 500 — search to find the rest"; file too large → size and Download; binary → size, type, Download, and a preview for images; refused key-material path → "This file is never shown, by design".
- *Multi-machine:* files are this machine's disk; the header names the machine when the pool has more than one. No cross-machine browse.
- *Rough sketch:*
```
┌ Files ──────────────────────────┐   ┌ ‹ CLAUDE.md    [Cancel][Save]┐
│ ⌕ Find a file                   │   │ Unsaved · .claude/          │
├ Recent ─────────────────────────┤   │ ## Telegram Relay           │
│ CLAUDE.md          .claude/   › │   │ Every message you receive…  │
│ LIVE-PATH-PLAN.md  docs/      › │   │ |                           │
├ Pinned ─────────────────────────┤   │                             │
│ AGENT.md · MEMORY.md            │   ├─────────────────────────────┤
├ Browse ─────────────────────────┤   │ (keyboard)                  │
│ ▸ .claude   ▸ .instar   ▸ docs  │   │                             │
│ Folders you can browse        › │   │                             │
└─────────────────────────────────┘   └─────────────────────────────┘
```

**Merge / split / cut.** Stays in Settings as Files. Nothing cut; `confirm()` dialogs
replaced by sheets.

**Data.** Existing: `/api/files/{list,read,save,config,download,link}`. **New, smallest:**
`GET /api/files/search?q=` (name match, capped, returns `truncated`), and the same
`truncated` and `totalEntries` fields on the project-root branch of `/api/files/list` that
nested folders already return (`src/server/fileRoutes.ts:648`); the native page shows them
for both. Search must apply the same path rules
the other file routes do, not just a name scan of allowed paths: every candidate goes
through the existing checks (`checkRelativePathAllowed` and `validatePath`,
`src/server/fileRoutes.ts:246`; the never-served list re-checked after resolving symlinks,
`:88`, `:152`, `:261`; the per-entry check used by the folder list, `:390`), so a symlink or
a never-served file never appears in results. The deep-link `?path=` keeps working through
the switch's URL adapter.

**Effort and order.** M. README step 5 (last of the remaining pages). Later upgrade, only if
use shows a need: a review-before-save diff and a side-by-side conflict view.

**Open questions for the operator.** None.
