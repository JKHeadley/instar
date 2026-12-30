- **Harm:** a notice that something is wrong said what, but not where. Almost every notice about a fault carried no link. The person had to look for the computer or the conversation.
- **Smallest change:** one link in each of the five texts: the notice about a disk opens the page of that computer, the other four open their conversation or the message. The notice about a disk is also shorter, and the page it opens says how much space there is.
- **Left out on purpose:** no new kind of notice, no new check of messages, no new setting. What uses the most space on a computer is the next change, S2405.

# Side-Effects Review — Group: a notice about a fault leads to its place

**Version / slug:** `group-a-fault-notice-leads-to-its-place`

**Change class:** correction — corrects: observed: almost every notice about a fault carried no link to the thing it spoke of — surface: notices about a fault in Telegram

## Summary of the change

messageLinks.ts gets one small function that adds the address of a conversation or a message to a notice and gives the text back unchanged when it cannot. The disk notice gets its short words and the address of the page of the computer. The disk watcher no longer tells the stage in between. machines.js reads the storage of every computer and shows it first.

## Composition

The single member is upgrades/side-effects/a-fault-notice-leads-to-its-place.md, with its plain record upgrades/side-effects/a-fault-notice-leads-to-its-place.eli16.md and its release fragment upgrades/next/a-fault-notice-leads-to-its-place.md.

## Decision-point inventory

Which page or conversation a notice opens, and when a shortage is told.

## 1. Over-block

The stage between low and full is no longer told. It stays in the record, and the cleaning becomes more frequent there.

## 2. Under-block

A notice whose place has no address goes out without a link, as before.

## 3. Level-of-abstraction fit

Simplest sound route: the place where a notice is written knows what it speaks of. A check of finished messages would have to guess it.

## Framework generality

A session that is quiet or has lost its connection may run any framework. The notice speaks of its conversation only.

## 4. Signal and authority

It gives no new authority. Links open pages the person may open anyway, and nothing is deleted that was not deleted before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The rule about quiet hours and the choice which notices are pushed stay as they are. The late promise keeps one text for its reservation, its proof of origin and its delivery.

## 6. External surfaces

Five notices in Telegram, one row on the page of a computer, and one paragraph in the notes an agent reads about disk space.

## 6b. Operator-surface quality

The page of a computer gets one row, “Storage”, as the first row under “How it’s doing”. It says how much is free, what was cleared in the last day, and whether uploads are refused. Nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

## 6c. Delight the user

A person who gets a notice about a full disk taps it and stands on the page of exactly that computer, with the answer in the first row.

1. Clear visual hierarchy: storage comes first, because the notice was about it.
2. One obvious next action: none is needed, and the notice says so.
3. Calm spacing and type: the row looks like the rows around it.
4. No internal ids or raw formatting: the computer is shown by its name, and the amounts are in GB.
5. On a phone the row wraps inside its column.

The pictures show invented computers.

The page of a computer. Phone

- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-390.png

![Before: The page of a computer. Phone](shots/a-fault-notice-leads-to-its-place/before-390.png)

- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-390.png

![After: The page of a computer. Phone](shots/a-fault-notice-leads-to-its-place/after-390.png)

The page of a computer. Computer

- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-1280.png

![Before: The page of a computer. Computer](shots/a-fault-notice-leads-to-its-place/before-1280.png)

- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-1280.png

![After: The page of a computer. Computer](shots/a-fault-notice-leads-to-its-place/after-1280.png)

## 7. Multi-machine posture

The computer that is awake posts for all of them, and the link names the computer the notice is about. The page reads every computer through the existing route; one that does not answer has no reading.

## 8. Rollback cost

Reverting the commit brings the old texts back. The kept state is read as before.

## Conclusion

A notice about a fault now carries the way to its place, and it still goes out when there is none. To be looked at one week after the installation: how many notices about a fault went out, and how many of them carried a link.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. What was told about a shortage is kept in the state of the computer, so a restart repeats nothing, and the end of a shortage closes it.

## Evidence pointers

tests/unit/message-links.test.ts, tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/diskSteward-wholeDisk.test.ts, tests/unit/console-machines.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/integration/silently-stopped-trio-wiring.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts. To be looked at one week after the installation: how many notices about a fault went out, and how many of them carried a link.

## Seen before

- **Disk space:** the notice opens the page of that computer. When the dashboard has no public address at that moment, it goes out without a link.
- **Shorter words:** the name of the computer, the free and the total space in GB, whether files can still be uploaded, and whether space is being cleared. Everything else stands on the page.
- **At most three notices for one shortage:** when it begins, when the disk is full, when it is over. At the stage in between only the cleaning becomes more frequent.
- **Full a second time** is told again only after one whole day with enough room for uploads.
- **Connection lost, session quiet, message without an answer, promise past its time:** each opens its own conversation; the one about a message opens that message.
- **On the page of a computer** the first row says how much is free. Without a reading it says “no reading”, never zero, and a failed read never empties the page.
- **Limit:** a notice about a late promise that Telegram had taken before the update, but that was not yet marked as sent, may have its repeats refused, because the text has changed. After five tries it can be marked as undelivered although it arrived once.
- **Limit:** the general topic of a group has no address of its own, so a notice about it goes out without a link.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. All are answered here.

- **A warning without a path.** The change gives a path to notices that had none. Where no address exists, because the dashboard has no public address or the group topic has none, the notice still names the computer or stands in its conversation. Holding it back would be worse.
- **Three notices for one shortage.** One shortage could fill a conversation with the same text. Three are enough: it begins, the disk is full, it is over. A disk that fills quickly is not hidden: the notice that it is full is never delayed, also not by an earlier one that is still waiting to be sent.
- **A whole day before “full” is told again.** The day is the rule of the shortage itself: ups and downs within a day belong to one shortage. The page of the computer shows the state at every moment, and a refused upload says so itself.
- **Undelivered after five tries.** Right, and named openly as a limit. It can touch only a late promise that was on its way while the update was installed. How often the sending is repeated is not changed here.
- **Who may see it.** The page and its reading belong to the access of the owner, as today. Team members reach the agent through conversations. A link opens nothing for a person who may not open it already.

## Second-pass review

**Reviewer:** Claude Builder Four, not the author

**Verdict:** CODE PASS on 29 December 2026, read on 0d9e331a67bf088702b2c719c9240d9ae83602fe, and again on b9866a9e62debacdf532afcf092c53da434a43a9 and face5a5478db26e29652117f8ba52060239913ac, and carried over to 870686bdb7819bab648562e04ea7c0221705048e. The sealed head d57bca277f30b6971368d54d03b0313a2d35cd5c differs from it only in the design document: two landed changes entered as related work, and its stamp renewed.

1. The first head that passed did not build: two type errors in the function that adds a link. The repair names the two chat numbers instead of taking “the rest”. The behaviour is the same, and a missing number still ends in “no link”, never in a wrong one.
2. The last head differs only in two overview pages. They say now what the change does: three notices for one shortage, only more frequent cleaning at the stage in between, “full” a second time only after a day with room for uploads, and a notice without a link when the page has no public address.
3. The words of the notices were read by the session that looks after what reaches the owner, and passed on 29 December 2026.
4. This is a reading of the code. The test runs are listed apart.
5. The pictures have a reviewer of their own: Claude Builder Four, who did not write the change. All four were **opened by the reviewer** on 29 December 2026. Before, the page of a computer began with its state; now its first row is Storage, with the free space and the last clearing. At 390 and at 1280 pixels no text is cut off or covered. All names and figures in them are invented. The pictures do not show the notice itself with its link.
- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-390.png
- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-390.png
- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-1280.png
- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-1280.png

The change was laid on 609a513e because pull request 5672 had added a last argument to the same call. The reader compared every own line: only this one call differs, and the argument order is right. Each try has its own number and the number does not depend on the text, so one number can not go out with two texts.
