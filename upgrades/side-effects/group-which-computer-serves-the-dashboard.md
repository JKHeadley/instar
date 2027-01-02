- **Harm:** Someone reading the dashboard on a phone could mistake a message about the computer serving the page for an instruction about the phone.
- **Smallest change:** Use the verified name of the computer involved. When the name is missing, describe its role or rely on the label already beside the message.
- **Left out on purpose:** This changes wording only. Three browser setup references in chats.js remain outside this change. A list of labels is not a count of missing computers.

# Side-Effects Review — Group: the dashboard says which computer it means

**Version / slug:** `group-which-computer-serves-the-dashboard`

**Change class:** correction — corrects: observed: a dashboard message on a phone could point to the phone when it meant the computer serving the page — surface: computer names in dashboard status messages and confirmations

## Summary of the change

The view models match the server identifier against visible computer names, reject placeholder identifiers and keep the fallback specific to the message. The activity line removes duplicate labels.

## Composition

The single member is upgrades/side-effects/which-computer-serves-the-dashboard.md, with its plain record upgrades/side-effects/which-computer-serves-the-dashboard.eli16.md and its release fragment upgrades/next/which-computer-serves-the-dashboard.md.

## Decision-point inventory

A verified name can identify the relevant computer. A peer cannot stand in for the server. An unverified signature is not evidence of an invalid signature.

## 1. Over-block

A name identical to its identifier is omitted even if someone chose it deliberately.

## 2. Under-block

A shared nickname cannot distinguish two computers. There is no new claim about the number of computers.

## 3. Level-of-abstraction fit

Simplest sound route: The page models already have the relevant computer records. They choose the words without changing the underlying permissions or request.

## Framework generality

The same dashboard models supply the wording for each agent framework.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The text next to a confirmation changes. The selected record and the effect of pressing the button stay the same.

## 6. External surfaces

Account and repair rows, the agent network status, guard confirmation, conversation labels and the browser device design reference.

## 6b. Operator-surface quality

The Agents page names the computer serving the dashboard when its network identity is missing. Accounts, repair results, guard confirmations and conversation status messages use the computer in their own context.

## 6c. Delight the user

The first four pairs show Other agents in the dark theme. The two earlier images at each width are identical because the old headline did not use the name. With a verified name, both the headline and notice say Orchard desk. Without one, the headline takes four lines at 390 pixels and the connection button remains visible. Neither width overflows. The remaining pairs show invented data in the dashboard renderer. The repair setting is already on. Browser setup simulates a full browser list. No account or safety setting was changed.

Named at 390 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-named-390.png

![Before: named at 390](shots/which-computer-serves-the-dashboard/before-named-390.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-named-390.png

![After: named at 390](shots/which-computer-serves-the-dashboard/after-named-390.png)

Unnamed at 390 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-unnamed-390.png

![Before: unnamed at 390](shots/which-computer-serves-the-dashboard/before-unnamed-390.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-unnamed-390.png

![After: unnamed at 390](shots/which-computer-serves-the-dashboard/after-unnamed-390.png)

Named at 1280 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-named-1280.png

![Before: named at 1280](shots/which-computer-serves-the-dashboard/before-named-1280.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-named-1280.png

![After: named at 1280](shots/which-computer-serves-the-dashboard/after-named-1280.png)

Unnamed at 1280 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-unnamed-1280.png

![Before: unnamed at 1280](shots/which-computer-serves-the-dashboard/before-unnamed-1280.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-unnamed-1280.png

![After: unnamed at 1280](shots/which-computer-serves-the-dashboard/after-unnamed-1280.png)


Account details at 390 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-accounts-390.png

![Before Account details at 390](shots/which-computer-serves-the-dashboard/before-accounts-390.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-accounts-390.png

![After Account details at 390](shots/which-computer-serves-the-dashboard/after-accounts-390.png)


Account details at 1280 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-accounts-1280.png

![Before Account details at 1280](shots/which-computer-serves-the-dashboard/before-accounts-1280.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-accounts-1280.png

![After Account details at 1280](shots/which-computer-serves-the-dashboard/after-accounts-1280.png)


Sign-in repair at 390 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-repair-390.png

![Before Sign-in repair at 390](shots/which-computer-serves-the-dashboard/before-repair-390.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-repair-390.png

![After Sign-in repair at 390](shots/which-computer-serves-the-dashboard/after-repair-390.png)


Sign-in repair at 1280 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-repair-1280.png

![Before Sign-in repair at 1280](shots/which-computer-serves-the-dashboard/before-repair-1280.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-repair-1280.png

![After Sign-in repair at 1280](shots/which-computer-serves-the-dashboard/after-repair-1280.png)


Safety check at 390 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-guard-390.png

![Before Safety check at 390](shots/which-computer-serves-the-dashboard/before-guard-390.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-guard-390.png

![After Safety check at 390](shots/which-computer-serves-the-dashboard/after-guard-390.png)


Safety check at 1280 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-guard-1280.png

![Before Safety check at 1280](shots/which-computer-serves-the-dashboard/before-guard-1280.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-guard-1280.png

![After Safety check at 1280](shots/which-computer-serves-the-dashboard/after-guard-1280.png)


Browser setup at 390 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-chat-390.png

![Before Browser setup at 390](shots/which-computer-serves-the-dashboard/before-chat-390.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-chat-390.png

![After Browser setup at 390](shots/which-computer-serves-the-dashboard/after-chat-390.png)


Browser setup at 1280 pixels

- Before: upgrades/side-effects/shots/which-computer-serves-the-dashboard/before-chat-1280.png

![Before Browser setup at 1280](shots/which-computer-serves-the-dashboard/before-chat-1280.png)

- After: upgrades/side-effects/shots/which-computer-serves-the-dashboard/after-chat-1280.png

![After Browser setup at 1280](shots/which-computer-serves-the-dashboard/after-chat-1280.png)

## 7. Multi-machine posture

The serving computer is identified by its own record. Where a peer has no usable label the activity line says “another computer”. Each distinct label appears once.

## 8. Rollback cost

Revert the wording changes and reload the page. No stored data changes.

## Conclusion

A reader can tell when the dashboard means its own server even while using a different device. Compare the same missing identity with a verified server name, no name and only a peer name. Check that the confirmation still targets the same guard.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new action, background check or automatic response starts from these labels.

## Evidence pointers

tests/unit/console-accounts.test.ts, tests/unit/console-agents.test.ts, tests/unit/console-allowed.test.ts, tests/unit/console-auto-repair-model.test.ts, tests/unit/console-chats-model.test.ts. Compare the same missing identity with a verified server name, no name and only a peer name. Check that the confirmation still targets the same guard.

## Seen before

The Agents page names the computer serving the dashboard when its network identity is missing. Accounts, repair results, guard confirmations and conversation status messages use the computer in their own context.

## Constitution check

The January 1, 2027 run checked 113 standards and raised two questions.

Screen coverage. Added before and after views of account details, sign-in repair, safety check confirmation and browser setup at both widths. The reviewer inspected all sixteen additional frames. The repair setting was already on. The sentence before turning it on was checked in the code.

Team access. An owner, member or guest sees a computer name only when the page is available to that reader and the existing response supplies a display name for that computer. The page does not request a wider list, share a name with another user or grant a new permission. A missing name falls back to the computer’s role. Accepting a risk still requires the existing authorization and targets the same local check.

## Second-pass review

**Reviewer:** Claude Builder Four, independent of the author.

**Verdict:** PASS on the code at bba44113689a4efebaef327ea4853e00eb3a765c. The reviewer opened all eight pictures on January 1, 2027 at 02:49 Pacific.

The named and unnamed cases now identify the right computer. The earlier captures are identical at each size. The longer headline fits on the phone and leaves Connect another agent visible. The first eight images cover the Agents page.

Pictures inspected on both widths include before-named-390.png, after-named-390.png, before-unnamed-390.png, after-unnamed-390.png, before-named-1280.png, after-named-1280.png, before-unnamed-1280.png, after-unnamed-1280.png.

At 14:21 Pacific the reviewer confirmed all eight new images match the earlier captures byte for byte and reopened the named phone and unnamed desktop views. The repair hold and wait messages remain in place.

The reviewer checked sixteen additional frames in two contact sheets and reopened the narrow repair and wide browser views at full size. The revised messages identify the computer and fit at both widths. The browser limit was simulated. The confirmation before enabling repair was checked in code only.
before-accounts-390.png after-accounts-390.png before-accounts-1280.png after-accounts-1280.png before-repair-390.png after-repair-390.png before-repair-1280.png after-repair-1280.png before-guard-390.png after-guard-390.png before-guard-1280.png after-guard-1280.png before-chat-390.png after-chat-390.png before-chat-1280.png after-chat-1280.png 

On January 1 the reviewer compared both carried patches and all 24 new captures with the previous review. Every image matched byte for byte. The code and picture approvals apply to the new base.

The reviewer confirmed that the final change adds only the matching plain-language explanation of an unchecked signature. The 24 images remain valid.
