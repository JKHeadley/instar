<!-- bump: patch -->
## What Changed
When one subscription login hits its rate limit during background model calls, only that login is paused. Other logins keep serving those calls. Before, a rate limit on any one Codex login paused every background Codex call for that framework.

## Why
Background checks run on several Codex logins. One busy login hitting its limit stopped all of them, even though other logins had room.

## What Stays the Same
A rate limit whose login is unknown still pauses the whole framework, as before. Timeouts and ordinary errors pause nothing. No account, setting, session placement or account swap changes. Walling an account after a usage-limit error works exactly as before.

## What to Tell Your User
Nothing needs telling. Background checks keep running when one of your subscriptions is busy.

## Summary of New Capabilities
Background model calls pause per login on a rate limit, not per framework.

## Evidence
Unit test tests/unit/llm-circuit-breaker-per-login.test.ts: a rate limit opens only the failing login, and other logins and unnamed calls still run; an unknown login falls back to the framework breaker; a timeout opens nothing; a login reopens after its window and the next call is its probe; a shed returns the framework's probe; configure, reset and the stand-in fallback work; when the provider reports a different login than the named one, on success, on an ordinary error and on a rate limit, the named login is not left paused.
