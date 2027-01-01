- **Harm:** A request about particular pictures could not be safely expressed as a request about a whole conversation. A restored copy could also escape cleanup when the removal record arrived first.
- **Smallest change:** Record a question about the selected attachments and their disclosed copies. Use the existing signed owner decision and preserve the result for recovery.
- **Left out on purpose:** The cleanup can recover a missing count only when the original attachment and its matching removal event survive. An outside backup holder must independently verify the inventory, origin, versions and authority before taking action. A choice does not prove that every copy has been removed.

# Side-Effects Review — Group: let the owner decide about selected pictures on a paired phone

**Version / slug:** `group-owner-choice-for-selected-pictures`

**Change class:** correction — corrects: observed: A request about particular pictures could not be safely expressed as a request about a whole conversation. A restored copy could also escape cleanup when the removal record arrived first. — surface: picture selection on a phone

## Summary of the change

Record a question about the selected attachments and their disclosed copies. Use the existing signed owner decision and preserve the result for recovery.

## Composition

The single member is upgrades/side-effects/owner-choice-for-selected-pictures.md, with its plain record upgrades/side-effects/owner-choice-for-selected-pictures.eli16.md and its release fragment upgrades/next/owner-choice-for-selected-pictures.md.

## Decision-point inventory

- An agent may ask. Only the owner can sign the exact question on an enrolled phone. A decision is bound to the issuer, scope and expiry. The first accepted choice settles the request across phones. No code review or test grants permission for real removal.
- If the issuer stops after recording the choice, recovery uses only the recorded selection. The question may still look open after a crash. The recorded decision prevents an opposite answer.

## 1. Over-block

Keeping the pictures records an empty selection even if an inventory has aged. Deletion still needs a fresh matching selection. Expired requests and changes to the disclosed computer list prevent deletion.

## 2. Under-block

If the issuer stops after recording the choice, recovery uses only the recorded selection. The question may still look open after a crash. The recorded decision prevents an opposite answer.

## 3. Level-of-abstraction fit

Simplest sound route: The existing phone signature and work card provide the decision and its durable record.

## Framework generality

The server checks signed owner decisions in the same way regardless of the engine that prepared the request.

## 4. Signal and authority

An agent may ask. Only the owner can sign the exact question on an enrolled phone. A decision is bound to the issuer, scope and expiry. The first accepted choice settles the request across phones. No code review or test grants permission for real removal. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The owner makes the decision after reviewing the named attachments and locations. The server verifies that the signed choice still matches the specific request.

## 5. Interactions

The proposal identifies the registered computers and the issuer. The requester identifies each computer. The server does not identify hardware by itself. The inventory check covers the computers registered at decision time. A replicated removal can precede a restored picture.

## 6. External surfaces

The Work page offers “Choose on your phone”. The phone offers “Delete them” and “Keep them”. The request shows the scope before the owner chooses.

## 6b. Operator-surface quality

The Work page shows the proposed selection and where it applies. The owner can close the question or open it on a paired phone. Choosing on the phone gives the owner a separate chance to check what will stay and what cannot be undone.

Agent proposes, operator approves. The agent identifies the attachments. Opening the question or asking the phone to show it grants no permission. Only a signed choice from the owner on the paired phone can settle it. Keeping the pictures or letting the question expire removes nothing.

## 6c. Delight the user

The owner can check what the request covers before reaching for the phone.

1. The title gives the number of pictures and computers. The list underneath shows which pictures the question concerns.
2. The single action, “Choose on your phone”, describes the next step. It cannot remove anything itself.
3. Long details scroll with the rest of the panel. The action stays within reach. Long names wrap to fit the available width.
4. The request says what stays and warns that deletion cannot be undone. On a computer the whole request is in view at once. On a phone the details scroll to the warning and the expiry, and the button stays in view the whole time. There is no technical input to copy or type.
5. The phone and computer views use the same wording. The separate phone confirmation still needs its own check on the receiving device.

These views use one invented question with every sentence the request can have. The earlier page uses its ordinary card view. The later page shows the dedicated question. The pictures show the Work page only.

Work page at 390 pixels wide

- Before: upgrades/side-effects/shots/owner-choice-for-selected-pictures/before-390.png

![Before at 390 pixels](shots/owner-choice-for-selected-pictures/before-390.png)

- After: upgrades/side-effects/shots/owner-choice-for-selected-pictures/after-390.png

![After at 390 pixels](shots/owner-choice-for-selected-pictures/after-390.png)

Work page at 1280 pixels wide

- Before: upgrades/side-effects/shots/owner-choice-for-selected-pictures/before-1280.png

![Before at 1280 pixels](shots/owner-choice-for-selected-pictures/before-1280.png)

- After: upgrades/side-effects/shots/owner-choice-for-selected-pictures/after-1280.png

![After at 1280 pixels](shots/owner-choice-for-selected-pictures/after-1280.png)

## 7. Multi-machine posture

The proposal identifies the registered computers and the issuer. The requester identifies each computer. The server does not identify hardware by itself. The inventory check covers the computers registered at decision time. A replicated removal can precede a restored picture.

## 8. Rollback cost

If a computer is set to keep stored files, a confirmed removal hides the attachment in the conversation but leaves its original file on that computer. Working copies can still be cleared. When that setting is off, the computer can permanently delete the original as soon as it processes the removal. At startup and every hour it also checks for leftover files. To recover a missing count it must find the original attachment and an accepted removal in the same conversation. A file that another message still uses stays. Separately, the usual cleanup can delete an unused file seven days after first finding it without a reference, active upload or pending delivery. Turning file retention off can make an overdue file eligible at the next check. Deleted files cannot be brought back. Stop creating new requests before reverting. Preserve signed decisions and reconcile outstanding work before using an older reader. Reverting cannot restore deleted data.

## Conclusion

The cleanup can recover a missing count only when the original attachment and its matching removal event survive. An outside backup holder must independently verify the inventory, origin, versions and authority before taking action. A choice does not prove that every copy has been removed. With file retention on, check that the originals survive the first pass, restart, direct reference update and cleanup of old unused files. With retention off and disposable stores, check that three selected pictures disappear, two others remain and a separately referenced copy survives. Repeat with the removal arriving before the files.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The legacy route refuses partial proposal fields. The phone and the recovery path share a durable decision. The cleanup restores missing counts for removed attachments after matching the original event and the attachment in the same conversation. It leaves other references and uploads in place.

## Evidence pointers

tests/e2e/app-media-cross-machine-alive.test.ts, tests/integration/work-board-routes.test.ts, tests/unit/agy-internal-key-ask.test.ts, tests/unit/app-media-store.test.ts, tests/unit/work-board-wiring.test.ts. With file retention on, check that the originals survive the first pass, restart, direct reference update and cleanup of old unused files. With retention off and disposable stores, check that three selected pictures disappear, two others remain and a separately referenced copy survives. Repeat with the removal arriving before the files.

## Seen before

A request about particular pictures could not be safely expressed as a request about a whole conversation. A restored copy could also escape cleanup when the removal record arrived first.

## Constitution check

One completed run on the record on 31 December 2026 at 16:08 Pacific, 113 standards, 3 possible points, all answered here:

- **Only a paired phone can answer (Boundaries Come From Governance, Not Self-Declaration):** this change narrows nothing. Removing pictures for good already needs the owner's signature on a paired phone today, and that route stays as it is. New is only that an agent can put the question for particular pictures. An owner without a paired phone keeps the pictures, because an unanswered question removes nothing.
- **Seven days without use (Judgment Within Floors):** the seven days stand in the program today and this change does not touch them. They count only for a file that no message, upload or delivery names. The text mentions them so that nobody takes the one cleanup for the other. Each computer can be told to keep every stored file, and then neither cleanup deletes an original.
- **Raw times and a line under the button (No Deferrals):** the repair is not put off to some day. It is written, two sessions have read it, and it is ordered with a date as the next change behind this one. Until it is installed no real question of this kind is put to the owner.

## Second-pass review

**Reviewer:** Identity and Security Levels for who may decide, Claude Builder Four for code, tests and pictures, neither of them the author

**Verdict:** CODE PASS on 31 December 2026, read on 292d9eef6daabb7f0b5ccb16ef3423500563a347

1. Only the owner can settle the question, on a paired phone, with a fresh proof of presence. A member's phone gets the same answer for this card as for a card that does not exist.
2. Keeping the pictures settles the choice even when a computer has an old inventory. Deleting them needs a current selection and a current list of computers.
3. The whole conversation route refuses a request that names pictures in part. An agent can only propose.
4. Recovery matches the accepted removal with the original attachment in the same conversation. It leaves other references and uploads alone.
5. While a computer keeps stored files, a confirmed removal hides the attachment and its original stays there. Counts are put right first, then the setting is asked.
6. Carried to this base by program: the lines of the change are equal. Of its files only src/server/routes.ts had moved, at other places.
7. This is a reading of the code. The test runs are listed apart. It gives no permission to remove a real file.

**Pictures, December 31, Claude Builder Four:** opened by the reviewer, before and after at 390 and at 1280 pixels, and the end of the longer request on a phone. No answer can be given on the page. One button leads to the phone. Everything can be reached, and nothing is wider than the screen. All names and dates are invented. Two flaws were named: times are shown in a raw form, and on a phone a line of text shows under the button. The repair of both is written and read, follows as the next change with a date, and no real request goes out before it is installed.
- Before: upgrades/side-effects/shots/owner-choice-for-selected-pictures/before-390.png
- After: upgrades/side-effects/shots/owner-choice-for-selected-pictures/after-390.png
- Before: upgrades/side-effects/shots/owner-choice-for-selected-pictures/before-1280.png
- After: upgrades/side-effects/shots/owner-choice-for-selected-pictures/after-1280.png
