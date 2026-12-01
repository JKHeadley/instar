# Side-effects review: live engine-CLI tests are opt-in; two server tests use stand-ins

Tests only. No product source, build step, configuration or agent-installed file changes.

## What changes

- Two end-to-end tests that start the built server now route every engine CLI it could start to a stand-in, and give it its own tmux server, which the test ends by naming its socket.
- Tests that make a live engine call are opt-in: `RUN_LIVE_CLI_TESTS=1`; the Pi tests also accept `PI_TEST_BIN`.

## Skips and gates

One skip registration is added: `tests/integration/codex-usage-live-canary.test.ts`.

Existing conditions are tightened in: `gemini-cli-alive-lifecycle` (live call only), `gemini-setup-narrative-lifecycle`, `telegram-origin-codex-model-canary` (live case only), `pi-framework-real-binary`, `pi-rpc-adapter-real-binary`, `claude-reviewer-inbound-safety` (live suite only), `release-local-steps` (`gh` status check only).

Stubbed instead of skipped: `projects-api` uses a failing `gh` stand-in unless the opt-in is set.

No test or assertion is removed. `job-launch-lifecycle` gains one: its pane must resolve the stand-ins.

## What is given up

The live cases no longer run by default, and no CI job sets the opt-in today, so nothing runs them on a schedule.

## Known limits

- Other tests still start an installed CLI for its version or help text, or name an installed path. They are a separate, later change.
- Reading does not establish what third-party tools start internally, or runtime timing.
- The private tmux folder is created under `/tmp`, so the two server tests need a writable `/tmp`.

## Rollback

Revert the commit. No state or migration is involved.

## Second-pass review

**Reviewer:** a fresh independent reviewer subagent with no part in writing the change, by reading only; it ran nothing.

It refused earlier versions of a larger change containing these files, for a cleanup that could reach the machine's own tmux server, and concurred on these files' present content. This document and its trace were added after that and change no test.
