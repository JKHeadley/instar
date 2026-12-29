---
title: The Instar apps
description: Choose an app, connect to your agent and check whether a message got through.
---

Use the iPhone app, the Mac app or the web console to talk to your agent, follow its work and
answer requests. Your agent runs on your own computer or server. The apps connect to it there.

## Which one to use

| App | What you can do | How to get it |
|---|---|---|
| **iPhone app** | Talk to your agent and approve requests while away from your desk. | Follow the [iPhone download link](/#download) to Instar Agents on the App Store. |
| **Mac app** | Set up an agent without using a terminal, then talk to it from your Mac. | [Download for Mac](/#download). Requires macOS 14 or later. |
| **Web console** | Read conversations, follow projects and manage settings in a browser. | Ask your agent for its dashboard link. |

Open **Conversations** to chat or **Work** to see projects and cards. Under **Agent** you’ll find
Machines, Accounts, Schedule and Notifications.

## Getting started

### On a Mac

To create an agent on this Mac, open the app and follow the setup instructions in the
[Quick Start](/quickstart). The Mac becomes the owner device for that agent.

### On your iPhone

1. Install Instar Agents and ask your agent for a pairing link. The link works once and expires.
2. Open the link on your phone. If you have a pairing code instead, use the option to add an agent.
3. Follow the confirmation instructions in the app. You may need a number from the computer running
   the agent, approval from an already paired device or a code from your private Telegram chat.
   If the dashboard offers pairing, unlock it with your PIN to see pending requests.

**Only approve a pairing you just started.** If a key is shown, compare it with the one on the
new phone. If the keys differ, decline the request.

### In a browser

Open the secure dashboard link, enter your dashboard PIN and choose **Unlock**. To read and send
messages, choose **Set up this browser** and confirm the request if asked. This gives the browser
its own access to conversations. It cannot approve a new device on your phone’s behalf.

You can see your paired phones and computers under **Devices**.

## Conversations

A conversation is one thread with your agent. The list holds conversations started in the apps
together with your [Telegram](/features/telegram) topics and [Slack](/features/slack) conversations,
where those are connected.

In the web console, choose **New conversation** to start a thread. You can rename or delete
a conversation started in an app. Choose **Attach** to add a photo or file, **Pin** to keep a
conversation near the top of your list, or **Open project** to visit the related project on
[the Work page](/features/work-page).

Your own messages show “sending”, “delivered” or “not delivered”, with a reason when available.
If you see “unknown — check the conversation”, look for your message there before sending it again.

What you read on one device counts as read on the others. See [Unread messages](/features/unread-messages).

## Approvals and cards

Open **Needs you** above Conversations or Work to see requests for your attention.

A **card** can ask you to approve a piece of work, answer a question or confirm that the work is
done. The web console shows what your decision covers. It may ask for your dashboard PIN or
offer **Approve on your phone**. Some cards require approval in the iPhone app.
To pause a project, confirm the change on the owner’s phone.

[The Work page](/features/work-page) explains cards and projects in full.

## When your computer is asleep

Your agent lives on your computer. While that computer is asleep or switched off, an agent that runs
only there cannot answer. Wake the computer and check that it is online.

While the agent is unreachable, the web console may show “Connecting…”. Some status pages show
the last answer the browser saved and when it arrived. Those saved status pages exclude conversation text.

If you see **Saved here — waiting for acceptance**, the browser has saved your message and the
agent has yet to accept it. The console retries while it stays open. If a message needs review,
open it to see why.

If your agent runs on multiple computers, the console can still show chats from the computers
that answer. **Some chats may be missing** means the list is incomplete. The console names the
computers it could not check when it knows which ones. A message may be saved while the computer
running its conversation is unavailable. See [Multi-Machine](/features/multi-machine).

## Notifications

Your phone can alert you to new replies in app conversations, requests for your attention,
documents awaiting a decision and replies to your comments. A push notification can name the kind
of request. The phone fetches the actual text from your agent.

Allow notifications for Instar Agents in your iPhone settings, then open the app so it can
register with your agent. If nothing arrives, ask your agent to check its Apple push notification
key. Several notices close together can become one.

Routine reports have their own console page, "Notifications", where you read the quiet ones and choose
which kinds are pushed to you. See [Quiet notifications](/features/quiet-notifications).

## Documents

When your agent writes something long, it can give it to you as a document with its own page instead
of a long message. You select text to comment on it, compare versions, and send your comments to your
agent. The console lists them under "Documents".

A document can also ask for a decision. On a computer, choose **Approve** or **Decline** when
offered, then confirm on the owner’s paired phone.

## If something is missing

Not every agent has every part switched on. The console says so where it can, for example "Documents
are not switched on for this agent." Ask your agent whether it can be turned on.

## For developers

The apps and the web console connect to the same agent server.

| Feature | Routes |
|---|---|
| Pairing | `POST /mobile/pairing-codes`, `GET /mobile/pairing-approvals`, `GET /mobile/devices`, `POST /mobile/browser-devices` |
| Conversations | `GET /mobile/conversations`, `POST /mobile/conversations`, `POST /mobile/conversations/pins`, `POST /mobile/chat/app/:key`, `POST /mobile/chat/app/:key/reply` |
| Needs you | `GET /needs`, `GET /mobile/needs` |
| Notifications | `POST /mobile/device/push`, `GET /notifications/quiet`, `GET /notifications/selectivity` |
| Documents | `GET /docs`, `GET /docs/:id`, `GET /mobile/docs`, `GET /docs/decisions/waiting` |

The switches are under `mobilePairing` and `documents` in the agent's configuration.
