- **Harm:** A note checked in record mode or an outgoing message could leave a refusal in the history. On the next check, that refusal alone could make the same missing citation pass as unconfirmed.
- **Smallest change:** Keep the refusal in the history. Add a reference to the set of known sources only when its entry says "pass" or "unchecked". Apply the same rule when loading the current history from disk.
- **Left out on purpose:** An old pass caused by this fault looks like any other pass and stays. If the computer holding a source cannot be reached, the citation passes as "unconfirmed" and is remembered. Even if a later lookup finds no such message, it still passes as "unconfirmed" while remembered. The same applies to a missing reference checked as part of an existing text. A recorded deletion still takes precedence. Where the check is set to stop a note and not only to record, a new note that cites a missing message can now be stopped the second time too.

# Side-Effects Review — Group: repeating a refused citation no longer makes it count as a known source

**Version / slug:** `group-a-refused-citation-cannot-vouch-for-itself`

**Change class:** correction — corrects: observed: a repeated missing citation passed as unconfirmed on the strength of its own refusal — surface: attribution checks for notes and outgoing messages

## Summary of the change

Keep the refusal in the history. Add a reference to the set of known sources only when its entry says "pass" or "unchecked". Apply the same rule when loading the current history from disk.

## Composition

The single member is upgrades/side-effects/a-refused-citation-cannot-vouch-for-itself.md, with its plain record upgrades/side-effects/a-refused-citation-cannot-vouch-for-itself.eli16.md and its release fragment upgrades/next/a-refused-citation-cannot-vouch-for-itself.md.

## Decision-point inventory

The ledger remembers a reference only from a pass or an unchecked entry. The checker also looks for saved copies and handles citations in existing text separately.

## 1. Over-block

Where the check is set to stop a note, a new note that repeats a missing citation is now stopped the second time too. A saved copy or an earlier pass still counts. The added cases call the checker directly; they do not run the whole path that stops a note.

## 2. Under-block

An old pass caused by this fault looks like any other pass and stays. If the computer holding a source cannot be reached, the citation passes as "unconfirmed" and is remembered. Even if a later lookup finds no such message, it still passes as "unconfirmed" while remembered. The same applies to a missing reference checked as part of an existing text. A recorded deletion still takes precedence. Where the check is set to stop a note and not only to record, a new note that cites a missing message can now be stopped the second time too.

## 3. Level-of-abstraction fit

Simplest sound route: The same ledger method handles new entries and reloads. Changing it keeps those decisions consistent.

## Framework generality

The rule applies to every framework that uses the attribution ledger.

## 4. Signal and authority

The existing enforcement setting still decides whether a refusal can stop a note. Recording a refusal grants no authority to the citation. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The model still judges the claim. The ledger reads the saved verdict directly when deciding which references to remember.

## 5. Interactions

Claim history and the rules for tracing earlier wording stay in place. A refusal does not erase a reference already remembered for another reason.

## 6. External surfaces

The existing citation check can return a different verdict. No new page, setting or notice is added.

## 6b. Operator-surface quality

The existing refusal can appear again for a repeated citation. The change adds no controls or new wording.

## 6c. Delight the user

A person reviewing the history can see that the citation was refused without that refusal making the next check pass. No screen layout changes.

- Screenshots: no visible change — the same refusal line appears in the same place.

## 7. Multi-machine posture

Each computer builds its set from its local history. The rules for asking other computers for the original message stay the same.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Repeating a refused citation no longer makes it count as a known source. Without the repair, two planned cases fail on the second check. A missing citation passes when the note check only records. A missing citation in an outgoing message also passes when a fresh checker reads the earlier refusal from disk.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The decision runs once per entry as the ledger records or loads it. It schedules no further work.

## Evidence pointers

tests/unit/attribution/attributionRuntime.test.ts. Without the repair, two planned cases fail on the second check. A missing citation passes when the note check only records. A missing citation in an outgoing message also passes when a fresh checker reads the earlier refusal from disk.

## Seen before

- **Searched:** I compared the ledger, the source decision and the runtime checks.
- **Found:** The earlier note case covered a refusal with enforcement left at its default.
- **Difference:** The new cases cover recording without enforcement and loading a message refusal from disk.

## Constitution check

One completed run, 113 standards, two possible points, answered here. Nothing was changed for them.

- **Can a citation that could not be checked once keep passing after a later look finds no message?** Yes, for a citation first recorded as "unchecked" because its source could not be reached. That is today's behavior and stays. The record keeps the word "unchecked"; it is never turned into "confirmed". This change only takes away the worse case: a citation that was refused can no longer make itself known. Looking again at unchecked entries would be a change of its own; the papers name the limit.
- **Do old entries that came from the earlier fault stay?** Yes. An old pass that came from the fault looks the same as a real one, so removing it by rule would also remove real ones. From this change on no new one can arise. The papers name this limit too.

## Second-pass review

**Reviewer:** Constitutional Alignment, another session than the builder.

**Verdict:** PASS on the code on 1 January 2027 (message a86ed887).

1. Only an entry that says "pass" or "unchecked" makes a reference known. A refusal never vouches for itself.
2. An old pass that came from the earlier fault cannot be told from a real one and stays. The papers name this limit.
3. A source that could not be reached passes as unconfirmed and is remembered. The papers name this limit too.
4. A second reader found that a note can be stopped the second time where the check is set to stop it. The papers now say so.
5. The reviewer read the source and did not run the full suites. The results stand in the evidence.
