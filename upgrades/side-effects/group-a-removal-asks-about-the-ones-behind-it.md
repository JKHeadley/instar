# Side-Effects Review — Group: removing a machine pauses those known only through it, until you answer

**Version / slug:** `group-a-removal-asks-about-the-ones-behind-it`

**Change class:** correction — corrects: observed: Reading the code on 30 December 2026 showed that removing a machine only printed the names of the machines it had introduced; they stayed active and the owner was never asked about them.; On 30 December 2026 a whole test run was green only because two cases got a second try, although nothing was broken. — surface: removing a machine and two test files of the project

1. **Harm, one per member:** (1) A machine can come onto the list of an agent in two ways: the owner pairs it here, or a machine that is already on the list passes it on. When the owner removed a machine, those it had passed on stayed active, and only the command line printed their names. This was found by reading the code; no case on a real machine is known. (2) Two tests looked for a result after a fixed moment. When the computer stood still in that moment, they reported a fault that was none. After such a run the main version has to be checked again in full at the next restart, which takes more than half an hour.
2. **Smallest change:** (1) The write that removes a machine also puts the machines that rest only on it on hold, and the owner answers Keep or Remove for each. LIVE: with the installation; no machine is paused by the installation itself, only a removal made afterwards does that. (2) The two test files wait for the event itself, and the function that asks the Codex program for its models takes an optional limit that only a test passes. LIVE: with the landing, for the tests only.
3. **Left out:** (1) Pairing, the swap of an old machine for a new one, the way the leading machine passes on its list, and every machine that was paired here directly. Machines behind an earlier removal stay active; the page only names them. (2) The fixed waits in other test files; a rule that every run checks refuses new ones already. The limit of 2.5 seconds in the product stays.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| When you remove a machine, the machines known only through it wait for your answer | group-a-removal-asks-about-the-ones-behind-it.md | upgrades/side-effects/a-removal-asks-about-the-ones-behind-it.eli16.md |
| Two tests wait for the event itself | group-a-removal-asks-about-the-ones-behind-it.md | upgrades/side-effects/a-removal-asks-about-the-ones-behind-it.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they share no file, and the second one only makes tests wait for what they look for, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the removal of a machine no setting is added. For the two tests a revert does.

## Side-effects questions

1. **Over-block:** A machine that waits gets no secrets, no work and no answer to its signed requests until the owner says Keep or pairs it here, also when it is a good one. None. The product keeps its limit.
2. **Under-block:** A machine with an older version holds nobody until it is updated. For the cases that were not red in the old form under this load the change only removes the fixed moment; it does not prove a repair.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The answer Keep or Remove needs the PIN of the dashboard and counts only for the machine, the key and the removal that were shown. No new authority. The two tests decide nothing outside a test run. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An older copy of the list cannot undo a hold, and a removal that arrives from another machine holds here too. The two test files are changed by no other member.
6. **External surfaces:** A card for each waiting machine on the Machines page, one row for each removal in Needs you, two new routes, and the text of the command that removes a machine; None; tests, and one optional value that no product code passes.
7. **Multi-machine posture:** Each machine works out for itself who waits, from the shared list and from its own record. On a single machine nothing changes. The two tests run on the computer that tests.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the additional entries about paused machines are ignored. A machine that waited at that moment stays pending until it is paired again. After a revert the two tests wait for a fixed moment again.

## Framework generality

The list of machines belongs to the server and is the same for every agent program. The two tests check parts of the server that are the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the 31 planned cases of the 328 fail; 15 of them fail on their assertion and are the proof, the others cannot run without the new parts. With it all 5030 cases of the 268 named files pass; 2 more are switched off in main itself.
- Under a computer that was made to stand still again and again every case of both files ran 20 times in the new form, none red. In the old form two cases of the relay test were red in all 20 runs.

## 6b. Operator-surface quality

The Machines page gets a card for each waiting machine, and Needs you one row for each removal. No page for the two tests.

## 6c. Delight the user

When you remove a computer, you also decide about those that came with it.

The pictures come from a real browser with invented content.

The Machines page after a removal, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/waiting-machines/before-machines-390.png
- After: upgrades/side-effects/shots/waiting-machines/after-machines-390.png

- Before: upgrades/side-effects/shots/waiting-machines/before-machines-1280.png
- After: upgrades/side-effects/shots/waiting-machines/after-machines-1280.png

The same page when the key of the waiting machine cannot be read, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/waiting-machines/before-unread-390.png
- After: upgrades/side-effects/shots/waiting-machines/after-unread-390.png

- Before: upgrades/side-effects/shots/waiting-machines/before-unread-1280.png
- After: upgrades/side-effects/shots/waiting-machines/after-unread-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. A paused machine waits for the owner without an end; nothing is removed by time. The two tests end as soon as the event is there.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - When you remove a machine, the machines known only through it wait for your answer: 2026-12-24 #5131 "The machine list keeps where an entry came from"; 2026-12-26 #5362 "On the pairing page, Check again brings Remove back"; 2026-12-27 #5441 "Pairing asks whether the new machine replaces an old one".
  - Two tests wait for the event itself: 2026-12-23 #5017 "Two tests wait long enough for their stand-in program to start"; 2026-12-24 #5140 "The deadline boundary of the opening read runs on a made clock"; 2026-12-30 #5719 "Tests do not blame the program for a short stop".
- **Differs:** One write for all removals was there, and so was the state pending; now that write also pauses what rests on the removed machine. The two tests were there; now they wait for the event.

## Constitution check

Checked for each change by 30 December 2026 (one check for the removal of a machine; one check for the two tests), every run completed; every point is answered in the member's record: One completed check for the removal of a machine with three possible points, each answered in the record, One completed check for the two tests with three remarks: two changed the papers, one is kept with a reason.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/waiting-machines/before-machines-390.png, upgrades/side-effects/shots/waiting-machines/after-machines-390.png, upgrades/side-effects/shots/waiting-machines/before-machines-1280.png, upgrades/side-effects/shots/waiting-machines/after-machines-1280.png, upgrades/side-effects/shots/waiting-machines/before-unread-390.png, upgrades/side-effects/shots/waiting-machines/after-unread-390.png, upgrades/side-effects/shots/waiting-machines/before-unread-1280.png, upgrades/side-effects/shots/waiting-machines/after-unread-1280.png. Before, the page says that both machines are answering and names no other. After, a card stands above the machines for each one that waits, for example Keep Pond House? with the reason and the buttons Keep and Remove. When its key cannot be read, the card says that Pond House cannot be checked and has no buttons. All names in the pictures are invented.

## Member: When you remove a machine, the machines known only through it wait for your answer

- **Harm:** A machine can come onto the list of an agent in two ways: the owner pairs it here, or a machine that is already on the list passes it on. When the owner removed a machine, those it had passed on stayed active, and only the command line printed their names. The owner was not asked. This was found by reading the code. No case on a real machine is known.
- **Smallest change:** the write that removes a machine also puts the machines that rest only on it on hold, and the owner answers Keep or Remove for each.
- **Left out on purpose:** pairing, the swap of an old machine for a new one, the way the leading machine passes on its list, and every machine that was paired here directly.

### Summary of the change

heldMachines.ts works out who waits; it reads nothing and writes nothing itself. IdentityStore.ts writes the holds with the removal, checks an answer under the same lock and carries it out. MachineIdentity.ts gives every reader the list with the holds in it. The routes and the page ask the owner.

### Decision-point inventory

One is added: whether a machine rests only on a removed one. It follows from recorded facts: who passed it on, whether it was paired here, and whether the other was removed or swapped. The wording of a reason is never read.

### 1. Over-block

A machine the owner wants to keep is paused until the owner answers. That is the purpose; the page and Needs you ask at once, and one tap with the PIN ends it.

### 2. Under-block

Machines that were removed before this version do not say why. Those behind them stay active and are only named on the page. A machine with an older version does not hold anybody.

### 3. Level-of-abstraction fit

Simplest sound route: the write that removes a machine. All ways of removing pass through it, so none can forget the others.

### Framework generality

The list of machines belongs to the server. The rule is the same for every program a session runs in.

### 4. Signal and authority

No new authority. The owner removes and keeps machines, as before; the answer needs the PIN of the dashboard. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is asked.

### 5. Interactions

A swap when a new machine is paired is marked as a swap and pauses nobody. The share of PIN attempts of each machine goes on counting a waiting machine, which only makes the shares smaller. A waiting machine that is paired here directly is active at once.

### 6. External surfaces

The Machines page shows a card for each waiting machine. Needs you shows one row for each removal. Two routes are new: GET /identity-recovery/waiting-machines and POST /identity-recovery/waiting-machines/:machineId, the second with the PIN. `instar machines remove` says who is paused and where to answer.

### 6b. Operator-surface quality

The owner sees one card for each machine, with its name in the question, one reason and two buttons. There is nothing to look up and no id to compare. When no answer is possible yet, there are no buttons, and the card says what settles it.

**Agent proposes, operator approves:** the pause is set by the removal the owner made. Keep and Remove belong to the owner alone and need the PIN; no session can answer.

### 6c. Delight the user

Eight pictures with invented names show the page before and after, at 390 and 1280 pixels: two machines that wait, and one whose key cannot be read. Before, the page said nothing about either.

1. Clear visual hierarchy: the questions stand above the list of machines, each with an amber dot and the name first.
2. One obvious next action: Keep is the filled button, Remove the quiet one beside it.
3. Calm spacing and type: the cards use the form the page already has for a stopped repair.
4. No internal ids or raw formatting: names and plain words only.
5. At 390 pixels the sentence and both buttons fit the width.

Two machines that wait, invented names. Phone

- Before: upgrades/side-effects/shots/waiting-machines/before-machines-390.png

![Before: Two machines that wait, invented names. Phone](shots/waiting-machines/before-machines-390.png)

- After: upgrades/side-effects/shots/waiting-machines/after-machines-390.png

![After: Two machines that wait, invented names. Phone](shots/waiting-machines/after-machines-390.png)

Two machines that wait, invented names. Computer

- Before: upgrades/side-effects/shots/waiting-machines/before-machines-1280.png

![Before: Two machines that wait, invented names. Computer](shots/waiting-machines/before-machines-1280.png)

- After: upgrades/side-effects/shots/waiting-machines/after-machines-1280.png

![After: Two machines that wait, invented names. Computer](shots/waiting-machines/after-machines-1280.png)

A machine whose key cannot be read, invented names. Phone

- Before: upgrades/side-effects/shots/waiting-machines/before-unread-390.png

![Before: A machine whose key cannot be read, invented names. Phone](shots/waiting-machines/before-unread-390.png)

- After: upgrades/side-effects/shots/waiting-machines/after-unread-390.png

![After: A machine whose key cannot be read, invented names. Phone](shots/waiting-machines/after-unread-390.png)

A machine whose key cannot be read, invented names. Computer

- Before: upgrades/side-effects/shots/waiting-machines/before-unread-1280.png

![Before: A machine whose key cannot be read, invented names. Computer](shots/waiting-machines/before-unread-1280.png)

- After: upgrades/side-effects/shots/waiting-machines/after-unread-1280.png

![After: A machine whose key cannot be read, invented names. Computer](shots/waiting-machines/after-unread-1280.png)

### 7. Multi-machine posture

This is about several machines of one agent. Each machine works out for itself who waits, from the shared list and from its own record. A removal that arrives from another machine holds here too. An older copy of the list cannot undo a hold. A machine with an older version goes on as before until it is updated. On a single machine nothing changes.

### 8. Rollback cost

Revert the commit. The additional entries in the record of keys and in the list are ignored by the version before. A machine that waited at that moment stays "pending" there until it is paired again.

### Conclusion

Removing a machine now asks about everything that came with it, and nothing is lost while the owner decides. No timer and no request to another machine is added. Who waits is worked out from two local files whenever the list of machines is read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A question ends with Keep, with Remove, or when the machine is paired here directly. It stays open until then.

### Evidence pointers

tests/unit/held-machines.test.ts, tests/unit/console-machines.test.ts, tests/unit/console-needs-first-screen.test.ts, tests/unit/machine-remove-names-learned.test.ts, tests/unit/needs-owner-source-adapters.test.ts, tests/integration/identity-reannounce-routes.test.ts, tests/e2e/machine-self-assertion-lifecycle.test.ts. No timer and no request to another machine is added. Who waits is worked out from two local files whenever the list of machines is read.

### Seen before

- **Searched:** every place that removes a machine, every place that reads the list of machines, the record of keys and removals, the Needs-you list and the Machines page.
- **Found:** one write that all removals pass through, and a list that already names for each machine who passed it on.
- **Used again:** that write, the state "pending" that every reader already treats as not active, the PIN unlock of the page, and the card form of the Machines page.
- **Differs:** what this machine itself knows about a pairing is now kept in its own record of keys, which never leaves it. The list itself can be merged with an older copy of another machine.
- **Honest limit:** machines removed before this version do not say whether they were removed or swapped. Those behind them stay active; the page only names them.

### Constitution check

One completed run on the final record on 31 December 2026 at 00:55 Pacific, 113 standards, 3 possible points, answered here:

- **The answer needs the PIN (The Owner Needs Only a Phone and a Face or Fingerprint):** Keep and Remove decide which machines belong to the agent. The other decisions about machine identities on this dashboard need the same unlock, and this change uses it as it stands. It is asked once and then holds for a while, so several machines take one PIN. The question is two taps on a phone otherwise. An unlock by face for this kind of decision would have to come for all of them together, not for this card alone.
- **A machine with an older version does not hold anybody (Cross-Machine Coherence Under Degraded Conditions):** true until it is updated, and written in this record. It is what every machine does today, so nothing gets worse meanwhile. After the update such a machine works out the same holds by itself from the removal it already has in its list, when that removal was made by a machine with this version. No second answer to the same question can come from the older one, because it does not ask.
- **A waiting machine still counts when the attempts for the PIN are divided (Judgment Within Floors):** it counted before it was paused, so nobody has fewer attempts than before the removal. These attempts are only for a browser the agent does not know yet. The count falls when the owner removes the machine. Taking it out at once would raise the share of the others before every machine knows about the pause, and the sum could then go over the fixed limit.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS on the code

1. The design was read before the code was written. The reader asked for the difference between a removal and a swap as a recorded fact, for one durable write, and for a hold that a merge or a restart cannot undo.
2. The first code reading was returned with four points. A command that could end a hold without the owner is gone. An answer that came too late is refused and changes nothing. A pairing and Keep answer for one machine alone. The page and the route name the removal the question is about.
3. The second reading was returned with one point: a key that cannot be read counted as equal to another one that cannot be read. Such a machine now stays on the page without a question, and no answer counts. Three cases and the case with a running server hold this.
4. The third reading is the PASS. The reader compared the differences with Git and read the cases; the reader ran none of them.
5. After that two small things changed. The two buttons of the page stand on the left, in a row the page already uses. The new file is entered in the list that says which files the evidence for the delivery path does not cover, with its reason; that list holds no running code. The reader compared both and the PASS holds; one word in the reason was corrected as the reader asked.
6. Known limit: machines removed before this version do not say whether they were removed or swapped. Those behind them stay active and are named.

The eight pictures were **opened by a second reviewer**, Instar Dashboard Makeover, who did not build the change, on 31 December 2026: before-machines-390.png, before-machines-1280.png, before-unread-390.png, before-unread-1280.png, after-machines-390.png, after-machines-1280.png, after-unread-390.png, after-unread-1280.png. Before, the page says nothing about these machines. After, Pond House and Mill each say why they are paused, and both pairs of Keep and Remove are fully visible above the navigation of the phone. When the key cannot be read, the card names pairing again as the way out and offers neither choice.

Tier 1. Runtime file: src/core/heldMachines.ts, src/core/IdentityStore.ts, src/core/MachineIdentity.ts, src/core/AppRecordSignatures.ts, src/core/leaseLiveness.ts, src/core/types.ts, src/commands/machine.ts, src/commands/server.ts, src/server/routes.ts, src/server/needsRoutes.ts, src/server/ownerNeedsSources.ts, src/server/CapabilityIndex.ts, src/data/stageBCertifiedSet.ts, src/data/awareness/machine-replacement.md, dashboard/console/machines-model.js, dashboard/console/machines.js, dashboard/console/needs-model.js. Test file: tests/unit/held-machines.test.ts, tests/unit/console-machines.test.ts, tests/unit/console-needs-first-screen.test.ts, tests/unit/machine-remove-names-learned.test.ts, tests/unit/needs-owner-source-adapters.test.ts, tests/integration/identity-reannounce-routes.test.ts, tests/e2e/machine-self-assertion-lifecycle.test.ts.

- **Harm removed.** A machine can come onto the list of an agent in two ways: the owner pairs it here, or a machine that is already on the list passes it on. When the owner removed a machine, those it had passed on stayed active, and only the command line printed their names. The owner was not asked. This was found by reading the code. No case on a real machine is known.
- **Smallest change.** The write that removes a machine also puts the machines that rest only on it on hold, and the owner answers Keep or Remove for each.
- **Left out on purpose.** Pairing, the swap of an old machine for a new one, the way the leading machine passes on its list, and every machine that was paired here directly.
- **Over-block and under-block.** A machine that waits is treated like one that is not active: it gets no secrets, no work and no answer to its signed requests until the owner says Keep or pairs it here.
- **Failure.** The holds are written before the removal changes the chain, in the same step. If the record of keys is damaged, who waited goes on waiting and nothing counts as paired here. A machine never puts itself on hold, whatever a merged list says.
- **Does the server wait?** A paused machine waits for the owner, without an end. Nothing is removed by time.
- **Layer and authority.** No new authority. The owner removes and keeps machines, as before; the answer needs the PIN of the dashboard. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several machines of one agent. Each machine works out for itself who waits, from the shared list and from its own record. A removal that arrives from another machine holds here too. An older copy of the list cannot undo a hold. A machine with an older version goes on as before until it is updated. On a single machine nothing changes.
- **External surfaces.** The Machines page shows a card for each waiting machine. Needs you shows one row for each removal. Two routes are new: GET /identity-recovery/waiting-machines and POST /identity-recovery/waiting-machines/:machineId, the second with the PIN. `instar machines remove` says who is paused and where to answer.
- **Rollback.** Revert the commit. The additional entries in the record of keys and in the list are ignored by the version before. A machine that waited at that moment stays "pending" there until it is paired again.
- LIVE: on with the installation. No machine is paused by the installation itself; only a removal made afterwards does that.

### Seen before

- **Searched:** every place that removes a machine, every place that reads the list of machines, the record of keys and removals, the Needs-you list and the Machines page.
- **Found:** one write that all removals pass through, and a list that already names for each machine who passed it on.
- **Used again:** that write, the state "pending" that every reader already treats as not active, the PIN unlock of the page, and the card form of the Machines page.
- **Differs:** what this machine itself knows about a pairing is now kept in its own record of keys, which never leaves it. The list itself can be merged with an older copy of another machine.
- **Honest limit:** machines removed before this version do not say whether they were removed or swapped. Those behind them stay active; the page only names them.

### Constitution check

One completed run on the final record on 31 December 2026 at 00:55 Pacific, 113 standards, 3 possible points, answered here:

- **The answer needs the PIN (The Owner Needs Only a Phone and a Face or Fingerprint):** Keep and Remove decide which machines belong to the agent. The other decisions about machine identities on this dashboard need the same unlock, and this change uses it as it stands. It is asked once and then holds for a while, so several machines take one PIN. The question is two taps on a phone otherwise. An unlock by face for this kind of decision would have to come for all of them together, not for this card alone.
- **A machine with an older version does not hold anybody (Cross-Machine Coherence Under Degraded Conditions):** true until it is updated, and written in this record. It is what every machine does today, so nothing gets worse meanwhile. After the update such a machine works out the same holds by itself from the removal it already has in its list, when that removal was made by a machine with this version. No second answer to the same question can come from the older one, because it does not ask.
- **A waiting machine still counts when the attempts for the PIN are divided (Judgment Within Floors):** it counted before it was paused, so nobody has fewer attempts than before the removal. These attempts are only for a browser the agent does not know yet. The count falls when the owner removes the machine. Taking it out at once would raise the share of the others before every machine knows about the pause, and the sum could then go over the fixed limit.

### Framework generality

The list of machines belongs to the server. The rule is the same for every program a session runs in.

## Member: Two tests wait for the event itself

### Three questions

1. **Harm removed, and how often:** on 30 December 2026 a whole test run was green only because two cases got a second try. Nothing was broken: the computer had stood still for a moment. After such a run the next restart has to check the main version again in full, which takes more than half an hour. One of the two files needed a second try on two earlier days as well.
2. **Smallest change:** two test files, and one optional value on the function that asks the Codex program for its models.
3. **Left out on purpose:** the fixed waits in other test files. None of them is known to have made a run red for this reason and still be open, and a rule that every run checks (test-fixed-wait-ratchet) already refuses new ones. The limit of 2.5 seconds in the product stays.

### What is known and what is inferred

- Where a case proves that nothing arrives, or counts an exact number, a fixed wait remains. It can only make such a case pass too easily, never fail.
- The new case shows that the product does not give up before 2.4 seconds and then goes on without the list. A longer limit in the product would not turn it red.
- A real fault in one of these waits shows after seconds instead of at once.

### What changes

- **The relay test waits for the message itself:** 29 fixed waits in front of an expected message became a wait that ends when the message is there, with a limit for the case that it never comes. Where an exact number counts, the short wait stays behind it.
- **One closing step:** 23 fixed waits at the ends of cases are now one step after each case. It closes every connection the case opened and goes on when the server has counted them all out.
- **The model list test gives its stand-in program more time:** the function that asks the program takes its limit as an optional value. The test passes a longer one. The product passes none and keeps its 2.5 seconds, and a new case checks that the program gets no less.

### 1. Over-block

None.

### 2. Under-block

None known beyond the limits above. No case is gone and no comparison is weaker.

### 3. Level-of-abstraction fit

In the two test files. The optional value belongs to the function that starts the program, because only there the limit is known.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None. The one place in the product that asks for the models passes no limit.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a test that fails without a fault in the product is repaired, not repeated. Required outcome: both tests give the same result on a computer that stands still for a moment as on a quiet one. Failure prevented: a green run that needed a second try, and the extra full check behind it. Guard: a wait for something expected ends with that thing and not with the clock. The product limit of 2.5 seconds is the existing one and is not changed; the longer limit of the test is 20 seconds times the factor for busy computers, and only ends a program that hangs.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code, and a value inside one call.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier repairs of tests with fixed waits and of stand-in programs, by the names of both files and by meaning over landed changes and orders
- **Nearest record:** the landed change of 24 December 2026 that made nine tests wait for the event instead of a fixed time
- **Found:** its helper for limits on a busy computer is used here again
- **Differs:** here the closing of a case is waited for as well, and the stand-in program is measured against a limit of the product.

### Constitution check

One run on 30 December 2026: 113 standards checked, three remarks. Two changed these papers, one is kept with a reason.
- **Verify the State, Not Its Symbol:** taken. The new case proves that the program gets no less than its time, not an exact end. The words here now say only that. The value itself is unchanged in the source.
- **No Deferrals:** taken. The words sounded as if a known repair were put off. No repair of another file is known to be open for this reason, and an existing rule already refuses new fixed waits.
- **Judgment Within Floors:** kept. The 2.5 seconds are older than this change and stay as they are. The limit of the test does follow the load of the computer, through the shared helper, and it only ends a program that hangs.

### Second-pass review

**Reviewer:** Jobs and Projects (non-author) read all three files in the commit itself and compared the relay test line by line. CODE PASS (30 December 2026): no case and no assertion is missing, the fixed wait still stands wherever a case counts an exact number or proves that nothing arrives, and the closing step hides nothing the old test would have shown.
