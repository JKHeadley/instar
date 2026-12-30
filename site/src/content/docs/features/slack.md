---
title: Slack Integration
description: Two-way messaging via Slack channels and DMs.
---

Slack is a first-class messaging channel for your agent. Channels and DMs both work, with full feature parity to the Telegram path — same routing semantics, same audit log, same outbound safety layer.

The Slack adapter has been shipping since v0.28.x. If you've been wondering why your agent has a Slack CLI but the README didn't mention it — that was a documentation gap, now closed.

## Setup

Add Slack to an existing agent via the conversational flow:

```bash
instar add slack
```

The command prints a Slack app manifest to create the app from, asks for the bot token (`xoxb-...`) and the app-level token (`xapp-...`), checks both, and asks which Slack members the agent should answer. The settings are saved in `.instar/config.json` under the `messaging` array.

You can also configure Slack at setup time by selecting it from the messaging-channels menu in `npx instar`.

## How it works

The agent connects to Slack with Socket Mode, so no public webhook address is needed. Messages from authorized people are routed to the relevant session, and the agent's reply flows back through the Slack adapter.

Each channel maps to its own session (analogous to Telegram topics → sessions), and each DM is its own conversation. Recent history is loaded when a session is respawned, so it resumes with context.

## Who the agent answers

Access is by person, not by channel: only the member IDs listed in `authorizedUserIds` are answered. An empty list means nobody is answered. Someone else who DMs or mentions the agent gets a short "not authorized" notice.

In channels, `respondMode` decides when the agent replies. DMs from authorized people are always answered.

| Mode | Behavior |
|------|----------|
| `all` | Every message from an authorized person |
| `mention-only` | Only messages that mention the agent |

The default follows `workspaceMode`: a `dedicated` workspace (the default) uses `all`, a `shared` one uses `mention-only`.

## CLI

```bash
instar add slack               # Set up or reconfigure Slack
instar remove slack            # Remove the Slack settings and associated data
```

## API

See the [API reference](/reference/api) for the full list. The main operations are:

| Route | Purpose |
|-------|---------|
| `POST /slack/reply/:channelId` | Send an agent reply to a channel or thread. |
| `GET /slack/channels` | List channels in the workspace. |
| `POST /slack/channels` | Create a channel. |
| `GET /slack/channels/:channelId/messages` | Read stored channel history. |
| `GET /slack/search` | Search stored Slack messages. |
| `GET /slack/log-stats` | Inspect Slack message-log counts. |

## When to choose Slack vs Telegram

| Want | Pick |
|------|------|
| Forum-topic-style threading with one topic per concern | Telegram |
| Existing-team channels where your agent participates alongside humans | Slack |
| First-time setup with the least friction (no app store, no workspace admin) | Telegram |
| Channel ACLs that mirror your organization's existing permissions | Slack |

You can run both channels at the same time. Your agent picks up incoming messages from either and replies in the channel where the message originated.

## Configuration

Slack settings nest under the `messaging` array in `.instar/config.json`:

```json
{
  "messaging": [
    {
      "type": "slack",
      "enabled": true,
      "config": {
        "botToken": "xoxb-...",
        "appToken": "xapp-...",
        "authorizedUserIds": ["U0987654321"],
        "workspaceMode": "dedicated",
        "respondMode": "all"
      }
    }
  ]
}
```

See the [configuration reference](/reference/configuration) for the full schema.
