An agent running Codex could report private memory ready after a successful Claude Code check.
The status and the answer shared with other computers now require a supported engine and a passing check.
The launch and incoming message checks stay in place. No new engine is enabled.

# Private memory checks the selected engine

**Change class:** correction — corrects: observed: a passing Claude Code check gave a Codex agent a positive readiness result — surface: private memory status, team access and conversation placement

## Summary of the change

Both local and shared readiness must agree with the ability to start a private session. This is a reproducible status error. No disclosure of private memories is claimed.

## Decision-point inventory

The existing engine resolver selects the default engine. An unsupported engine takes precedence over a failed Claude Code check. A supported engine still needs the check to pass.

## 1. Over-block

A team phone that could previously join on Codex now encounters a refusal. An already paired member also loses access to team conversations there while unavailable. The device remains paired. The owner retains access. Returning to Claude Code with a successful check restores member access without pairing again.

## 1b. Simplest robust route

One function supplies the reason and the readiness decision. The pool uses the existing session manager method. No second engine list is required.

## 2. Under-block

Readiness is advisory for placement. The actual session planner and the inbound tracker still refuse unsupported private sessions independently.

## 3. Level-of-abstraction fit

SessionManager already resolves the engine. The server and phone routes continue to consume the same fields.

## 4. Signal vs authority compliance

A successful probe establishes only what the tested engine can do. It cannot authorize another engine.

## 4b. Judgment-point check

The owner still chooses the engine and privacy setting. Nothing changes either setting automatically.

## 5. Interactions

| Reader | Effect on Codex when Claude Code passes |
| --- | --- |
| GET /memory-privacy | Reports unavailable and gives the engine reason. The enabled setting and agentSessions policy are unchanged. |
| AgentServer teamGate | Refuses new invitations and protected requests from paired members. |
| Both AgentServer team standings and TeamSwitches | The People screen can show privacy as off on that computer even when the switch is on. |
| server.ts memoryPrivacyEnforced and appConversationMove | The pool no longer offers that computer as a destination for a member conversation. |
| planMemorySession and MemoryInboundTracker | Unchanged. Each still checks the actual engine and the underlying probe. |

## 6. External surfaces

An owner trying to invite a member first sees “Team members need memory privacy on. Turn it on first.” A paired member can see “Team access needs memory privacy, which is off right now. The owner can turn it back on.” Both are existing messages. No sentence changed.

## 6b. Operator-surface quality

The existing phone advice alone cannot fix an engine mismatch. The status response now supplies the existing explanation “Private memory needs Claude Code, and this agent runs on a different framework. Conversations for more than one person cannot run here until it uses Claude Code.”

## 6c. Delight the user

The owner can see the engine requirement before trying to repair an unrelated installation.

## 7. Multi-machine posture

Each computer reports its own capability. Older versions may still advertise a positive result until updated.

## 8. Rollback cost

Reverting restores the earlier report and team access decisions. No data migration or re-pairing is needed.

## Framework generality

The common engine resolver continues to handle configuration and environment defaults. All engines other than Claude Code receive the same unsupported result.

## Seen before

The inbound tracker already names the engine first. The agent session policy already requires a supported engine. This brings the other readiness readers into agreement.

## Class-Closure Declaration

No new timer, automatic action or persistent state is introduced.

## Second-pass review

**Reviewer:** No Security Stalls

The independent reader checked the engine priority, both refusals and the paired phone control at 14255c41 and confirmed the shared server configuration at b96f716c by reading the changes.

## Constitution check

The first review declined the input because an existing dummy credential appeared in the test context. The lifecycle test now shares one configuration between server and manager, as production does. The detector was unchanged. The complete revised input passed screening and was checked against 112 standards.

Rule 30 raised one concern about support across engines. The limitation is real. Before this change, neither the session planner nor the inbound tracker could start these conversations on Codex. A positive status did not provide isolation. The corrected report closes team entry where those conversations cannot run. The shared predicate remains the place to add another engine once its private sessions work. There is no change to ordinary single-person Codex conversations.

## Verification

On 24 December the original code joined with main d2d3853a failed exactly one test in each tier. The pool result, the status route and the lifecycle check each returned a positive answer for Codex. The focused cases exercise the pool result, status route, startup wiring and access from an already paired phone.

The final run at b96f716c passed 78 unit, 49 integration and 19 lifecycle cases across 13 files, with none skipped. The paired member received a refusal with Codex, the owner retained access and the same member phone worked again after returning to Claude Code.
