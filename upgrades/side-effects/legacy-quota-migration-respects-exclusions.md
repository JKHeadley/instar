# Side effects of gating the older quota migration on the exclusion record

**Change class:** correction — corrects: observed: the older quota migration chose its target by email and never read the operator's record of accounts set aside, a gap recorded in the design of #4889 and shown with a fixture that switched to a set-aside login — surface: when quota runs high the automatic migration no longer switches this machine to a login the operator set aside; a switch a person asks for by command is unchanged

Six runtime files change: src/commands/server.ts, src/core/accountPlacementExclusions.ts, src/monitoring/AccountSwitcher.ts, src/monitoring/CredentialProvider.ts, src/monitoring/QuotaManager.ts and src/monitoring/SessionMigrator.ts.

- **Over-block.** An active entry whose account id matches no known login holds every automatic email switch until the id is known or the entry ends. The same holds while the account pool is still starting. The log names the id once per hold.
- **Under-block.** A switch asked for by command may still choose a set-aside login. An account set aside on another machine is not seen here.
- **Quota protection.** When exclusions leave no target, the existing branch runs unchanged: a record below 90 percent, a pause at 90, a stop at 95. So with every alternative set aside, sessions can be paused or stopped where the older code would have switched.
- **Layer and authority.** The existing exclusion gate decides; no second reader of the record is added. The change narrows an automatic action and grants none. See docs/signal-vs-authority.md.
- **Interactions.** The gate is created earlier in the server's start, before the account pool, and reads the pool when it is asked. All earlier users of the gate keep the same function. The migration route still ignores a target named in the request.
- **Rollback of a late cancellation.** It uses the migration's existing rollback, which restarts the stopped jobs.
- **External surfaces.** Log lines only. No route, setting or stored format changes.
- **Multi-machine posture.** Machine-local, like the record itself. Sharing the record between machines stays open.
- **Rollback.** Revert the commit. There is no flag, migration or state repair.

## Seen before

- **Searched:** merged and open pull requests for `SessionMigrator` and `AccountSwitcher`, and the design of the placement exclusions.
- **Found:** 2026-12-21, #4889 (automatic account choice skips accounts set aside; its known gap 3 (b) names this path as the next change), 2026-09-24, #2069 (the scheduler pause is released when quota recovers), 2026-06-13, #1126 (credential writes go through one funnel), 2026-06-06, #944 (the quota collector runs without Telegram).
- **Differs:** #4889 covers every chooser that uses pool ids. This path knows only emails, so it needs a match by provider and email. The pause at 90 percent and the stop at 95 percent stay as they were.
