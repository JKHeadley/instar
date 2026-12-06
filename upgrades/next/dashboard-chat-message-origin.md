# Upgrade Guide — Dashboard message details

<!-- bump: patch -->

## What Changed

Dashboard Chats can show the same message details as Telegram under an agent reply. The line uses the server's display settings and can show the machine, engine, and model that answered.

## What to Tell Your User

Dashboard Chats can show where an agent reply came from, just below the message. The line follows your message detail settings.

## Summary of New Capabilities

The Dashboard can display server-provided message details in chat history.

## Evidence

The chat-model tests cover agent-only display, malformed text, partial history, and changes to display settings. Phone and laptop browser checks exercised Telegram and App fixture conversations.
