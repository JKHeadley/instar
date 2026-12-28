---
title: The Work page
description: Read project updates, answer requests and understand what the project status and card labels mean.
---

Open **Work** in the web console to check progress and see what needs your decision.
A **project** tracks a longer effort. A **card** covers
one piece of work or a question. The owner can also check projects on a paired phone using
the [Instar app](/features/apps).

## Projects

Every project is one row with its name and its state in words. What needs you comes first. Paused
and finished projects are folded away at the bottom, under "Paused" and "Finished".

Tap a row to open the project. Depending on the project, you can see its goal, what counts as
done and progress such as “2 of 5 done”. You can also find the latest report, the last and
next check times, related cards and a link to the project conversation.

## What the words mean

| You see | It means |
|---|---|
| "Moving" | The newest check saw something new, or there was a message or work in the last day. |
| "Quiet since" and a day | The agent has seen no activity for at least a day. |
| "Stalled" or "Stalled since" and a day | A check found the project stuck, or a step is still open and nothing has changed for two check intervals. The inactivity threshold is at least two days. |
| "Paused by you since" and a day | You paused it. The opened row shows when, and your own words. |
| "Paused since" and a day | Its project record says it is paused. |
| "Waiting on you" | It cannot be finished without you. The row says what for. |
| "All steps waiting" | Every next step waits for something, so it is not called progress. |
| "Waiting on us until" and a day | The agent has to finish its part before it asks you. |
| "Couldn't check" and a reason | The page does not know how it stands, and says why. |

### Other project updates

- **Held** means a repair needs to go in first.
- **Drifting** means the work appears to be moving away from the goal.
- **Says it’s done, not confirmed yet** means a report of completion still needs confirmation.
- **I stopped retrying** means the agent restarted the project without progress or reached its
  restart limit. Open the project to see what needs attention.
- **Restarted by you** and a date show when you started the project again.

Some projects are listed but not checked. Their state goes by the last message and the last work in
the conversation, and the opened row says that this does not confirm that work was completed.

## The line "Last worked on"

An opened project can show “Last worked on” with a time and a short sentence. It comes from the
conversation’s current goal or latest summary. Use it to see what the agent was doing. Check
the project status to see whether the work is complete.

The line appears only for work from the last three hours, only for projects that live in a Telegram
topic, and not for paused or finished ones. A project without the line may still be fine. Go by its
state.

## Cards

The page groups cards by who needs to act.

- **Waiting on you** lists requests for approval, answers or sign-off. You may see separate
  groups for cards waiting for your approval and cards waiting for a reply.
- **With the agent** lists work the agent has taken on.
- **Waiting on others** means somebody else needs to act first.
- **Done** and **Archived** contain closed cards. Tap a group to expand it.

Tap a card to see what is needed, why it needs you, when it counts as done, and its conversation.

## Needs you

"Needs you" is the one list of everything that waits for you. It sits above "Conversations" and
"Work", closed to a single line such as "Needs you · 3". Open it to see each request and go to the
place where you settle it.

Alongside cards, you may see sign-ins, permission requests and documents awaiting your decision.
A plus sign after the number means something could not be checked, so there may be more.
If everything was checked and nothing waits, the line goes away.

## What you can do here

**With a project**

- The owner can choose **Ask for an update** to request a check now or on the next round.
  This needs no extra confirmation.
- **Open the project conversation** takes you to the discussion.
- On the owner’s phone, you can pause or resume a project, check the points only you can judge
  and finish the project. Confirm each change on the phone. If any points still need your check,
  review them before choosing **Finish**.

**With a card**

The actions you see depend on the card and its current state.

- **Approve** allows work on the card you reviewed. If the proposed work changes, the agent
  may need your approval again.
- **Answer** replies to the question.
- **Confirm done** signs off on the result. **Reopen** sends it back.
- **Put on hold** pauses the work until you choose **Release hold**.
- **Done** or **Not important** closes a card with a short note from you. A card still awaiting
  approval can be dismissed as **Not important**. You cannot mark it done yet.

Check what your decision covers before confirming it. The console may ask for your dashboard PIN
or let you confirm on your phone. Some cards must be approved in the iPhone app with Face ID or
your passcode.

**When approval is required**

In Work settings, choose **Wait for my OK on every card** or **Only outward cards wait**.
With the second option, internal cards can start without your approval. Cards that send
something outside your team or spend money still wait for you.

## Who sees what

Project names are shown only to the owner. A team member or guest who opens the list on their own
phone gets no projects, and sees only the cards they may read.

## If the page looks empty

Projects and cards are two switches, and an agent can have either one off. The page then says "The
work board is not switched on for this agent." or "Project tracking (the Chief of Staff) is not
switched on for this agent." If only a part could not be read, the page names that part instead of
showing an empty list.

## For developers

| Feature | Routes |
|---|---|
| Projects | `GET /work/projects`, `GET /mobile/work/projects`, `POST /work/projects/check` |
| Project actions on the phone | `POST /mobile/work/projects/pause`, `POST /mobile/work/projects/done-item`, `POST /mobile/work/projects/finish` |
| Cards | `GET /work-board`, `GET /work-board/cards/:id`, `POST /work-board/cards/:id/tap`, `POST /work-board/settings` |
| Needs you | `GET /needs`, `GET /mobile/needs` |

The switches are `chiefOfStaff.enabled` and `workBoard.enabled`. The design is described in
[Work Board](/architecture/work-board) and [Chief of Staff](/architecture/chief-of-staff).
