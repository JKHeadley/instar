# Side-Effects Review — the link check makes no network requests

**Version / slug:** `url-check-network-free`
**Date:** `2026-12-12`
**Author:** `Echo (echo-fb-id-sec212-linkcheck build session)`
**Change class:** correction — corrects: https://github.com/JKHeadley/instar/pull/4631 — surface: convergence-check.sh URL_PROVENANCE no longer fetches unknown links from the agent machine
**Reviewer:** Independent review by echo-op-read-id-sec212-review cleared the change on December 12, 2026.

## Summary of the change

`src/templates/scripts/convergence-check.sh`, URL_PROVENANCE: the block added by #4631 that fetched an unknown link once with curl (redirects followed) and let it pass on a 2xx/3xx answer is removed and replaced by a comment stating the check is network-free. Everything else in the check is unchanged: the fixed host list, the agent's own tunnel host, sibling hosts under the tunnel parent, trycloudflare.com, ts.net and login.tailscale.com pass; any other host is reported as URL_PROVENANCE. The report's advice no longer says to confirm the link resolves with curl: that told the sender to make the very request the check refuses, and the gate never inspects such a proof, so the retry would still be refused. It now says: use a link only from known provenance on a supported host (it appeared in actual tool output in this session), otherwise omit the unrecognized link. The deployed copy at `.instar/scripts/convergence-check.sh` is always overwritten on update (PostUpdateMigrator convergence-check section writes `getConvergenceCheck()`, which loads this template), so existing agents receive the fix with no new migration. The inline fallback (`getConvergenceCheckInline` in `src/core/PostUpdateMigrator.ts`) never fetched anything; only its URL_PROVENANCE advice line gets the same new wording, so the template and fallback say the same thing. The TypeScript port (`ConvergenceChecker.ts`) is unchanged. The unreleased fragment `upgrades/next/url-check-honours-resolve.md` is removed, because it announced the fetch this change takes out; `upgrades/next/url-check-network-free.md` replaces it.

## Decision-point inventory

- URL_PROVENANCE: an unknown-host link that previously passed when a live fetch answered 2xx/3xx is reported again. One direction only: stricter.
- URL_PROVENANCE advice text (template and inline fallback): wording only; which links are reported is unchanged.

## 1. Over-block

A real public link on a host outside the fixed list (for example a github.io page) is reported again, as it was before #4631. This is the friction #4631 removed; it returns. The sender's path is the one the refusal names: use a link of known provenance on a supported host, or omit it. This is reported to the identity lane as known friction, not solved here by widening the host list, because the task asked to report friction before choosing a wider design.

## 2. Under-block

None. Nothing that was reported before is now allowed.

## 3. Level-of-abstraction fit

The removed fetch tried to prove a link was real by contacting it. Contacting an attacker-supplied link from the agent machine is the harm; a hostname-text filter cannot bound where a DNS name or redirect lands, and a resolve-then-fetch pair can be split by rebinding. With no existing public-only connection boundary in the shell gate, the right fix at this layer is to make no request. A public-only fetch, if wanted, belongs in a server-side helper with a connect-time address check, which is a wider design.

## 4. Signal vs authority compliance

The check keeps its existing authority and output. It loses a signal (does this URL answer) whose collection was itself the hazard.

## 5. Interactions

- Latency: messages with unknown links no longer wait up to 12 s on fetches.
- Network: none from this check. Other local API calls in the script (none are made by the check; it only parses agent-send commands) and the approval gates around messaging are untouched.
- Tests: `tests/unit/convergence-check-url-resolves.test.ts` is rewritten to assert no network client runs (stubs for curl, wget, nc, ncat, dig, nslookup, host first on PATH, VITEST removed), and that the notice in both the template and the inline fallback gives no network instruction (no curl, wget, fetch, resolve, ping, visit) and names provenance or omission. The fixture is written, not run. Other convergence-check tests keep VITEST and never depended on the fetch.
- Environment: `INSTAR_URL_PROBE` becomes inert; anyone who set it to 0 sees no change.

## 6. External surfaces

None changed: no config key, route or file format. Release notes: the fragment that announced the fetch is replaced.

## 7. Rollback cost

Revert this commit. The fetch would return with its hazard, so a rollback needs a non-author security yes.

## Seen before

Searched: convergence-check URL_PROVENANCE probe curl redirect private address; url-check-honours-resolve; peer credential targets redirect refused
Found: 2026-12-11 url-check-honours-resolve side-effects named this exact reach (a redirect or a public DNS name pointing at a private address) and accepted it as a status-only GET; 2026-12-04 agy-peer-credential-targets refused redirects on peer calls for the same reason class
Differs: instead of accepting the reach or adding another hostname filter, this removes the request entirely, so no link text can cause a request from the agent machine
