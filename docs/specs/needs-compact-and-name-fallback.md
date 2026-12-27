---
title: "Conversation names and the compact Needs You list"
slug: needs-compact-and-name-fallback
author: Echo
parent-principle: "Know Your Principal — An Unverified Identity Is a Guess"
eli16-overview: docs/specs/needs-compact-and-name-fallback.eli16.md
related-work-review-sha256: 0e59e678bb0f41b5d8be7604c79568ce8e32ec83928a443ae5565f7b789758f8
---
# Conversation names and the compact Needs You list

The compact Needs You list opens to show individual requests. Its layout and counts are unchanged by the conversation naming correction.

## Conversation names

A Telegram topic is identified by its topic ID. Only a verified name for that ID may label the chat. The conversation list and both search modes use the name from the Telegram mapping. The pooled topic response prefers the serving machine's verified name and retains unresolved IDs for routing. It no longer supplies project titles as name suggestions. Older servers may still send suggestions, which the dashboard ignores.

The owner responses from `GET /work/projects` and `GET /mobile/work/projects` include `conversationName` for Telegram rows. Tracked projects keep their project title separately. An untracked or paused row uses the topic's own name as its title. If that name is unknown, the Work page keeps the title from the project's record. `conversationName` stays empty then, so no chat takes the title for its name. All rows use the same local topic lookup. A failed lookup marks the answer incomplete. Team members receive the same empty project list as before.

Chats uses the loaded conversation name first and the verified name for the same conversation from Work when the conversation is outside the loaded page. If neither is available, Chats shows “Unnamed conversation”. A project link still opens its original destination. No new read, setting or stored name is required.

## Related work

```related-work-json
{
  "observedAt": "2026-12-27T16:11:41Z",
  "paths": [
    "dashboard/console/chats-model.js",
    "dashboard/console/topic-names.js",
    "src/server/workProjectsRoutes.ts",
    "src/server/AgentServer.ts",
    "src/server/routes.ts"
  ],
  "keywords": [
    "conversation name",
    "project title",
    "unnamed conversation"
  ],
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "limit": "The local work view only",
      "evidence": "Read the titles of the projects in the local work view for conversation, name, dashboard and chat.",
      "locator": "evidence:work-projects-20261227",
      "matchCount": 1,
      "matches": [
        {
          "ref": "dashboard project",
          "decision": "extend",
          "reason": "The same chat list; its layout is not changed here."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "The registry of one machine",
      "evidence": "Read every entry of the local registry for conversation, topic and chat names.",
      "locator": "evidence:projects-20261227",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Word search over the pages on the base, one page read",
      "evidence": "Searched the design pages for conversation names and project titles and took the page about names shared between machines.",
      "locator": "repo:docs/specs/topic-name-replication.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "topic-name-replication",
          "decision": "reuse",
          "reason": "Verified names reach every machine that way, so no title has to stand in for one."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "The list of issued changes only",
      "evidence": "Compared the changed files with the issued changes. The nearest ones share only the file of routes.",
      "locator": "evidence:issued-changes-20261227",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "History of the changed files on the base",
      "evidence": "Read the subjects of the merged changes of two days that touch the chat list and the project rows.",
      "locator": "repo:e2f73c0b",
      "matchCount": 2,
      "matches": [
        {
          "ref": "#5417",
          "decision": "extend",
          "reason": "It brought the list by project that shows the names corrected here."
        },
        {
          "ref": "#5435",
          "decision": "set-aside",
          "reason": "It folds working projects and names none."
        }
      ]
    }
  }
}
```
