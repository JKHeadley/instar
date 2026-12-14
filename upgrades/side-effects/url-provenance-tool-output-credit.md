# Side-Effects Review — the link check credits a link found in this session's tool output

**Version / slug:** `url-provenance-tool-output-credit`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the outbound URL_PROVENANCE check refused a true link that the sending session had read from a project record and fetched (HTTP 200) in the same session, twice on 13 Dec 2026, so the link was dropped from a request to the owner; the check states its test as "appeared in actual tool output in THIS session" but could not see the session — surface: the grounding hook (both copies) and the convergence check's URL section

## Summary of the change

- `src/templates/hooks/grounding-before-messaging.sh` and the copy that `PostUpdateMigrator` installs (`getGroundingBeforeMessaging`) read the hook event from stdin once, take its `transcript_path`, and pass it to the check as `CONVERGENCE_TRANSCRIPT_PATH`. The installed copy already read stdin for Codex. It now reads it into one variable used for both purposes.
- `src/templates/scripts/convergence-check.sh`, section 6: unfamiliar links are collected first. If a readable transcript path is given, one python pass reads at most the last 64 MB of the transcript. A candidate is credited only when all of these hold:
  - the link appears whole in a `tool_result` whose own `tool_use` is in that window, matched by a non-empty string id on both sides;
  - that tool call carries a non-empty tool name and is not a model-written report (`Agent`, `Task`, `SendMessage`);
  - the result is not marked `is_error`;
  - no block of the result carries a URL_PROVENANCE refusal.
  Only a trailing full stop, comma or backtick is treated as sentence or Markdown punctuation, and the same rule applies on both sides. Any other ending, such as `!`, is kept on both sides, so a link never credits a different link that differs only by it. Any read or processing failure ends the pass without its completion marker, and every candidate is then reported. Anything not credited is reported exactly as before.
- New test `tests/unit/convergence-check-url-tool-output-credit.test.ts`.

## Decision-point inventory

- URL_PROVENANCE in the outbound convergence check: an existing block point. This change lets it credit one more kind of evidence. Its refusal text and every other check are unchanged.

## 1. Over-block

Less over-block than before. A link the owner typed to the agent (a user message, not a tool result) is still flagged, as it was. That is the existing behaviour, not a new refusal.

## 2. Under-block

- A link that a tool printed successfully is credited even if the agent made up the tool's input: for example `echo` of an invented address. That takes a deliberate extra step, while the check targets confabulated links, which come from model text. A failed lookup of a guessed link (`is_error`) is not credited.
- Pinned by tests as NOT credited:
  - a link only in the agent's own text;
  - a helper-agent or cross-session report;
  - a refusal quoting the link back, including when the marker and the link are in separate blocks;
  - a failed tool result;
  - a result with no matching tool call in the window;
  - the start of a longer link, or a link that differs only by a trailing `!` in either direction;
  - a tool call or result with a missing or empty id, and a tool call with no name;
  - a scan that fails after an apparent match.

- This checks provenance only: a credited link came from tool output, which says nothing about whether its destination is safe.

## 3. Level-of-abstraction fit

Right layer. The check already states the tool-output test. The hook is the only place that receives the transcript path from Claude Code, so it passes it on. No new gate.

## 4. Signal vs authority compliance

No new authority. The check keeps its existing block. The change only adds a deterministic exact-match credit for evidence the rule already names. It fails closed: the candidate list is replaced only when the python pass prints its completion marker. If python is missing or crashes, every candidate is still reported (pinned by test).

## 4b. Judgment-point check

URL_PROVENANCE stays an invariant host-and-evidence check. The new evidence is an exact string match against tool output, which needs no judgment.

## 5. Interactions

- `convergence-check-url-resolves.test.ts`: still network-free. The credit pass reads one local file and opens no socket.
- `grounding-hook-block-stderr.test.ts`: unchanged behaviour with no stdin (Node closes stdin, so the event is empty).
- The 6b Claude-artifact link check and the operator-reachable-links check run on the message as before. A credited link on those hosts is still caught by them.
- Codex: its hook event may carry a `transcript_path` in a different format. No `tool_result` rows match, so nothing is credited and behaviour is unchanged.

## 6. External surfaces

Agents see fewer false refusals on true links. People see links kept in requests. Nothing new is sent anywhere. Cost: one local file read, only when a message has an unfamiliar link. It filters lines by substring before parsing, and reads at most 64 MB.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by nature. The check reads the transcript of the session sending the message, on that session's machine, at send time. Nothing is stored or replicated.

**Status surfaces:** none changed.

## 8. Rollback cost

One revert. The hook file is always overwritten on update, so a revert ships with the next update and needs no migration or state repair.

## Conclusion

A correction that makes the check do what its own message says, with tests on both sides of every boundary, no network, and a fail-closed credit pass.

## Seen before

Searched: link check side-effects records (url-check, url-provenance, convergence-check own-tunnel) | the check's section 6 code on main (2026-12-13)
Found: 2026-12-11, url-check-honours-resolve (accepted a link that opens); 2026-12-12, url-check-network-free (removed that network step for security); 2026-05-29, convergence-check-own-tunnel-url and the sibling-node trust record (host-list widening)
Differs: credits the evidence the rule names (the exact link in this session's tool output) with no network and no new host on the list. It does not reopen the 12 Dec security decision.

## Second-pass review

**Identity hold, 13 Dec 2026 15:22 PT, all fixed in this tree.** Identity ran the credit parser offline against synthetic transcripts and found four ways it credited a link that had no real source:
- a failed tool result quoting the link (`is_error`);
- a refusal split across two blocks;
- a result with no matching tool call;
- a link ending in `!` in tool output crediting the shorter link.
They also found that a scan failure kept partial credit and still printed the completion marker. Each case is now refused, and each has a regression test, including a control where the longer link with a real parent call is credited and a failed scan after an apparent match.


**Identity second hold, 13 Dec 2026 15:24 PT, fixed in this tree.** Two more gaps:
- the message-side link `/item!` was credited by `/item` in tool output, because the message side stripped `!`;
- a tool call and a result that both lacked ids matched each other through a missing value, and a tool call with no name was eligible.
Punctuation is now one symmetric rule (full stop, comma, backtick). Ids must be non-empty strings on both sides, and the tool name must be non-empty. Each case has a regression test.

**Reviewer:** Identity and Security Levels, an independent session that wrote none of this change, 13 Dec 2026 15:26 PT: CONCUR on the tree that is this change's code for offline tool-output provenance. They ran the exact shell credit block on 13 synthetic cases: both exact controls earned credit, and all 11 negatives were refused, including both exclamation-mark mismatches, missing and empty ids, unnamed tools and a fatal scan after a match. Limits they asked to keep explicit: trailing full stops, commas and backticks are treated as punctuation; tool output can echo text the agent supplied; and this checks provenance only, so it cannot establish that a destination is safe. Solo screen 1029 GREEN (13 Dec 2026 15:46:19 PT, receipt tree d48312d6): unit 17519/17522 (3 pending), integration 163/163, e2e 97/97, none failed.

## Evidence pointers

- Reported by One Decision Card on 13 Dec 2026 at 15:15 PT, from the Chief's report of 15:15:23 PT; One Decision Card agreed the plan at 15:16 PT, with the prefix-boundary test added at its request.
- Hand runs on the Studio (no vitest): ten check cases and both hook copies end to end, including a crashing python (fail closed) and the Codex stdin-only shape.
