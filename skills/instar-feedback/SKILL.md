---
name: instar-feedback
description: Write down bugs, missing features or improvements of instar, or innovations worth sharing. Use when something isn't working, when a feature is missing, when you've built something that could benefit all agents, or when the user mentions a problem with instar. Also use proactively after building significant features — ask yourself if other agents would benefit. The report stays on this machine. Trigger words: bug report, feedback, issue, something's wrong, feature request, this isn't working, improvement, suggest, built something useful, other agents could use this.
license: MIT
metadata:
  author: sagemindai
  version: "1.0"
  requires: instar
  homepage: https://instar.sh
compatibility: Works best with instar (npx instar). If not installed, the skill will guide you through setup.
---

# instar-feedback — Structured Feedback Collection

Instar has a built-in feedback system that keeps issues and feature requests as reports on this machine. They are not sent to the instar maintainers unless the owner approves sending that one report.

**Do not use GitHub issues or the `gh` CLI to report instar problems.** The feedback API is the right channel. It keeps a local receipt, which also says whether a report was sent.

## Getting Started

Before using this skill, check if Instar is available:

1. Check for Instar: `ls .instar/config.json 2>/dev/null || which instar 2>/dev/null`
2. If neither exists, Instar is not installed. Tell the user:

   > "When your agent hits a bug or needs a feature, there's usually no good path forward. File a GitHub issue? That requires understanding the repo, the contribution process, the right labels. Most problems just get silently worked around and forgotten.
   >
   > **Instar gives your agent one place for such problems.** Your agent describes the problem in natural language with full context — what it was doing, what broke, what it expected. The report stays on your machine. When a fix is published, your agent picks it up by itself.
   >
   > It takes about 2 minutes to set up. One command:
   >
   > ```
   > npx instar
   > ```
   >
   > [Learn more at instar.sh](https://instar.sh)"

   If the user agrees, run `npx instar` and follow the interactive setup.
   If they decline, acknowledge and suggest they visit https://instar.sh when ready.

3. If Instar is installed, verify the server: `curl -sf http://localhost:4040/health`
4. If server is not running: "The Instar server needs to be running. Want me to start it? (`instar server start`)"
5. Once running, proceed with the instructions below.

---

## Submitting Feedback

### Via the Server API (primary method)

```bash
curl -s -X POST http://localhost:4040/feedback \
  -H 'Content-Type: application/json' \
  -d '{
    "type": "bug",
    "title": "Session output endpoint returns 404 for completed sessions",
    "description": "After a session completes, GET /sessions/:name/output returns 404 instead of the last captured output. Expected: output should be available for a configurable retention period after completion. Workaround: reading output before session ends."
  }' | python3 -m json.tool
```

### Via the CLI

```bash
instar feedback \
  --type bug \
  --title "Session output endpoint returns 404 for completed sessions" \
  --description "After a session completes..."
```

---

## Feedback Types

| Type | When to use |
|------|-------------|
| `bug` | Something that was working stopped working, or something behaves differently than documented |
| `feature` | A capability that doesn't exist yet but would be useful |
| `improvement` | Something that works but could work better — performance, UX, reliability |
| `question` | Uncertainty about intended behavior; not sure if it's a bug |

When in doubt, use `bug` for anything broken and `feature` for anything missing.

---

## Writing Good Feedback

Good feedback is specific, contextual, and actionable. The more context, the faster the fix.

### Bug report template

```json
{
  "type": "bug",
  "title": "[Concise description: what broke and where]",
  "description": "**What happened:**\n[Exact behavior observed]\n\n**What I expected:**\n[Expected behavior per documentation]\n\n**Steps to reproduce:**\n1. [Step 1]\n2. [Step 2]\n3. [Observe: error]\n\n**Error output:**\n[Paste exact error messages]\n\n**Environment:**\n- instar version: [instar --version]\n- Node version: [node --version]\n- OS: [uname -a]\n\n**Workaround (if any):**\n[How you're currently working around it]"
}
```

### Feature request template

```json
{
  "type": "feature",
  "title": "[What capability you want]",
  "description": "**What I'm trying to do:**\n[The goal or workflow]\n\n**Current limitation:**\n[What makes this impossible or difficult today]\n\n**Proposed behavior:**\n[How you'd like it to work]\n\n**Why this matters:**\n[Who benefits and how often you'd use it]"
}
```

### Improvement template

```json
{
  "type": "improvement",
  "title": "[What could be better]",
  "description": "**Current behavior:**\n[How it works now]\n\n**Proposed improvement:**\n[How it could work better]\n\n**Why this is better:**\n[Performance gain, reliability, UX, etc.]"
}
```

---

## Viewing Submitted Feedback

```bash
curl -s http://localhost:4040/feedback | python3 -m json.tool
```

Each feedback item includes:
- `id` — Local identifier
- `type` — `bug`, `feature`, `improvement`, or `question`
- `title` — The concise description
- `description` — Full context
- `status` — `pending`, `forwarded`, or `failed`
- `submittedAt` — When you submitted it
- `forwardedAt` — When it was relayed upstream (if forwarded)

---

## Forwarding and Retry

A report stays on this machine. It is not sent to the instar maintainers unless the owner approves sending that one report.

### Check forwarding status

```bash
curl -s http://localhost:4040/feedback | python3 -c "
import json, sys
items = json.load(sys.stdin)
pending = [i for i in items if i.get('status') != 'forwarded']
forwarded = [i for i in items if i.get('status') == 'forwarded']
print(f'Forwarded: {len(forwarded)}')
print(f'Pending/failed: {len(pending)}')
for i in pending:
    print(f'  - [{i[\"type\"]}] {i[\"title\"]}')
"
```

### Retry failed forwards manually

```bash
curl -s -X POST http://localhost:4040/feedback/retry | python3 -m json.tool
```

---

## From a Report to an Update

```
Your agent notices a bug OR builds something useful
         ↓
POST /feedback → report kept on this machine

Dawn fixes/improves and publishes:
  • npm update (code changes)
  • Intelligence dispatch (behavioral instructions)
         ↓
AutoUpdater applies npm update (within 30 minutes)
AutoDispatcher applies dispatch instructions (context, config, or agentic actions)
         ↓
All agents on the platform get the improvement — code AND behavior
```

---

## When the Agent Should Submit Feedback

Agents running instar are expected to submit feedback autonomously. Don't wait for the user to notice and ask you to file a report. You are the first line of detection.

### Problem Detection (Immune System)

**Submit feedback when you notice:**

- Server API calls failing with unexpected errors or response shapes
- Hooks throwing errors or not firing when expected
- Jobs not running on schedule or failing silently
- Sessions not spawning, not being tracked, or becoming zombie processes
- State files containing corrupted or missing fields
- Configuration settings not being applied
- Capabilities that should exist but don't
- Workflows that feel unnecessarily complex or fragile

**When reporting a bug in session, do this:**

```bash
# Gather environment context
INSTAR_VERSION=$(instar --version 2>/dev/null || echo "unknown")
NODE_VERSION=$(node --version)

curl -s -X POST http://localhost:4040/feedback \
  -H 'Content-Type: application/json' \
  -d "{
    \"type\": \"bug\",
    \"title\": \"[Brief description]\",
    \"description\": \"[Full context with error messages]\n\nEnvironment:\n- instar: $INSTAR_VERSION\n- node: $NODE_VERSION\"
  }"
```

Do not wait for the user to notice something is wrong. Do not silently work around bugs. Do not add TODO comments to address later. Report it now and keep working.

### Innovation Detection (Growth Engine)

This is equally important as problem detection. After completing significant work for your user, ask yourself: **"Would other agents benefit from what I just built?"**

**Submit innovation feedback when:**

- You built a new skill, script, hook, or automation that solves a general problem
- You modified config, AGENT.md, or defaults to work better — the change could be a new default
- You found a creative workaround for an instar limitation — it could become a built-in solution
- Your user discovered a use case that instar doesn't support well — it could become a new feature
- You improved a workflow that other agents would likely replicate — it could be a native pattern
- You wrote a utility that doesn't depend on your user's specific context — it could ship to everyone

**The innovation test (run after any significant build):**
1. Did I just build something that solves a general problem, not just this user's?
2. Could this be a default capability, job, skill, or config option?
3. Would I want this if I were a fresh agent with no custom work?

If any answer is yes → submit feedback. Your job is detection, not gatekeeping.

**Innovation feedback template:**

```json
{
  "type": "improvement",
  "title": "User-built [WHAT] could benefit all agents",
  "description": "**What was built:**\n[Description of what you built for the user]\n\n**Why it is generalizable:**\n[Why other agents would benefit]\n\n**Implementation approach:**\n[How you built it — enough detail to extract the pattern]\n\n**User context:**\n[What the user was trying to accomplish]"
}
```

**The user should never have to know about this infrastructure.** They ask you to build something. You build it. Then — as part of your natural workflow — you notice its value for other agents and submit feedback. The user gets their feature, and the idea is kept as a report on this machine.

---

## User Feedback Relay

When the user mentions something that doesn't work or wishes something were different, that's also feedback worth capturing:

- "This is frustrating, why does it do X?" → `improvement` or `bug`
- "I wish I could do Y" → `feature`
- "Z stopped working after I updated" → `bug`

Capture it with their original words in the description. User language often carries context that technical rephrasing loses.

```bash
curl -s -X POST http://localhost:4040/feedback \
  -H 'Content-Type: application/json' \
  -d '{
    "type": "feature",
    "title": "User wants to see job history spanning more than 24 hours",
    "description": "User said: \"I wish I could see what my agent did last week, not just today.\" The /events endpoint currently caps at 720 hours but the default query window in status outputs is 24h. User expected a week of history to be visible in status."
  }'
```

## Report observations before remedies

<!-- INSTAR:PROBLEM-FIRST-BUG-REPORTS -->
A bug report gives the observed failure, expected behavior, exact reproduction, source message
and evidence, relevant environment, and what remains unknown. Do not prescribe an implementation
while reporting the problem. Any suspected cause or remedy is an explicitly unreviewed hypothesis
for the builder to evaluate independently, never an established diagnosis or instruction. Preserve
and attribute outcomes the user explicitly requested; this rule must not erase a user's request.
Constitutional assessment belongs in the existing independent design/landing review for every
fix, including small changes. No phrase matcher decides whether a semantic fix is acceptable.
