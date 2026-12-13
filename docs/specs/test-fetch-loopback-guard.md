---
title: "Tests reach only this machine"
slug: "test-fetch-loopback-guard"
date: 2026-12-09
author: echo (Small Failures, Big Delays; CMT-2829, CMT-2873)
review-convergence: abbreviated-internal-2026-12-09 (one independent harm-only reviewer on the staged tree, under the operator's one-review-round rule)
approved: true
approved-by: "echo (agent approval under Rule 82: no CODEOWNERS path; tests only), under CMT-2873's follow-through on the CMT-2829 network guard"
approved-via: "Increasing Throughput gave the harm-only CONCUR (43a651dd)."
eli16-overview: test-fetch-loopback-guard.eli16.md
parent-principle: "Bounded Blast Radius"
related-work-review-sha256: 2b65e0f6cdbfa466040d24fdcd28db37d3d368e23e3d82eb26436f58c3811680
---

# Tests reach only this machine

## Problem

A test that forgets to stub `fetch` sends a real request from the machine running the suite. The
CMT-2829 scan (7 Dec 2026) found 14 test files that did: feedback POSTs to the configured
example.com webhook, Telegraph pages, Slack `users.info`, and telemetry-routes, which sent real
signed DELETEs to the live telemetry service until CMT-2873 stubbed it. With a live token in the
environment, such a request can be a real message to a real person. Without a network, the same
test goes red on a change that never touched its code, because a slow DNS answer outlasts the test
timeout.

## Design

1. `tests/vitest-setup.ts` wraps `globalThis.fetch` once for every test file. A fetch to a host
   other than 127.0.0.0/8, ::1, `localhost` or `*.localhost` rejects at once, before anything is
   sent, with a message naming the host. A test that stubs fetch (`vi.spyOn`, `vi.stubGlobal`, or
   assigning `globalThis.fetch`) replaces the wrapper and is unaffected. A stub that passes unknown
   URLs on to the fetch it saved passes them through the guard, so they are checked too.
   A loopback server can answer with a redirect to an outside host, and fetch follows redirects
   by itself; so unless a test sets its own redirect mode, the guard follows redirects one hop at
   a time (at most 20) and checks each hop's host before requesting it, changing a 303, or a
   301/302 after a POST, to a GET as fetch does, and dropping Authorization, Cookie and
   Proxy-Authorization when a hop changes origin (another loopback port included), as fetch does.
2. `INSTAR_TEST_ALLOW_NETWORK=1`, read on each call, lets a deliberate live test reach the network.
   It chooses which hosts a test may reach, never what the code under test does.
3. `tests/unit/feedback-routes.test.ts` answers every webhook fetch offline for the whole file, so
   none of its tests can reach the configured outside address.
4. `tests/unit/test-setup-network-guard.test.ts` proves the rule: outside hosts (example.com,
   telegra.ph, slack.com, a private address, a look-alike localhost name) are refused before
   sending, as are Request and URL objects; a 127.0.0.1 server and localhost pass; a `vi.spyOn`
   stub replaces the guard, and restoring it brings the guard back; a loopback redirect to an
   outside host (301, 302, 303, 307, 308) is refused before that host is requested, a redirect
   that stays on loopback is followed, a test's own `redirect: 'manual'` is left alone, and a redirect to another loopback port
   arrives without the credentials.

Only `fetch` is covered, not `node:http`/`node:https`. Guarding those would also catch the
loopback servers many tests start, for little gain over the fetch callers the scan found.

## Rollout

The guard enforces from the start, with no separate warn mode. The proof is a full run on the shared
line: every test that still reaches outside fails there with the host named, and that list is the
stub list for CMT-2873, due Thu 10 Dec 2026 12:00 PT. A test that must keep a live call sets
`INSTAR_TEST_ALLOW_NETWORK=1` itself.

## Harms checked (one round, one non-author)

Increasing Throughput, CONCUR 43a651dd: "CONCUR. The redirect loop carries a Headers copy and removes Authorization, Cookie, and Proxy-Authorization whenever the origin changes, including a different loopback port. The regression test checks those credentials are absent at the second port while X-Keep remains. I found no remaining named harm in this patch."

## Rollback

Revert the commit. Tests only; nothing ships to agents.

## Related work

```related-work-json
{
  "observedAt": "2026-12-09T19:52:00Z",
  "paths": [
    "tests/vitest-setup.ts",
    "tests/unit/feedback-routes.test.ts"
  ],
  "keywords": [
    "network guard",
    "outbound network",
    "INSTAR_TEST_ALLOW_NETWORK",
    "stub fetch"
  ],
  "semanticScope": "Stopping the test suite from sending real requests to outside services.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent (33 items) read 2026-12-09 17:04Z; projects whose purpose touches the test line were considered.",
      "locator": "evidence:get-projects-20261209-1704",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project:small-failures-big-delays",
          "decision": "reuse",
          "reason": "The owning project; CMT-2829 and CMT-2873 are its records."
        },
        {
          "ref": "project:isolate-pr-test-workers",
          "decision": "set-aside",
          "reason": "Isolates what a pull request's test workers can touch on the machine; this bounds what any test can reach on the network."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep -l -i for outbound network / network guard / INSTAR_TEST_ALLOW_NETWORK under docs/specs on origin/main 11e02197; read the matches.",
      "locator": "repo:docs/specs",
      "matchCount": 1,
      "matches": [
        {
          "ref": "docs/specs/cmt1548-uncaught-fetch-degrade.eli16.md",
          "decision": "set-aside",
          "reason": "How the server survives a failed fetch at run time; this changes only the test setup."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "The 150 newest open PRs, checked by file path for tests/vitest-setup.ts.",
      "evidence": "gh pr list --state open --limit 150 with a file-path filter, 2026-12-09 19:51Z: no matches.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-12-02 with a file-path filter for tests/vitest-setup.ts, 2026-12-09 19:51Z: no matches.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The same GET /projects read; Small Failures owns the network-offender list.",
      "locator": "evidence:get-projects-20261209-1704",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project:small-failures-big-delays",
          "decision": "reuse",
          "reason": "Owner of CMT-2829 and CMT-2873."
        }
      ]
    }
  }
}
```
