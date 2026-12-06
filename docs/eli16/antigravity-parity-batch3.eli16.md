# Two commands find an AI for their quick checks the way the server does: Plain-English Overview

> The one-line version: `instar reflect` and `instar route` now use the same backup list of AIs as Instar's server, so they work on agents whose main AI can't do Instar's behind-the-scenes checks.

## The problem in one breath

Instar has two commands that each need one quick AI check. One reviews how a job went; the other sorts a task before picking a model for it. Both asked only the agent's main AI. Antigravity (Google's coding tool) isn't allowed to do these behind-the-scenes checks under Google's terms, and Grok's usage can't be measured, so it isn't used for them either. On an agent built on either one, both commands simply failed. One of them even told the person to install Claude, on an agent that doesn't use Claude.

## What already exists

- **The server's backup list.** When Instar's server starts, it already picks a backup AI for its own checks: first the other AIs the person turned on, then, only for an AI that can never do these checks, any other AI on the machine that is installed and signed in.

## What this adds

- The two commands now use that same list, with the same rules, in the same order. Which AIs count as backups is decided by the agent's own main AI, never by a choice typed on the command line.
- The free Gemini key an Antigravity agent can set up for its server is not used here. That key only reads text the owner or the agent wrote, and these checks read job output or a task description, so the key refuses them, on the server too. The message says so instead of promising something that won't happen.
- Each time a backup does the check, one line says which one. If nothing can, the message says what is actually missing, never tells a non-Claude agent to install Claude, and never promises a fix that may not come.

## The safeguards

- Claude is never used for someone who ruled it out, not even when the command names Claude, and never as a hidden default for an Antigravity or Grok agent.
- Pi on an Antigravity agent never runs a model whose name marks it as Anthropic.
- A backup AI is found the way the server finds it, so a wrong setting can never make one AI's slot run another AI's program.
- Agents whose own AI is installed behave exactly as before.
