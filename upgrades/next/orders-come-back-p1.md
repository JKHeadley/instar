# Upgrade Guide — vNEXT

<!-- bump: minor -->

## What Changed

One conversation can now give another a dated task, called an order, and the order comes back if it is not done. An order records:
- who gave it and who owes it;
- when it is due;
- what result counts as done;
- whether it is routine or moves a project lever.

Orders live on the commitment store, with one writer across machines and reads merged from every machine.

Every five minutes, an order pass on the machine that holds the writer lease does the following:
- tells the assignee about a new order;
- reminds the assignee shortly before the due time and again when it is late;
- starts the assignee's conversation once a day when it is stopped;
- gives each issuer one short morning list of its late and stuck orders.

A dated hand-off sent between two sessions is recorded as an unconfirmed order that the issuer can confirm or dismiss. Every message the pass sends goes between sessions. Nothing is sent to the person.

Routes:
- `POST /orders`, `GET /orders`, `GET /orders/:id`;
- `POST /orders/:id/{deliver,withdraw,reschedule,reassign,confirm,dismiss}`;
- `GET /follow-through/digest`, `GET /follow-through/summary`, `GET /follow-through/status`, `POST /follow-through/pass`.

A stopped assignee is restarted with the order as a marked internal notice, never as a message from the person, and only when the topic belongs to this project and the operator has not stopped it since the order was given. On an agent where the operator's stop record cannot be read (for example with the resume queue turned off), stopped assignees are not restarted; the issuer's list says why.

The session-start hook shows a conversation what it owes and what it gave. A new mesh verb, `order-write`, carries order writes to the lease holder. Configuration is `followThrough` (on by default; `enabled: false` turns it off).

## What to Tell Your User

When one of my conversations hands another a task with a deadline, I now keep track of it. If it slips, the conversation that owes it is reminded, and restarted if it had stopped. The conversation that asked gets a short morning list of what is late. You do not get any new messages from this, and nothing needs doing on your side.

## Summary of New Capabilities

- Orders between conversations, with due dates, done results and a full history (`/orders`).
- Reminders, a once-a-day restart of a stopped assignee, and one morning list per issuer, from a single pass on the lease-holding machine.
- Dated hand-offs sent between sessions are recorded automatically as unconfirmed orders.
- What a conversation owes is shown at session start (`/follow-through/digest`).

## Evidence

Unit tests cover:
- the model: ids, replay, merge and the digest cap;
- the store and service: create, actions, forwarding and refusals;
- the pass: one notice per key, one start per day, refusals listed, adoption, the attempt cap;
- the wiring: session lookup, the peer read and mesh replies.

The integration test drives the real routes through authentication, including the message-send capture and the pass sending a notice. The end-to-end test boots the real server with no `followThrough` config and checks:
- the routes answer 200;
- the timer is armed;
- a late order produces exactly one morning list and one start request;
- a restart the same day sends neither again.
