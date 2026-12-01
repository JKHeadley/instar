# Re-creating the Owner's Conversation Groups in the Fresh Sync Group — Plain-English Overview

> The one-line version: when we start a fresh sync group for all five machines, a small tool re-creates the 21 conversation groups the owner set up by hand, and nothing can start the fresh group until he approves it with Face ID on his own phone.

## Why this is needed

The old sync group can't be repaired, so the plan is to start a fresh one with all five machines. A fresh group finds every conversation again by itself, and no messages are lost. What it can't find by itself is the owner's own work: between 16 and 19 November he made 21 groups, each with a name and one Telegram conversation as its main conversation. Those decisions are still on the MacBook, and this tool replays them so he never has to rebuild them.

## What happens, in order

1. First, a hold is put on every machine so nothing can start a fresh group by accident. Then the tool reads the owner's decisions on the MacBook and turns them into a plan: each group's name and its conversation. It changes nothing else. If any decision looks different from what it expects, it stops rather than guess. The plan is sent, locked so only the leading machine can read it, to the machine that will start the fresh group.
2. The owner gets one request in the Instar app, under "Changes to approve". It reads "Start a fresh Conversations group and re-create your 21 conversation groups", followed by which machines, and every group's full name and conversation. What he approves is exactly what he sees: if anything would be cut off on the screen, the request isn't sent at all. He approves it with Face ID. If he declines, or doesn't answer in time, the hold is lifted and nothing else has changed.
3. Only then are the old files and keys set aside, with each machine's server stopped (kept, never deleted). The other machines stay stopped while the leading machine restarts first, so it keeps the lead, and then the rest come back. If anything goes wrong before the fresh group is started, everything is put back exactly as it was. Once the fresh group exists, it is never undone automatically, because new work may already be in it.
4. The machine that leads the group starts the fresh group using his approval, waits until each conversation has been found again, and re-creates the 21 groups one step at a time, checking each step landed. If it's interrupted, running it again carries on without making duplicates.
5. He gets a report of what was re-created. Anything that couldn't be done yet is tracked and retried, not forgotten.

Expect a wait of about half an hour after his approval, with all five machines online.

## The safeguards

- **Only his paired phone's key counts.** It must be the key on the phone he paired and accepted, approved from his own phone or his private chat. One honest limit: the server can't independently prove the key is on a phone, because the app has no Apple device attestation yet. It relies on the owner having accepted that key on a device he holds. That is the same trust every paired device already has. The dashboard PIN can't approve this, and nor can a phone that was approved with the PIN, a computer, or the Telegram approval code. His Face ID signature is stored and checked again every time the run starts or resumes. Tests prove each of these is refused.
- **Nothing can start the fresh group by accident.** The hold means no ordinary visit to Conversations can start it, on any machine.
- **Bound to exactly what he saw.** The approval covers the exact plan, the exact machines, and expires after a day. Each step is checked against the plan, so the approval can't be used for anything else.
- **Rehearsed first.** The whole flow is rehearsed with a test phone and throwaway agents before the owner is asked, so he isn't the first to try it.
- **Nothing is lost.** The old files and keys are set aside, so the old group can be restored.

One honest limit: after the fresh group exists, ordinary everyday changes on the dashboard still work with the PIN, as they do today. Only starting the fresh group and this re-creation are phone-only.
