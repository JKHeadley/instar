# The hourly copy of an agent's files says honestly which changes were signed and checked: side effects

**Change class:** correction — corrects: observed: on computers whose signing program does not accept the form of the machine key, changes went out unsigned, and changes from other computers were never checked although the code had a place for it. — surface: the copy of agent files between its own computers through Git.

Tier 1. Runtime file: src/core/GitSync.ts, scripts/git-machine-sign.mjs (new). Test file: tests/unit/git-sync-commit-signing.test.ts.

- **Harm removed.** The machine key of an agent is stored in a form that some versions of the signing program do not accept. Changes then went out unsigned. The check of incoming changes was an empty place in the code: it always answered with an empty list, which reads as if nothing was wrong.
- **Smallest change.** One small program of 43 lines signs with the key that already exists, and only where the usual program refuses it. Incoming changes are compared with the keys known before the pull, and each one gets one of four answers: verified, unsigned, failed or unchecked. If Git cannot list the incoming changes, the whole check is recorded as unchecked.
- **Left out on purpose.** Nothing is refused or held back. Unsigned changes are still taken and still sent. No key is replaced and no second private key file is written. Computers whose signing program works keep using it.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a foreign or unsigned change is still taken. It is only written down.
- **Failure.** If neither program can sign, copying continues unsigned and the agent reports it. If the keys, the list or the range of changes cannot be read, the answer is "unchecked" and the copy goes on.
- **Does the server wait?** A pull that brings changes takes longer by the time of the checks, after five seconds the program starts no more signature checks for that pull, and one that is running may still take a few seconds. A pull without changes waits for nothing new.
- **Layer and authority.** No new right. The program signs with the key this computer already had. The answers of the check decide nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer signs with its own key. Each checks with the keys it knew before the pull, so a pull cannot bring the key that makes it look good. A computer that was removed does not count as known. The computer that pulled the changes records the results in its security log. This change adds no page, route, message or access right for them.
- **External surfaces.** No new route, setting or button. The notice about failed signing stays one notice; one half sentence in it is now true again.
- **Rollback.** Revert the commit. On a computer that used the small program, the next start finds the usual program refusing the key, switches signing off and sends the changes unsigned, as before.
- LIVE: on for every agent that keeps its files equal through Git; nothing to set.

## Seen before

- **Searched:** the code that sets up signing, the key files, the pull and its repair branches, the list of trusted keys, and earlier changes about signing.
- **Found:** one key file name, one notice about failed signing, and an empty place for the check.
- **Reused:** the existing key, the existing notice, the existing list of own computers, and the verification of the installed signing program.
- **Not a repeat:** an earlier change made the notice about failed signing truthful and sent it once. It left the key and the check as they were.
- **Honest limit:** the answers are written down and stop nothing.

## Constitution check

One completed run on 31 December 2026 at 17:07 Pacific, 113 standards, 2 possible points. One changed the text, one is kept:

- **Five seconds for the checks of one pull (Judgment Within Floors):** kept. The checks run inside the server, and nothing else there can run meanwhile: without a limit, a long list of incoming changes would hold up messages and the person's page. What is not reached is called "unchecked" and never good. Nothing is decided by these answers, so an unchecked change costs nothing but the knowledge.
- **Who may see the record (An Instar Agent Always Serves a Team):** changed. The paper now says: The computer that pulled the changes records the results in its security log. This change adds no page, route, message or access right for them.

## Framework generality

Signing and checking run in the server and do not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
