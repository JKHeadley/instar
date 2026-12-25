# A signed read needs no address approved for the token: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 at 20:55 one machine was missing from five of 23 views of all machines, at every look, refused for its address although these reads send no token — surface: views of all machines and the disk watcher

Tier 1. Runtime files: src/server/poolPeerFetch.ts, src/server/routes.ts, src/server/maturationBoardRoutes.ts, src/server/mobilePairingRoutes.ts, src/server/notificationPoolRead.ts, src/server/ownedRepoRoutes.ts, src/server/diskStewardRoutes.ts and src/monitoring/diskSteward/wiring.ts. Test files: tests/unit/peer-read-address.test.ts and tests/integration/pool-views-signed.test.ts.

- **Harm removed.** On 24 December 2026 at 20:55 one of five machines was missing from five of 23 views that show all machines (decision quality, judgments, completion claims, disks and topic lists), at every look, because its address may not receive an access token. Since that morning these reads go signed and send no token, so the address no longer matters for them. Possible behind it, not seen: the disk watcher leaves the same machine out without a word, so a low-disk warning due there would not be posted.
- **Smallest change.** One shared check, peerReadAllowed, asks for an approved address only when the read would send the token. The nine places that asked too early use it.
- **Left out on purpose.** The rule which addresses may receive a token, which is unchanged; views whose reads are not signed yet; and commands to other machines.
- **Over-block.** Less than before: a machine is no longer refused for a rule that does not apply.
- **Under-block.** The token cannot reach a refused address. A read goes signed when it is a plain read, carries the token header and has a path on the signed list; when that signed read fails, it throws and is not repeated with the token. A server without a configured token has nothing to send; its disk read is then a direct one without a token.
- **The answer to a disk warning.** It had an unsigned way that sends the token. For a refused address that way is now closed.
- **First phone only.** The check whether another machine already has an owner phone counted such a machine as not checked and refused the setup. Now it is really asked. If it does not answer, it still counts as not checked.
- **Layer and authority.** The rule for the token keeps its authority. This change only stops asking it where no token is sent. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a change between machines. A machine with an address that may not receive a token is now read by the others when the signed way is set up. Without the signed way it is left out as before. An older machine refuses the signed read and is shown as failed, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the signed reads, every place that checks an address before it reads another machine, and open changes that touch them.
- **Found:** #5076 and #5080 of 24 December made these reads signed. #5080 and #5103 already skip the address check for the views they touched. The other places kept the old order.
- **Differs:** this change gives the rule one name, uses it in the remaining places, and adds a test that finds a place that checks too early.

## Constitution check

One run, completed, one possible finding.

- **Bug-Fix Evidence Bar.** The finding is right that the live fault can only be seen gone after an installation. The record now says so and does not claim it. What is shown before that: the fault was seen live, the new tests fail without the repair for that very reason, and they pass with it. After the installation the same five views are looked at again.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: it concerns how machines read each other, not the program in a session.
