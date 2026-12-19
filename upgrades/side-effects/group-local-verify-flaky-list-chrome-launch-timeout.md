# Side-Effects Review — Group: the reviewed unsteady list's first seven entries

**Version / slug:** `group-local-verify-flaky-list-chrome-launch-timeout`

**Change class:** correction — corrects: observed: on 18 Dec 2026 the reviewed flaky list on main had 0 entries, so a change's run could rescue a recorded unsteady test only with main evidence for the exact test name (#4759's run at 02:39 UTC was refused noMainEvidenceForTest and cost a full run) — surface: Local Verify reviewed flaky list (tests/flaky-list.json)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Seven entries in tests/flaky-list.json for the real-Chrome tests in chrome-cdp-relogin-browser, each only for the recorded first error line "Error: chrome-launch-timeout", expiring 1 January 2027 | local-verify-flaky-list-chrome-launch-timeout.md | screened on the Mini on main 5ac5911d (focused route); the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 5ac5911d (release v1.3.2240), the commit's only parent; tests/flaky-list.json is byte-identical there and on later mains (blob cea558d7).
- **Before READY:** the Mini focused route runs the change once, with no retry. These records change no code or test file.

## Self-action
unbounded-self-action: none; none added: data only. The existing rescue already bounds what an entry allows (three solo reruns of one file for one recorded error line, until the entry expires); this change adds no code.

## Signal vs authority
No authority added beyond the reviewed entries themselves: any other error, or a change to the browser code or the browser test lane, still fails as before.

## Multi-machine posture
Not a verifier change: a tests/ data file read from trusted main at run time, outside verifier hashing (confirmed by Scaling). No paired install.

## Rollback cost
Revert the commit, or let the entries expire on 1 January 2027. Nothing else is stored.

## Seen before

- **Searched:** upgrades/side-effects for flaky list and flaky retry reviews
- **Found:** 2026-12-13 (flaky-list-rescue), which built the list and its rescue and shipped it with no entries
- **Differs:** that change built the rescue; this one gives it its first data

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. CONCUR 94aa985e on the diff and list.
