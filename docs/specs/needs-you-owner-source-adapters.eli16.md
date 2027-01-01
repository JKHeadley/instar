# Needs-you Owner Source Adapters, explained simply

## What this is about

Justin's Needs-you list is meant to show only things he personally has to do: approve something, enter a password or key, or do a physical step like typing a code from his phone. Right now it also shows a lot of noise. It shows agent repair work, "this project looks done" confirmations, and backup warnings the agent can fix itself.

A filter that removes the noise was already built (pull request 3866), but it is switched off. Before switching it on, we replayed Justin's real list against it. The filter removed the noise correctly, but it also hid some real requests: a project's open question for him, a card waiting for his approval, and possibly a sign-in only he can finish. That happens because the filter only lets through items from sources that have been taught to prove "this is a real request for the owner". Today only one source has been taught that.

## What this spec does

It switches the filter on one source at a time. Every kind of item ends up in one of three places:

- **Finish it right here.** For kinds that already have a button the owner's phone or Mac can use, the item shows in Needs you with that button. That covers a GitHub approval only Justin can give (only if its review passed, its checks are green and it is not on hold), a question or approval on a Work Board card, a change to what the agent is allowed to do, and a sign-in that only needs him to approve a prompt on his phone.
- **Hidden, because it is agent work or noise.** Repair work the agent can do itself, backup warnings, "this project looks done" confirmations, and the agent's own coordination requests. These still show on their own pages; they just stop crowding Justin's list.
- **Left exactly as it is today.** Real requests from kinds that do not have a phone or Mac button yet (for example a standing permission request, a document waiting for his decision, a password request, a learned skill waiting for his OK, or a spending switch) keep their current link, unchanged. Each of those kinds has a named owner and a date for getting its own button, and then it moves to "finish it right here".

Every check also has tests proving it does not let through something that is not a real request: a change whose review failed, a question written by the wrong session, or a request that was already answered.

## What changes on which device

On Thursday the server stops sending the noise to every device, including the Mac and iPhone apps Justin already has installed, because hiding something needs no new button. Everything real, and anything the filter is unsure about, keeps showing exactly as today, with its current link. The "finish it right here" buttons need a new version of the Mac and iPhone apps; until that version is installed, those items keep their current links too.

## How we decide to switch it on

Before switching it on, Project Alignment (the session that checks each project against its purpose) replays Justin's live list row by row. It marks each row real or not real from the source's own records and checks what the filter would do. It checks this on every kind of device Justin uses, with the app versions he has installed. The switch happens only if no real request would be lost on any of them, every hidden item is proven not to be a request, nothing breaks or comes back empty, and every source could be checked. The Chief of Staff (the session that coordinates all of Echo's projects) decides the switch. Turning it off brings back the old list after a restart of the server, and no data changes either way.

**Now:** the filter is on for every agent. In a check of one agent's real list nothing was left out without a reason. Needs You leaves out sign-ins the computer handles itself and sign-ins for accounts marked for someone else to handle. That mark covers the account wherever it is used. Each computer that can show the list needs its own copy. If the computer cannot read the record, it ignores the mark. If it can read the record but cannot make sense of the end date, the request stays hidden until the entry is fixed.

**How we keep checking:** the agent compares the list without the filter and the list with it. If everything could be read, every item that was left out has a reason, and no card that waits for the person was hidden, it writes down one line with numbers only: how many items there were and how many were left out. No titles are written down. The last step of the rollout needs at least one such line within seven days. The line does not prove that each reason was the right one. A daily look at the list and a separate benchmark still check that.
