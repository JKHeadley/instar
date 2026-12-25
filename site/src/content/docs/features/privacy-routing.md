---
title: Privacy Routing
description: Planned, not active yet. A reply goes where the question was asked.
---

**This protection is not active yet.** The part that decides where a sensitive reply should go, `OutputPrivacyRouter`, is written and tested, but no running part of Instar uses it. A reply always goes to the place where the question was asked.

## What this means for you

In a group topic or a shared channel, everyone there can read the agent's answer, also when it is about something private. Ask about personal matters in a direct conversation with the agent.

What the agent remembers about a person is a separate matter: see [Memory Privacy](/features/memory-privacy/).

## What it is meant to do

When it is connected, it looks at a reply before it goes to a shared topic. If the reply looks sensitive, it goes to the person who asked as a direct message instead. One sign is enough.

It recognises sensitive content by fixed patterns and words, without asking a language model:

- keys, passwords, tokens and connection strings
- email addresses, phone numbers, social security and card numbers
- bank account numbers and PIN codes
- phrases such as "keep this private"

It also chooses the direct message when the reply was made from private memory or was marked as sensitive. There is no setting for it today.
