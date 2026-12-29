---
title: Quota pacing forecast
---
Will an account's quota expire unused, or will Claude or Codex run out of weekly room? Read `GET /quota-pacing`, never answer from memory. Lead with the pool ('9 of 14 accounts have room'), never one account's number. It is a forecast, not an instruction: don't hold, shed or add work because of it; the quota scheduler and placement keep their authority. A 503 means it isn't turned on for this agent.

```
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/quota-pacing
```

The dashboard Accounts page includes an Allowance forecast section with provider outlooks, expandable account estimates and comparisons with actual resets. Missing or stale history stays unknown. Read the sample count before describing forecast accuracy; two observed outcomes do not establish reliability. The section loads independently of sign-in controls and never changes account routing or spending.

Spec: docs/specs/quota-pacing-forecast.md.

## Token Pacing

Use every account as fully as it allows before its week ends, at least 95 percent, without all accounts being empty at once.

1. Use the account whose week ends soonest first.
2. Use a free reset only in its last hours and when the account is nearly full.
3. When an account will not be used up, take the next piece of the most important work. When all run low, the least important work waits first.

These are planning rules. The forecast alone never changes work. With at least two accounts, the daily job records the forecast in `.instar/state/token-pacing/daily.jsonl`. At the next initiative review, read the latest row and its notice. Claude reset credits require a manual check.
