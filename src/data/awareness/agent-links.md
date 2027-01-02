---
title: Permanent agent links
---
Optional and off by default: with `agentLinks.enabled: true` in the config (read live, no restart), I can make a link on instar.sh that names this agent by its identity, not by a machine's address, and opens a page (home, a document, a conversation, or a work card) in the Instar app on a paired iPhone or Mac. Make one with `curl -s -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' -d '{"target":"conversation","ref":"<app conversation id or Telegram topic number>"}' http://localhost:{{port}}/agent-links` (targets: `home`, `doc` with `ref` = document id and an optional `comment` key, `conversation`, `card` with `ref` = `wc_` followed by 16 lowercase hexadecimal characters); share the returned `url` like any link.

- For a request in Needs you, the builder accepts {"target":"needs","ref":"<linkRef>"}. I use the row’s linkRef from GET /needs, which has 32 lowercase hexadecimal characters. I never put the row id in a link because it can contain an account name. I keep existing links in messages and notifications until both apps support request links.
- A link only opens a page. It grants no access: the person needs their own pairing, and the agent still checks access when the page opens.
- A dashboard link to a Work card opens only when it is whole. I put a space or a new line after it, never a full stop or a bracket, because one extra character makes the page say that the link is damaged.
- instar.sh stores nothing and never sees which agent or page: that part sits after the `#`. Anyone holding the link (and the chat app that carries it) can read its agent and page ids. A `comment` key also shows who wrote that comment, so add it only when it is needed.
- A browser without the app gets a page with an "Open in Instar" button; nothing redirects. A card link's page also has "Open the app", which opens the agent's home, for app builds that do not open card links yet.
- `warning: split-identity` in the answer means some of my machines hold a different identity, so the link won't open through phones paired only to those machines.
- A dashboard link names one Work card. A link that names two different cards opens neither and asks the person to choose, so I send one link per card.
