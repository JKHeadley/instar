# Side-Effects Review — Group: reply scripts resolve the auth token from the vault after a rotation

**Version / slug:** `group-reply-vault-fallback`

**Change class:** correction — corrects: observed: after an auth-token rotation on 18 Dec 2026, sessions started before it got 403 "Invalid auth token" from every reply script, and 401 with the env token unset, because no reply script asked the vault — surface: replies from long-running sessions keep sending after a token rotation

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The five reply templates (telegram, slack, app, whatsapp, imessage) resolve a missing or refused token from the vault in process, retry once only after the auth middleware's pre-handler refusal, and send credentials on curl's stdin | reply-vault-fallback.md | No token in argv, output or logs; scoped and stripped credentials keep today's refusal; never a second send; the vault is read only for the installed home's own server and for a session with the agent's own memory (scope unset, owner, system or open; person-*, place-*, none and unknown never) |

This group has one member. It names its reviewers and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main d48a4dcc. The member is one commit on that base; its tree was screened as one unit (unit, integration and e2e files selected by importer, all passing, and the narrow type check clean). The final tree adds only this record and the trace.
- **Scope:** src/templates/scripts/{telegram,slack,app,whatsapp,imessage}-reply.sh; src/core/PostUpdateMigrator.ts, src/core/SlackReplyRelayInstaller.ts and src/core/AppReplyRelayInstaller.ts (prior shipped template SHAs and markers, so installed copies refresh, including one pre-release copy hand-installed on one machine); scripts/blocking-decision-surfaces-baseline.json (the app relay's new sha256, still non-blocking); tests/unit/reply-scripts-vault-fallback.test.ts (new; it also covers the iMessage confirmation token), tests/unit/slack-reply-no-temp-files.test.ts (headers now read from stdin) and tests/unit/secret-externalization-survivability-migrator.test.ts (the iMessage migrator fixture carries the new marker); src/core/PostUpdateMigrator.ts also gains one @silent-fallback-ok note on the unchanged peer-place relay catch, which already returns its error in result.errors: the silent-fallback ratchet's 20-line window now reaches the new WhatsApp marker below it (a false positive, confirmed by the ratchet's owners); the spec, its plain overview, the member record and its release note.
- **Tier:** 1, declared below the credential risk floor on purpose, and recorded as such. It adds no new authority, only a way to succeed where the script failed, and every new decision is an invariant with an evidenced basis (no retry except after the refusal that proves no handler ran; never widen a scoped credential; never read the vault for a stripped launch). A revert is not complete on its own: it restores the packaged templates only (see Rollback cost).

## Seen before

Searched: git history of src/templates/scripts/*-reply.sh for secret, argv, vault and secret-get; upgrades/side-effects records for reply-script credentials and the vault; this change's own review and screen record.
Found: 2026-12-14 (#4716) the Telegram reply script moved its credentials and message text out of process arguments; the other four reply scripts kept the Authorization header in curl's argv, and none of the five read the vault. 2026-12-18 (Pacific) this change's revision 4 screen failed three test files (an agent-id header rule, the Telegram advisory test whose fake curl prints no status line, and the bound Slack test); revision 5 corrected all three. 2026-12-18 (Pacific) both non-author reviews held revision 5: the iMessage confirmation call carried the single-use send token in curl's -d argument, and the group record overstated the rollback and the memory scope; revision 6 corrected both.
Differs: this extends the stdin credential handling of #4716 to Slack, the app, WhatsApp and iMessage, including the iMessage send token, and adds what #4716 did not have: an in-process vault read for a missing or refused-as-stale token, with one retry only after the pre-handler refusal.

## Self-action
unbounded-self-action: none; none added: at most one retry per send, and only after the exact pre-handler refusal; no loop, timer or background work

## Signal vs authority
No block/allow surface. The retry keys on the server's own structured refusal and only decides whether one extra attempt is safe.

## Multi-machine posture
Machine-local by design: each machine's reply scripts read that machine's own vault through its installed home (machine-local-justification: physical-credential-locality). Nothing is replicated or proxied.

## Rollback cost
Reverting restores the packaged templates only. Installed copies can keep using the vault. To roll back, explicitly restore and verify each installed copy against its prior hash, or ship a rollback that handles both hash-based and marker-based installers. Telegram, Slack and the app are refreshed by hash, WhatsApp and iMessage by marker. While a copy stays, it behaves exactly as before whenever the session's token is valid. No data or state migration.

## Second-pass review

**Reviewer:** code: Increasing Throughput, independent non-author, CONCUR on revision 6 after its hold on the iMessage confirmation token was fixed, then on revision 7, which adds only records and one ratchet note. This composition: Jobs and Projects, independent non-author, CONCUR on revision 6 after its holds on the rollback and scope wording were fixed, then on revision 7 with this record inside the commit. The member's side effects: an independent non-author reviewer (two rounds, converged), then the owner of the live relay as reader of the installed copy (two revisions, concurred).
