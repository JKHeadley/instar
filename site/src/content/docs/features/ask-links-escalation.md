---
title: Ask-Links Escalation Trial
description: A dark, advisory trial that answers a repeated missing-links finding with a stronger response each time.
---

When an agent asks its operator to review or decide something, the ask should carry a link to each
item. This trial tracks confirmed findings that a sent reply broke that rule, and answers repeats
with a stronger response. It is off by default and only gives advice: it never blocks a message.

## How the response grows

Each confirmed finding is about a reply the agent already delivered. The same message counts once
per rule, however many reviews report it. Each rule keeps its own history.

| Confirmed findings | Response |
|---|---|
| 0 | none |
| 1 | a learning note |
| 2 | a targeted reminder |
| 3 or more | a draft check before sending an ask |

At the draft-check step, a draft marked as containing an ask is checked for its request section and
links. If the agent keeps a draft that still needs links, it records a short reason. The reason
belongs to that exact draft text and topic, so an edited draft needs a fresh check.

## Routes

All three routes need the usual authorization header and `X-Instar-Request: 1`, and answer only when
`toneGate.askLinksEscalation.enabled` is true. The first version accepts the `ask-links` rule only.

| Route | Purpose |
|---|---|
| `POST /rule-responses/finding` | Report a finding (`rule`, `topic`, `message`, `confirmed`). Only `confirmed: true` about a delivered agent reply is counted; an unconfirmed report changes nothing. |
| `POST /rule-responses/draft` | Check a draft ask (`rule`, `topic`, `draft`, `hasAsk`) and return the current response. |
| `POST /rule-responses/override` | Send the same `rule`, `topic`, `draft` and `hasAsk` as the draft check, plus an explanatory `reason`. Accepted only when the rule has reached the draft check and the draft still lacks its links. |

## Storage

`RuleResponseLedger` keeps findings and overrides in `rule-responses.db` in the agent's state folder.
Each request opens the ledger and closes it when the request ends. The handle is registered with the
shutdown registry, so a request still running at process exit is closed cleanly. Override reasons are
scrubbed of secrets before they are stored.
