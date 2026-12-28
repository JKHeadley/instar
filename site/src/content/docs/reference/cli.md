---
title: CLI Commands
description: Complete reference for all Instar CLI commands.
---

Most users never need these -- your agent manages its own infrastructure. These commands are available for power users and for the agent itself to operate.

## Setup

```bash
instar                          # Interactive setup wizard
instar setup                    # Same as above
instar init [project-name]      # Create a new agent (general or project)
```

`instar set-claude-key [-d <dir>]` puts a new Claude sign-in key (from
`claude setup-token`) in place. It reads the key from stdin or a hidden
prompt, never from the command line, and a running server picks it up within
a minute.

## Pair a phone

Run `instar mobile add-phone` on the computer hosting the agent. Have your dashboard PIN ready. Use the same Wi-Fi network for the first setup, or use `--anywhere` for the Tailscale address.

The desktop app uses `instar mobile ceremony-credential` to create a one-time credential for one setup. This command runs as the agent’s local user.

With `add-phone`, use `--port <port>` to choose the home network port or `--json` for structured output. The [Instar apps guide](/features/apps) explains how to finish pairing on your phone.

## Pause a test helper

On a computer lending capacity for tests, `instar helper pause` stops current work and refuses new work. Use `instar helper resume` when the computer can accept work again.

## Server

```bash
instar server start [name]      # Start the persistent server (background, tmux)
instar server stop [name]       # Stop the server
instar server restart [name]    # Restart the server
instar server status [name]     # Show server status
instar status                   # Show agent infrastructure status
```

`SessionServerGuard` protects an active session from restarting its own
managing server while still allowing server lifecycle commands that target a
sibling agent by name or directory.

```bash
instar server rollback [name]   # Go back to the version kept beside the install, while the server is stopped
```

`instar server rollback` is for the case that a new version does not come up.
Stop the launcher first, for example with `instar lifeline stop`, and make sure
that no start is under way. The command refuses when something may still be
listening at the address of the server, or when the kept version is too old to
go back to safely. After rollback, start the server again.

## Lifeline

```bash
instar lifeline start           # Start lifeline (supervises server, queues messages)
instar lifeline stop            # Stop lifeline and server
instar lifeline status          # Check lifeline health
instar lifeline list            # List lifeline instances
instar lifeline instances       # List instances (hidden alias)
```

## Auto-Start

```bash
instar autostart install        # Agent starts when you log in
instar autostart uninstall      # Remove auto-start
instar autostart status         # Check if auto-start is installed
```

### Before anyone logs in

The "Always available" switch of the Instar Mac app uses these commands. You
seldom need to type them yourself.

```bash
instar always-available status                 # Is FileVault on, and is the stored sign-in in use? (JSON)
instar always-available token --email <email>  # Store a Claude setup-token code, read from stdin, as this agent's sign-in
instar always-available token-clear            # Undo: put the earlier sign-in back
```

`token` checks that the code signs in as the account you name before it stores
anything, and never takes the code as an argument.

## Add Capabilities

```bash
instar add telegram --token BOT_TOKEN --chat-id CHAT_ID
instar add whatsapp
instar add slack                # Add Slack channel + DM messaging
instar add email --credentials-file ./credentials.json [--token-file ./token.json]
instar add quota [--state-file ./quota.json]
instar add sentry --dsn https://key@o0.ingest.sentry.io/0
```

## Channel adapters (direct)

```bash
instar slack-cli status         # Slack connection state and channel mappings
instar slack-cli channels       # List authorized channels
instar whatsapp                 # WhatsApp adapter management (QR pairing, status)
```

## Contributor checks

```bash
instar dev:claim-check <paths...>   # Before a build: open and recent PRs touching these paths
instar design:inspect --repo PATH --base BASE_COMMIT --head HEAD_COMMIT   # Compare design rules and screen registration between two commits (read-only, no merge authority)
instar spec conformance <path>       # Ask the local server to check a draft against registered standards
```

The `spec` command reports standards conformance as advice; its findings do not block a draft. The `devOpenPr` path, exposed as `instar dev:open-pr`, attempts a project worktree reading before pushing and links the opened pull request to the project when the server accepts the link. A metadata failure is reported without cancelling the push or pull request.

## Users

```bash
instar user add --id alice --name "Alice" [--telegram 123] [--email a@b.com]
instar user list
```

## Jobs

```bash
instar job add --slug check-email --name "Email Check" --schedule "0 */2 * * *" \
  [--description "..."] [--priority high] [--model sonnet]
instar job list
```

## Backup and Restore

```bash
instar backup create            # Snapshot identity, jobs, relationships, projects, promises
instar backup list              # List available snapshots
instar backup restore [id]      # Restore a snapshot
```

## Memory

```bash
instar memory search <query>    # Full-text search across agent knowledge
instar memory reindex            # Rebuild the search index
instar memory status             # Index stats
instar memory export             # Export memory data
```

## Knowledge Base

```bash
instar knowledge ingest <content>  # Ingest content into knowledge base
instar knowledge list              # List knowledge sources
instar knowledge search <query>    # Search knowledge
instar knowledge remove <sourceId> # Remove a knowledge source
```

## Semantic Memory

```bash
instar semantic search <query>  # Semantic search across memory
instar semantic remember        # Store a semantic memory
instar semantic forget <id>     # Remove a semantic memory
instar semantic stats           # Memory statistics
instar semantic export          # Export semantic memories
instar semantic decay           # Run memory decay process
```

## Intent Alignment

```bash
instar intent reflect           # Review recent decisions against stated intent
instar intent org-init [name]   # Scaffold ORG-INTENT.md
instar intent validate          # Check AGENT.md against ORG-INTENT.md
instar intent drift             # Detect behavioral drift over time
```

## Reflection

```bash
instar reflect job <slug>       # Reflect on a specific job
instar reflect all              # Reflect on all recent activity
instar reflect analyze [slug]   # Analyze reflection patterns
instar reflect consolidate      # Consolidate learnings
instar reflect run [slug]       # Run a reflection cycle
```

## Git Backup

```bash
instar git init                 # Initialize git backup
instar git status               # Show git state
instar git push                 # Push to remote
instar git pull                 # Pull from remote
instar git log                  # Show git history
instar git remote <url>         # Set remote URL
instar git commit [message]     # Create a commit
```

## Multi-Machine

```bash
instar machines                 # List all paired machines and their roles
instar machines remove <name-or-id>  # Revoke a machine from the mesh
instar whoami                   # Show this machine's identity and role
instar identity status          # This machine's AGENT identity posture + routing fingerprint (never key material)
instar identity adopt --from <sibling>  # Move this machine's identity aside and adopt the one a sibling publishes (after the operator's yes)
instar identity init --standalone --i-understand-peers-must-repin  # Mint a NEW agent identity when no sibling can serve one
instar pair                     # Generate a pairing code for a new machine
instar join <url>               # Join an existing agent mesh (--code <code>, --name <name>)
instar wakeup                   # Move the agent to this machine (transfer awake role)
instar leave                    # Remove this machine from the mesh
instar device-loss <action>     # Report lost devices from Terminal on the Mac: report, status or withdraw
```

Note: `whoami`, `pair`, `join`, `wakeup`, and `leave` are top-level commands, not subcommands of `machines`.

## Channels

```bash
instar channels login <adapter> # Authenticate a messaging adapter
instar channels doctor [adapter] # Diagnose adapter issues
instar channels status          # Show adapter status
```

## Relationships

```bash
instar relationship list        # List tracked relationships
instar relationship import      # Import relationship data
instar relationship export      # Export relationship data
```

## Playbook (Context Engineering)

```bash
instar playbook init            # Initialize playbook system
instar playbook doctor          # Diagnose playbook health
instar playbook status          # Show playbook status
instar playbook list            # List playbook items
instar playbook read <itemId>   # Read a playbook item
instar playbook add             # Add a playbook item
instar playbook search <query>  # Search playbook
instar playbook assemble        # Assemble context from playbook
instar playbook evaluate [log]  # Evaluate playbook against session
instar playbook lifecycle       # Run lifecycle management
instar playbook validate        # Validate playbook structure
instar playbook mount <path>    # Mount external data source
instar playbook unmount <name>  # Unmount a data source
instar playbook export          # Export playbook data
instar playbook import <file>   # Import playbook data
instar playbook eject [script]  # Eject a script for customization
instar playbook user-export <userId>  # Export user-specific data
instar playbook user-delete <userId>  # Delete user data (DSAR)
instar playbook user-audit <userId>   # Audit user data footprint
```

## Diagnostics

```bash
instar doctor                   # Run health diagnostics
instar review                   # Review system state
instar nuke <name>              # Remove an agent completely
instar nuke --here              # Remove the project-local install in this folder
instar migrate                  # Run pending migrations
instar upgrade-ack              # Acknowledge an upgrade
instar discovery                # Scan filesystem + registry + GitHub for existing agents
instar gate                     # UnjustifiedStopGate operator tooling (enforcement mode, kill-switch, logs)
instar telegram-origin enroll-browser <profileId>  # After a Telegram Web K update: read-only canary, enroll the build if reviewed (local-only, sends nothing)
```

`instar gate status` shows the durable authority breaker and its next automatic
probe. After repairing the provider, `instar gate reset-breaker` invokes the
authenticated `POST /internal/stop-gate/reset-breaker` operation so the next
Stop event may probe immediately.

`instar nuke` checks everything before it removes anything. It stops only the
sessions that started inside the agent's own folder. A session whose name
matches but that started in another agent's folder (for example `echo-wt-1`
while removing `echo`) is left running. A matching session that started
anywhere else makes nuke stop and list it with its id; run the command again
with `--also-stop <id>...` if it belongs to the agent. The auto-start entry is
removed first, and only when it points at the agent's folder. If any step
fails, nuke names it and exits non-zero instead of reporting the agent removed.

## Connect a manually started Codex session

```bash
instar codex connect <agent>            # Connect Codex to one agent’s Threadline tools
instar codex connect <agent> --dry-run  # Only show the entry that would be written
```

The command writes one Threadline entry in your shared Codex settings. Sessions that use those settings connect to the last agent you selected. The command respects `CODEX_HOME`. Instar supplies the entry itself for sessions it starts.

## Mobile pairing

Agents whose owner phones may add this agent with one Face ID tap. Edits `mobilePairing.ownerIntroducers` in the agent's own `.instar/config.json`; restart the agent after a change.

```bash
instar mobile introducer show [--json]               # Print this agent's own introducer entry, to add to an agent it creates
instar mobile introducer add --name <n> --key <key>  # Trust an introducer's owner phones on this agent
instar mobile introducer remove --key <key>          # Stop trusting an introducer
instar mobile introducer list                        # List the introducers this agent trusts
```

All four take `--dir <path>` for an agent directory other than the detected one.

## Workspace and worktrees

```bash
instar worktree create <branch> [slug]  # Create a sandbox-safe worktree under .instar/agents/<self>/.worktrees/
instar worktree register-keypair        # Register a per-worktree keypair for parallel-dev isolation
```

## Threadline relay

```bash
instar relay status             # Threadline relay connection status
instar relay start              # Start the relay listener (Phase 1+ listener daemon)
instar relay stop               # Stop the relay listener
instar listener install         # Install the listener as a launchd / systemd unit
instar listener logs            # Tail listener logs
```

## Power-user tooling

```bash
instar route <task>             # One-shot framework + model routing for a task description
instar dev:preflight            # Verify-only contributor guard: lint, CapabilityIndex tests, route-prefix warning
instar dev:ci-failures <pr>     # Print a PR's exact failing tests (file:line + assertion) via the check-run annotations API
instar dev:post-drive-transcript-audit --topic <id> --start <time> --end <time>
                                # Audit a supervised topic transcript for operator-seat UX findings and file framework-issue observations
instar dev:profile-node [pid]   # CPU-profile a running node process (SIGUSR1 + inspector + CDP) and print its hottest JS functions
instar dev:claim-check [paths...] --keywords <words...>
                                # Before a build: list open and recently merged PRs touching those paths, and specs matching the keywords
instar jobMigrate               # Migrate jobs between schema versions
instar ledgerCleanup            # Token ledger cleanup
instar memoryBackfillEvidence   # Backfill evidence rows into the memory index
instar org init "Acme Corp"     # Create ORG-INTENT.md for organizational intent
```

Docs coverage tracks the post-drive auditor capability as `instar post-drive-transcript-audit`; the shipped power-user command is `instar dev:post-drive-transcript-audit`.

## Feedback

```bash
instar feedback --type bug --title "Session timeout" --description "Details..."
```

## Testing a build on a throwaway agent

```bash
instar test-as-self --no-roundtrip                 # deploy the running dist into a throwaway agent home, boot it, verify, tear down
instar test-as-self --bot-token <secret-drop-id>   # add a real Telegram round-trip (token via Secret Drop, never raw)
instar test-as-self --keep --target <dir>          # leave the throwaway running for inspection
instar test-as-self --report-json <path>           # per-step JSON report
```

`instar test-as-self` deploys the `dist/cli.js` that is running it, so `node <worktree>/dist/cli.js test-as-self` tests a
branch without a release. It refuses a raw bot token and refuses to target a real agent home. See the
[throwaway-deploy guide](/guides/test-as-self/) for the steps and the report format.
