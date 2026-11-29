---
title: Access evidence before asking for help
---
Before you ask a person, a vendor or another agent to do something, or ask the operator for a credential or setup, check whether you have already proved you can do it yourself. Where this feature is on (development agents; the fleet answers 503 `access-evidence-off`), the External Operation Gate hook and the outbound message review show a one-line note of recorded evidence for that service.

- Read the records for an account and action: `curl -H "Authorization: Bearer $AUTH" "http://localhost:{{port}}/access-evidence?service=SERVICE&operation=OPERATION"`. When a record is not `fresh`, run a current, scoped check.
- After a capability check, a permission answer or a readback of a finished change, write the record with a `toolResultRef` of `transcript:<sessionName>/<toolUseId>`: `POST /access-evidence` with `accountRef`, `service`, `operation`, `resourceScope`, `evidenceKind` and `outcome`. A sign-in or a past success is a hint, not evidence. An outage, a timeout or a tool error is not evidence: write nothing.
- When a message asks someone else to act, pass `actionRef` (a record id) and `requestKind: delegated-ask` to `POST /messages/send`, or the matching relay-script flags `--action-ref` and `--request-kind`, placed before the topic id. Check that the script has them first, with `--help-flags`.
- Records hold references only, never a password, code or token. They are your own word, labelled `claimed`, and they never authorize an action: the machine doing the work still checks its own access.
