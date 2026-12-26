# Side-Effects Review — Group: incoming report summaries are counted and do not start repairs

**Version / slug:** `group-incoming-counts-stay-apart`

**Change class:** correction — corrects: observed: On 26 December 2026 a summary could enter the same queue as a detailed issue — surface: feedback intake

1. **Harm:** on 26 December 2026 a summary could enter the same queue as a detailed issue, although nothing can be repaired from it.
2. **Smallest change:** the reader of the inbox builds each entry from a fixed list of fields and marks it as processed.
3. **Left out:** the entries that were collected earlier, the storage service and its access settings.

## Composition

The single member is upgrades/side-effects/group-incoming-counts-stay-apart.md, with its plain record upgrades/side-effects/incoming-counts-stay-apart.eli16.md and its release note upgrades/next/incoming-counts-stay-apart.md. The file src/core/feedbackPayload.ts is the same, byte for byte, as in the change "reports stay on the machine until the owner agrees", which lands first; here it makes this change complete on its own base.

## Decision-point inventory

`whether an incoming item is a readable report` — invariant; basis: enumerable-domain; evidence: a number in the fixed form, a title and a description, or it is not one.

## 1. Over-block

A detailed report from an older version is also reduced to a count. Its text is not taken over, so nobody can work on it from there. That is intended: reports from other installations are only counted from now on, and the repair work lives on the reports of the own machine. A report whose number does not begin with "fb-" in small letters counts as unreadable.

## 2. Under-block

Entries that were collected earlier keep their text and stay in the list to be worked on.

## 3. Level-of-abstraction fit

The reduction stands in the one function that turns an inbox object into an entry.

## 4. Signal vs authority

No decision about a person or an action. The checks of the receiving front stay as they are. See docs/signal-vs-authority.md.

## 5. Interactions

A processed entry is not grouped, starts no repair and opens none again. An item that arrives twice is still recognised by its number. The fixed list of names is shared with the sending side, so both use the same words.

## 6. External surfaces

None. An unreadable item is no longer kept, only the fact that there was one. All such notes share one name, so the last one stands, and the status page counts them since the last start. Known loss: the error text now says only that the listing or an item failed, not whether the network or the sign-in was the cause.

## 6b. Operator-surface quality

No page, button or message changes.

## 6c. Delight the user

A list of faults to repair holds only faults that can be repaired.

- Screenshots: no visible change — no rendered screen differs.

## 7. Multi-machine posture

Machine-local by design: the one machine that collects reports reads the inbox.

## 8. Rollback cost

Revert the commit. Summaries would then enter the list of faults again, and later unreadable items would be kept as copies again. No stored form changes: "processed" is a state the list already knows.

## Framework generality

The inbox belongs to the server and is the same for every engine of a session (claude-code, codex-cli, gemini-cli).

## Self-action

unbounded-self-action: no timer or job is added.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the existing round over the inbox stays as it is.

## Seen before

- **Searched:** the reader of the inbox, the places that read the state of an entry, and the tests that send reports through the inbox.
- **Found:** one function that builds the entry. Three end-to-end tests used the inbox to bring in detailed reports; they now bring them in as local ones.
- **Differs:** the state "processed" was there already and was not set by the inbox.

## Constitution check

One completed run on 26 December 2026, 113 standards, four possible points. (1) An unreadable item is not kept, only the fact that there was one: intended, because its content comes from outside and may hold a person's text. (2) The number of a report must begin with "fb-" and stay short: every sender in this program gives its reports such a number; anything else counts as unreadable. (3) A count starts no repair, also when the report behind it was good: the text stays with the installation that wrote it, and the repair work lives on the reports of the own machine. A cleaned text of a report is a change of its own. (4) The end-to-end tests of the repair work bring their reports in as local ones: that is the way such reports arrive from now on, and the tests of the inbox itself show that a summary is counted and does not enter the repair list.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
