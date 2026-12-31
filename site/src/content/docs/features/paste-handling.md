---
title: Paste Handling
description: Lifecycle management for user-submitted paste content.
---

When a user pastes a large chunk of text into the dashboard's paste box, instar treats it as a first-class artifact rather than just dropping it into the chat. The paste lifecycle has its own subsystem so context truncation, retrieval, and re-injection on demand all work cleanly.

## Components

- **`PasteManager`** — primary lifecycle owner. Stores pastes with metadata (source, timestamp, byte size, expiry), assigns a paste ID, and serves retrievals on demand. Pastes are stored on disk in `.instar/paste/` so they survive session compactions and server restarts.
- **`TruncationDetector`** — watches inbound Telegram messages for signs of truncation (near the 4096-character limit, rapid multi-part sends, incomplete code). When it fires, the message is delivered as usual and the session gets a hint to suggest the dashboard's paste box.

## How pastes flow through a session

1. User pastes a large chunk into the message box on the dashboard's Sessions page.
2. `PasteManager` stores it and sends the target session a notification (or queues it if none is running).
3. The agent reads the full content when relevant.
4. Pastes older than the configured retention window get pruned during the next maintenance pass.

This keeps long-lived conversations from accumulating multi-megabyte context bloat.

## API

| Endpoint | Description |
|----------|-------------|
| `GET /pastes` | List paste records with metadata |
| `GET /pastes/:id` | Retrieve a specific paste's full content |
| `POST /pastes` | Submit a paste programmatically (used by the dashboard) |
| `DELETE /pastes/:id` | Remove a paste |

## When to interact with this directly

Most agents don't. The paste subsystem is plumbing. The two cases where it matters:

- **Debugging a "where did my long message go" moment** — `GET /pastes` shows the recent paste records and confirms the message was captured.
- **Building a tool that explicitly needs paste content** — pull the paste by ID rather than relying on whatever truncated version landed in the session context.
