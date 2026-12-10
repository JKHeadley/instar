# Side-Effects Review — a failed merge hold says which gh step failed and why

**Version / slug:** `green-pr-hold-failure-detail`
**Date:** `2026-12-07`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

- `applyHoldMarker` (`src/monitoring/greenPrAutomergeWiring.ts`) still resolves `true` when the `[HOLD: …]` title lands. On failure it now resolves a `HoldMarkerFailure` instead of `false`, naming the step:
  - `read-title`: `gh pr view` exited non-zero;
  - `parse-title`: its output was not JSON (only the byte count is reported);
  - `edit-title`: the REST PATCH exited non-zero.

  The failure carries gh's error from `sanitizeGhFailure`: stderr (or stdout when stderr is empty), with token-shaped values (`gh[pousr]_…`, `github_pat_…`, Bearer/Basic values of 8+ characters, values of 20+ characters after the word "token", `*token`/authorization/password/secret/cookie assignments, credentials in a URL) replaced by `[redacted]`, whitespace collapsed, at most 140 characters, prefixed by the exit code.
- `GreenPrAutoMerger.applyHold` still returns 502 and refuses for any result other than `true`. The detail is now `gh failed to apply the hold marker (<step>: <detail>)`. A plain `false`, as the test fakes return, keeps the old text.

Why: the Studio's installed hold route failed twice on 7 Dec 2026 with only "gh failed to apply the hold marker". Throughput reproduced it on draft #3956 (receipt `.instar/state/handoffs/studio-merge-hold-test-3956-20261207.log`). Nothing on the PR changed, and the generic text hid whether the read, the parse or the edit failed, and what GitHub said. The Chief asked for the cause by 15:00.

## Decision-point inventory

No decision changes: every non-`true` result refuses with 502, exactly as before. Only the explanation is new.

## 1. Over-block
None.

## 2. Under-block
None: the hold stays fail-closed. A `HoldMarkerFailure` object is truthy, so the check is `applied !== true`, not `!applied`. That keeps a failure object from being read as success.

## 3. Level-of-abstraction fit
The wiring layer owns the gh calls, so it owns the step and the error text; the route layer only formats it.

## 4. Signal vs authority compliance
No authority change.

## 5. Interactions
- **Who sees the detail:** only HTTP response bodies:
  - the conversational /hold route's JSON;
  - the Local Verify queue hold's `mergeHoldDetail`, which cuts the whole detail at 200 characters (the 140-character cap keeps gh's text inside that).

  `GithubOwnerApproval` also calls `applyHold`, but reads only `.ok`. No audit record, attention item or message carries the detail. gh errors can echo request details, so the sanitizer redacts token-shaped text in case they do.
- **Callers:** `applyHoldMarker` has one consumer (`applyHold`). The other implementations (test fakes) return booleans and still type-check.

## 6. Rollback
Revert the commit. No state or config change.

## Second-pass review

**Reviewer:** Pipeline Strategy's independent Codex carrier reviewer (carrier_review), 2026-12-07 15:45 PT. Verdict: CONCUR on tree 164428e63c89ba7b013a902ce6dde6e20346ba24 (3c2c5c93 plus interdiff fe1c782f), source only. Also concurring on the same production source, my own fresh independent general-purpose subagent (Claude Opus 5.5) in round 10, read-only. The rounds and findings are below; the design that converged returns only locally written labels.

**First round** (independent general-purpose subagent, on 3c2c5c93): concurred with nits. Its findings:
- Fail-closed holds: `applied !== true` is the only consumer check.
- The types are compatible, and the tests match the code.

Nits taken:
- Credentials in a URL, `GH_TOKEN=`/`GITHUB_TOKEN:` and `cookie` are now redacted.
- The bearer/token/basic rule now needs a 20-character value, so phrases like "token required" survive.
- Mini screen (7 Dec 12:39, receipt bc53cae9975b4e31) caught a 16-character `Bearer` value surviving that 20-character rule. Fixed in the code, not the test: a Bearer/Basic value is redacted from 8 characters; only the word "token" keeps the 20-character minimum, so "token required" and "basic auth required" still read as written (new tests for both directions).
- The text is capped at 140 characters, so the Local Verify path's 200-character cut keeps it whole.
- The caller list is corrected, and the claim "gh does not print the token" is reworded.

Tests were added for the URL, environment-variable and cookie cases, and for an ordinary phrase.

**Carrier review (Pipeline Strategy's independent reviewer, 7 Dec 2026, on head 3c2c5c93): did not concur.** The sensitive-key rule masked only the first whitespace-delimited value, so `cookie: s=abc; t=def` let `t=def` through. Fixed: a sensitive key (`cookie`, `set-cookie`, `authorization`, `proxy-authorization`, any `*token`, `password`, `passwd`, `secret`, `api-key`), optionally quoted as in JSON, followed by `:` or `=`, now loses everything to the end of its line, before whitespace is collapsed. Text on other lines survives, so the diagnostic still says what happened. A new test covers several cookie values, a Set-Cookie header, a two-word Basic value, a two-word password, and a JSON body. This fixed version goes back for a fresh independent review before it rides a bundle.

**Fresh independent review of that fix (general-purpose subagent, Claude Opus 5.5, 7 Dec 2026): did not concur.** Still leaking: a prefixed `secret` or `key` (`client_secret`, `private_key`), a JSON value on the line after its key, a plural `tokens`, a URL query string (`?code=…&client_secret=…`), and an `@` inside a URL password. Fixed: every sensitive key may carry a prefix and a plural `s` (`*token(s)`, `*secret(s)`, `*password`, `*passwd`, `*api-key(s)`, `*private-key(s)`, `*credential(s)`, as well as `cookie`, `set-cookie` and `authorization`). When nothing but whitespace follows the separator, the next line is masked too. A URL keeps its path but loses its query string. URL credentials are masked up to the last `@`. Each failing input is now a regression case, and ordinary GitHub errors (`HTTP 404: Not Found (…)`, `GraphQL: Could not resolve…`, `Secret scanning blocked the push`) keep their wording.

**Round 2 of that review: did not concur.** New shapes kept appearing: JSON escaped inside JSON, multi-line arrays, a blank line between key and value, short `--token` flags, and `)` inside a query string. Each round of pattern fixes found more, so the design changed, as the carrier reviewer first suggested (controlled output rather than an ever-longer pattern list).
- Only the FIRST non-empty line of gh's output is used. gh prints its errors on one line, and a credential on a later line never reaches the caller.
- A first line carrying structured data (`{ } [ ] " ' \``, or a backslash) is withheld whole, as "output withheld (structured data on its first line)".
- On a plain line, the earlier rules still apply. Credential flags (`--token X`, a value never starting with `-`) are added.
- A backstop withholds the line if any 32-character-or-longer token-shaped run, or `sk-ant-`, remains after redaction.
The diagnostic stays useful for every ordinary gh error (`HTTP 401: Bad credentials (…)`, `HTTP 404: Not Found (…)`, `GraphQL: Could not resolve …`). Tests cover every input both review rounds named, the withheld forms, and the ordinary errors.

**Round 3: did not concur.** Two blockers, both fixed.
- The token-shape backstop ran after the 140-character cut, so a secret straddling the cut could ship in part. It now runs on each whole line before any cut.
- `/` was in the backstop's class, so ordinary API paths and commit SHAs were withheld. `/` is gone from the class, and a 40-hex SHA is exempt.

Also taken:
- A warning or hint line before the real error is skipped, and up to two plain lines are kept. A second line that is not plain is left out; a non-plain first line withholds the output.
- `auth`, `pass` and `pat` were added as keys and flags.
- Curly quotes now count as structured data.
Each round-3 input is a regression case.

**Round 4: did not concur.** Three fixes:
- When a line's sensitive key was masked, the next line is no longer kept, so a value that sits on line 2 ("password:" then "hunter22") never ships.
- A 40-hex value is treated as a commit only right after "sha", "commit" or "head". Anywhere else it may be a classic token, and it withholds the line.
- `/` is back in the backstop's class, so a base64 secret with slashes is caught. Inside a URL, the path segments are checked one by one instead, and ordinary GitHub paths stay readable.
Each input is a regression case.

**Round 5: did not concur.** Two fixes:
- A skipped warning or hint line that names a sensitive key now drops the line after it, so a value placed on the next line cannot become the first kept line.
- A URL whose host is not github.com or a subdomain loses its path. gh prints GitHub URLs, and a webhook carries its secret in the path. The reviewer accepted, as low risk, the "head/commit/sha + 40-hex" phrase exemption that ordinary merge errors need.
Both inputs are regression cases.

**Round 6: did not concur.** A skip of one line could be used up by a second warning, and a value spread over several lines could still be reached. Fix: a warning or hint line that names a sensitive key now stops reading, as a masked key on a kept line does, and whatever was kept before it is returned. GitHub URLs with a port keep their path. The reviewer confirmed the host test resists look-alike hosts, userinfo tricks, ports and case. Both inputs are regression cases.

**Round 7: CONCURRED** (same reviewer, 7 Dec 2026). The read loop, host test and ordinary errors were all rechecked. Accepted trade: a credential key on a warning line withholds everything after it, the real error included.

**Known gaps, accepted as residual risk:**
- A URL with no scheme (`//host/path/SHORTSECRET`) passes unchanged; gh does not print URLs in that form.
- A short secret with no recognisable key name, and under 32 characters, passes unchanged.
- A 40-hex value written right after "sha", "commit" or "head" passes, because ordinary merge errors print commit SHAs that way.

**Carrier review (Pipeline Strategy's independent Codex reviewer) on tree a18082ee: withheld.** Two findings:
- A recognized credential flag separated from its short value by a tab or several spaces still leaked.
- Contractions and quoted resource names withheld whole, ordinary diagnostics.
It recommended returning controlled fields only. **Adopted, replacing the whole pattern design:** `sanitizeGhFailure` never repeats gh's output. It returns the exit code and, when gh printed one, GitHub's status in a recognized form, `HTTP <3 digits>: <reason>` or `GraphQL: <message>`, with any trailing `(https://…)` URL dropped. The text is kept only when it is at most 100 characters of letters, digits, spaces and `. , ' ( ) -`, with every word at most 20 characters and no word mixing letters and digits. Otherwise the label alone is returned ("HTTP 401 (message not shown)"). Any other output gives "exit N (gh output not shown)".
Every leak input from all eight review rounds, the carrier reviewer's included, is a regression test. None of them can reach the detail, because unrecognized text is never returned. The only residual is a GitHub status message made only of ordinary short words, which is GitHub's own text.

**Own reviewer on the controlled-fields design: did not concur, one leak.** The safe-text check split words on `-`, so a hyphenated token (a Slack `xoxb-…` shape) passed as short pieces. Words now split only on spaces and `. , ( )`, so a hyphenated run is one word against the 20-character limit. A number longer than 4 digits (a one-time code) is no longer repeated. gh api's own form, `gh: Not Found (HTTP 404)`, is now recognized, so it no longer gives "gh output not shown". All three are regression cases.

**Carrier review of b3e83b8f: withheld.** Two findings:
- Filtered GitHub text can still carry a short private value.
- `applyHold`'s outer catch returned up to 200 characters of an exception message.
Pipeline's recommendation is adopted in full. **No text from gh is returned at all.** The detail is written locally:
- the exit code;
- `HTTP NNN` with a fixed label for known statuses ("bad credentials", "not found", "GitHub server error" and so on);
- or `GraphQL error (<category>)`, where the category comes from a fixed list chosen by a phrase match ("not mergeable", "not found", "not permitted", "rate limited", "other");
- otherwise "gh output not shown".
The exception path now returns a fixed "unexpected error while applying the hold (see the server log)". The tests cover stderr, stdout fallback, no output, and the exception channel. Every leak input from every round must produce one of the fixed shapes. This also closes my own reviewer's last finding on the old filter: dotted or comma-joined tokens and card-number groups.
