# Side-Effects Review — the link check accepts a link that opens

**Version / slug:** `url-check-honours-resolve`
**Date:** `2026-12-11`
**Author:** `Echo (Echo Bugs session)`
**Change class:** correction — corrects: observed: the pre-send link check refused a public github.io page that answered 200 three times on 11 Dec 2026, because it tested only a fixed host list and never the resolve its refusal advises — surface: convergence-check.sh URL_PROVENANCE
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

`src/templates/scripts/convergence-check.sh`, URL_PROVENANCE: before a URL on a host outside the fixed list is reported as unfamiliar, the script probes it once with curl (http and https only, redirects followed up to 3, 4 s limit, at most 3 probes per message). Status 200-399 means the link opens, and it is not reported. Everything else (000 no answer, 4xx, 5xx, timeout) is reported exactly as before. IP literals, hosts containing a colon, and .local/.internal/.lan/.home/.localdomain names are never probed. The probe is skipped when VITEST is set or INSTAR_URL_PROBE=0. The deployed copy is always overwritten on update (PostUpdateMigrator, convergence-check section), so existing agents receive it with no new migration. The TypeScript port (ConvergenceChecker.ts, used by SendGateway) only produces warnings, never a block, and is left unchanged.

## Decision-point inventory

- URL_PROVENANCE in convergence-check.sh: a URL that was refused is now allowed when a live probe shows it opens. This loosens the check in one direction only.

## 1. Over-block

Nothing that passed before is refused now: the probe runs only on URLs that were already going to be reported.

## 2. Under-block

A confabulated URL on a real host that answers 200 (for example a made-up path on a site that serves a soft 200 for every path) now passes. That is the same as a sender following the refusal's own advice ("confirm it resolves with curl"), so the gate's intent is unchanged. A made-up domain, the incident class the check names (deepsignal.xyz from deep-signal), does not resolve and is still refused. A domain someone registered to look plausible would pass, but it would also pass a sender's manual curl today.

## 3. Level-of-abstraction fit

The check's own message names resolving as the test; putting that test in the check is the right layer. Extending the fixed list with github.io would fix only today's host.

## 4. Signal vs authority compliance

The check keeps its blocking authority; the probe only adds a deterministic fact (does this exact URL answer) that removes a known false refusal. Failing to probe (no curl, no network, timeout) keeps the old behaviour: refuse.

## 5. Interactions

- Latency: a message with unfamiliar links waits up to 4 s per probe, at most 12 s, within the hook's default 60 s limit. Messages with only listed hosts or no links are unaffected.
- Network: the probe is a GET from this machine to a host the agent was about to send a person anyway. It reveals the machine's IP to that host. IP literals and private names are not probed directly; a redirect, or a public DNS name pointing at a private address, can still reach one, but only as an unauthenticated GET whose status code the agent alone sees, which the agent could already do itself from its shell. Only http and https are allowed, on redirects too (--proto and --proto-redir), and curl runs with -q so a user's ~/.curlrc cannot change the probe.
- Tests: existing convergence-check tests run with VITEST set and never probe; the new test removes VITEST and puts a fake curl first on PATH, so no test reaches the network.

## 6. External surfaces

None changed. No config key, route or file format.

## 7. Rollback cost

Revert the one block in the script and ship; or set INSTAR_URL_PROBE=0 in the agent's environment to turn the probe off at once.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 13:23 PT: CONCUR. Checked: no set -e/-u in the script; the loop reads a here-string so the probe counter survives; continue skips only the unfamiliar append; curl failure gives a refused code; -- blocks argument injection; nothing previously allowed is refused; a made-up domain still answers 000 and is refused; the new test isolates from the network (VITEST removed, fake curl first on PATH) and its assertions match the script; existing convergence-check tests keep VITEST and never probe; the installer reads this template so existing agents get it. Wording fix applied: the local-network sentence now says redirects and DNS names can still reach a private address, as a status-only GET the agent could already make. Optional -q applied.
