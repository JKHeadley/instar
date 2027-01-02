# Repeating a refused citation no longer makes it count as a known source: side effects

**Change class:** correction — corrects: observed: a repeated missing citation passed as unconfirmed on the strength of its own refusal — surface: attribution checks for notes and outgoing messages

Tier 1. Runtime file: src/core/attribution/AttributionLedger.ts. Test file: tests/unit/attribution/attributionRuntime.test.ts.

- **Harm removed.** A note checked in record mode or an outgoing message could leave a refusal in the history. On the next check, that refusal alone could make the same missing citation pass as unconfirmed.
- **Smallest change.** Keep the refusal in the history. Add a reference to the set of known sources only when its entry says "pass" or "unchecked". Apply the same rule when loading the current history from disk.
- **Left out on purpose.** An old pass caused by this fault looks like any other pass and stays. If the computer holding a source cannot be reached, the citation passes as "unconfirmed" and is remembered. Even if a later lookup finds no such message, it still passes as "unconfirmed" while remembered. The same applies to a missing reference checked as part of an existing text. A recorded deletion still takes precedence. Where the check is set to stop a note and not only to record, a new note that cites a missing message can now be stopped the second time too.
- **Over-block and under-block.** An enforced note check can stop a repeated citation if only a refusal supported it. A saved copy or a qualifying history entry still counts.
- **Failure.** A missing or unverifiable new reference with no other support is refused. A computer that cannot answer still leaves the citation unconfirmed.
- **Does the server wait?** The check uses the verdict already in memory. It makes no additional request.
- **Layer and authority.** The existing enforcement setting still decides whether a refusal can stop a note. Recording a refusal grants no authority to the citation. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer builds its set from its local history. The rules for asking other computers for the original message stay the same.
- **External surfaces.** The existing citation check can return a different verdict. No new page, setting or notice is added.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** I compared the ledger, the source decision and the runtime checks.
- **Found:** The earlier note case covered a refusal with enforcement left at its default.
- **Difference:** The new cases cover recording without enforcement and loading a message refusal from disk.

## Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Can a citation that could not be checked once keep passing after a later look finds no message?** Yes, for a citation first recorded as "unchecked" because its source could not be reached. That is today's behavior and stays. The record keeps the word "unchecked"; it is never turned into "confirmed". This change only takes away the worse case: a citation that was refused can no longer make itself known. Looking again at unchecked entries would be a change of its own; the papers name the limit.
- **Do old entries that came from the earlier fault stay?** Yes. An old pass that came from the fault looks the same as a real one, so removing it by rule would also remove real ones. From this change on no new one can arise. The papers name this limit too.

## Framework generality

The rule applies to every framework that uses the attribution ledger.
