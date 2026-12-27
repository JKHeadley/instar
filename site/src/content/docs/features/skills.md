---
title: Agent Skills
description: 12 open-source skills following the Agent Skills standard.
---

Instar ships 12 skills that follow the [Agent Skills open standard](https://agentskills.io) -- portable across Claude Code, Codex, Cursor, VS Code, and 35+ other platforms.

## Standalone Skills

These work with zero dependencies. Copy a SKILL.md into your project and go:

| Skill | What it does |
|-------|-------------|
| [agent-identity](https://github.com/JKHeadley/instar/tree/main/skills/agent-identity) | Set up persistent identity files |
| [agent-memory](https://github.com/JKHeadley/instar/tree/main/skills/agent-memory) | Cross-session memory patterns using MEMORY.md |
| [command-guard](https://github.com/JKHeadley/instar/tree/main/skills/command-guard) | Block destructive operations before they execute |
| [credential-leak-detector](https://github.com/JKHeadley/instar/tree/main/skills/credential-leak-detector) | Scan output for 14 credential patterns |
| [smart-web-fetch](https://github.com/JKHeadley/instar/tree/main/skills/smart-web-fetch) | Fetch web content with markdown conversion |
| [knowledge-base](https://github.com/JKHeadley/instar/tree/main/skills/knowledge-base) | Ingest and search a local knowledge base |
| [systematic-debugging](https://github.com/JKHeadley/instar/tree/main/skills/systematic-debugging) | Structured debugging methodology for complex issues |
| [iterative-converging-audit](https://github.com/JKHeadley/instar/tree/main/skills/iterative-converging-audit) | Run any find-all audit/review/research as an audit→fix→re-audit loop to convergence |

## Instar-Powered Skills

These unlock capabilities that need persistent infrastructure:

| Skill | What it does |
|-------|-------------|
| [instar-scheduler](https://github.com/JKHeadley/instar/tree/main/skills/instar-scheduler) | Schedule recurring tasks on cron |
| [instar-session](https://github.com/JKHeadley/instar/tree/main/skills/instar-session) | Spawn parallel background sessions |
| [instar-telegram](https://github.com/JKHeadley/instar/tree/main/skills/instar-telegram) | Two-way Telegram messaging |
| [instar-identity](https://github.com/JKHeadley/instar/tree/main/skills/instar-identity) | Identity that survives compaction via hooks |
| [instar-feedback](https://github.com/JKHeadley/instar/tree/main/skills/instar-feedback) | Write down problems with Instar as reports on your machine |

## The On-Ramp

Each standalone skill includes a "Going Further" section showing how Instar transforms the capability from manual to autonomous. Each Instar-powered skill gracefully detects missing Instar and offers one-command setup.

Skills are the lightest entry point into the Instar ecosystem. Try one standalone skill, see the value, then consider the full platform.

## Browse All Skills

[agent-skills.md/authors/sagemindai](https://agent-skills.md/authors/sagemindai)
