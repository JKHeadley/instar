# Ask-links escalation side-effects review

- Off by default through `toneGate.askLinksEscalation.enabled`. With the flag off, the three routes return 404 before opening storage. With it on, callers still need the normal API authentication and an explicit intent header.
- A confirmed finding requires an existing delivered agent-authored Telegram reply. The caller supplies the semantic confirmation that the reply broke the rule. The first trial supports ask-links only.
- One local SQLite ledger keeps findings distinct by rule, topic and delivered message. Duplicate reports and unconfirmed observations leave the count alone. A draft override is durable and scoped to the rule, topic and exact draft hash. Raw drafts are discarded and saved reasons pass through the normal secret scrubber.
- The draft check checks section and link shape on a caller-classified ask. It does not attempt live link verification. It provides an advisory result through the review tool. No outbound sender is changed.
- The ledger is machine-local. This draft does not aggregate findings across agents or machines. Turning off the setting suspends the routes while retaining the audit record.
- Shutdown cleanup (repair, PR 3831): the ledger registers its per-request handle with the shared SQLite registry and unregisters before closing it, so process teardown closes a handle left open by an in-flight request. If schema setup fails, the constructor closes and unregisters the handle before rethrowing, so a failed open no longer leaks a database handle. The registry wiring test lists the ledger as a registered store and covers both paths. Normal request behavior is unchanged.
- Documentation: a feature page and a configuration entry describe the trial, its three routes, its switch and the ledger. This restores the docs coverage floor for classes; it changes no runtime behavior.

## Second-pass review

**Reviewer:** an independent Claude Sonnet review subagent, fresh context, spawned by the repair session on the M5 (2026-12-06). It read the code only and did not run tests.

- Scope: the whole PR diff against merge base 9c2951f0d8 (types, ledger, routes, route registration, the three tests, awareness doc, docs pages, upgrade notes), plus the shutdown-registry repair.
- First pass found two inaccurate docs rows (override inputs and conditions, the unconfirmed finding). Both were corrected, and the reviewer confirmed the fix.
- Verdict: concurs the PR is correct to publish.
- Non-blocking notes kept for the trial owner:
  - The delivered-reply check reads only the last 1,000 topic-history rows and accepts only agent-outbound rows. A finding about an older reply in a busy topic is refused.
  - The draft check treats a linkless line under the request heading, such as a sign-off, as missing links. That is a false nudge, and the override covers it.
  - Validation and ledger faults share one 409 response.
  - The e2e boot fixture is proven only by a run.
