# Upgrade Guide — vNEXT

<!-- bump: minor -->

## What Changed

Agents can now record what they have already proved they can do on an account: an access-evidence record. Each record names the account, the service, the action and what it applies to, how it was proved (a capability check, a permission answer or a readback of a finished change), and when it stops counting. Records hold references only: the validator refuses anything shaped like a secret and over-long fields, and drops unknown fields. Every record in this release is the writing session's own word and is labelled `claimed` or `unverified`. Records replicate to this agent's other machines as the `action-evidence` journal kind, with tombstones for revocation, and never authorize an action. The machine doing the work still checks its own access.

Two existing checkpoints now show that evidence and take notes, without changing any decision:
- The External Operation Gate's answer carries an `accessEvidence` field. The gate hook adds one line, "Recorded evidence for <service>: <n> fresh", to whatever it already prints, but only when records exist.
- The outbound message review, `POST /messages/send` and the Threadline send record whether a message asked someone else to act. That judgment comes from a separate observe-only model check on its own queue, capped at 50 cents a day. It runs after the review has answered and adds no delay to any send. They also record whether fresh evidence existed when the ask was made.

The counts are served at `GET /access-evidence/observations/summary`, merged across machines with `?scope=pool`, for the recurring model review to read.

The Telegram and Slack relay scripts accept `--action-ref <record id>` and `--request-kind delegated-ask`, placed before the topic id, and report their flags with `--help-flags`.

The feature is on for development agents and off on the fleet. The settings are `accessEvidence.enabled` and `multiMachine.stateSync.actionEvidence.enabled`. With both off, behaviour is exactly as before.

## What to Tell Your User

Before I ask you, a vendor or another agent to do something, I now check whether I have already proved I can do it myself, and I keep a note when I have. For now this only takes notes, so nothing I send is held back. The notes show how often I ask for help I didn't need, which tells us whether the next step should start catching those asks.

## Summary of New Capabilities

- `POST /access-evidence`, `GET /access-evidence`, `POST /access-evidence/:id/revoke`
- `GET /access-evidence/observations/summary?scope=local|pool`
- An informational `accessEvidence` field on `/operations/evaluate` and on the outbound review answers
- Relay-script flags `--action-ref`, `--request-kind` and `--help-flags`

## Evidence

The spec converged in six review rounds and has its own ELI16 overview (`docs/specs/access-evidence-observe.md`, with its convergence report). Unit, integration and end-to-end tests are listed in the side-effects review. The rule that decisions are unchanged is tested directly: each checkpoint's decision object is byte-identical with the feature on and off.
