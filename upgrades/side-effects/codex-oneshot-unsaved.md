# Background Codex calls no longer fill the disk with saved sessions: side effects

**Change class:** correction — corrects: observed: on one computer the Codex databases reached 28.7 GiB because every short background call was saved as a session, about 9,000 a day on one login — surface: the disk no longer fills with saved background calls

Tier 1. Runtime file: src/core/CodexCliIntelligenceProvider.ts. Test files: tests/unit/codex-cli-provider-execjson.test.ts and tests/unit/core/CodexCliIntelligenceProvider-account.test.ts.

- **Harm removed.** Each background call on a pool account left a saved session with its prompt. The Codex databases on one computer reached 28.7 GiB and grew by about 1 GiB in 8 hours, with 45.9 GiB of disk left.
- **Smallest change.** The Codex flag `--ephemeral` on calls that run on a pool account, and no session id for them in the usage record.
- **Which setting removes it.** None in Instar. The flag belongs to the single call.
- **Left out on purpose.** The two callers in the Codex adapter folder, whose use was not measured; any clean-up of old sessions; a new setting; a check of the Codex version.
- **Over-block.** Nothing is blocked.
- **Under-block.** Calls on the ambient login are still saved. An agent without an account pool reads its usage limits only from its newest saved session, and with no reading younger than 15 minutes it stops new work.
- **Usage record.** The ledger pairs a call that names a session with that session's file, and reads all open pairs on every round. Without a file such a pair would stay open for good. So the call names no session, and no pair is opened. Its tokens are counted from the call itself, when it runs in the default JSON mode and Codex reports usage. In plain mode (`codexExecJson` false or `INSTAR_CODEX_EXEC_JSON=0`) a call reports no usage, and until now its saved session was the only source; on a pool account those tokens are no longer counted. What else is lost: the ledger no longer files these calls under the login that served them, and the older token table no longer lists them. The feature metrics still name the account of each call.
- **Usage limits of pool accounts.** They are read live from Codex first. The newest saved session answers only when that read fails, or always when the live read is switched off (`subscriptionPool.codexLiveQuota` false). In both cases the answer now gets old on a login without conversations. No separate stop rule for pool accounts hangs on its age.
- **Layer and authority.** The provider already sets the arguments of these calls. No new authority. See docs/signal-vs-authority.md.
- **Interactions.** Nothing resumes these calls. The result comes from the result file of the call, not from the saved session.
- **External surfaces.** One more argument to Codex. A note of May 2026 says the flag hung on Codex 0.130.0. On 0.177.3 seven of seven real calls answered, six of them with the arguments used here. On 0.172.0, which another computer has, one of one answered in 4.9 seconds.
- **Multi-machine posture.** Machine-local by design: each server starts its own calls and each computer has its own Codex files.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the provider file, every use of the flag in the repository, open pull requests that touch these files, and every reader of saved Codex sessions.
- **Found:** a note in the Codex adapter folder left the flag out because of the hang on 0.130.0, and accepted the saved sessions as the price. The setup wizard already uses the flag, and so did a bench script of November 2026 with the same output mode as here.
- **Differs:** the hang is not seen on 0.177.3, and the price has become 28.7 GiB.

## Constitution check

One run on this record, completed, three possible violations.

- **Judgment Within Floors.** The 15-minute age of a usage reading stops all new work. That rule exists already and is not changed here. The change is shaped so that it does not trigger the rule.
- **Cross-Store Coherence Is an Invariant.** The older token table no longer lists these calls. True, and named above. In the default mode no total is counted twice or lost in the usage ledger, and that table shows saved sessions, which these calls no longer have.
- **Bug-Fix Evidence Bar.** The calls show that the flag works, not that the disk stopped growing. True until the change is installed. Then the number of saved one-off sessions on the counted login is read again for one day. The other installed version was tested after this run.
