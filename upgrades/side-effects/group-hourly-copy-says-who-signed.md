- **Harm:** The machine key of an agent is stored in a form that some versions of the signing program do not accept. Changes then went out unsigned. The check of incoming changes was an empty place in the code: it always answered with an empty list, which reads as if nothing was wrong.
- **Smallest change:** One small program of 43 lines signs with the key that already exists, and only where the usual program refuses it. Incoming changes are compared with the keys known before the pull, and each one gets one of four answers: verified, unsigned, failed or unchecked. If Git cannot list the incoming changes, the whole check is recorded as unchecked.
- **Left out on purpose:** Nothing is refused or held back. Unsigned changes are still taken and still sent. No key is replaced and no second private key file is written. Computers whose signing program works keep using it.

# Side-Effects Review — Group: the hourly copy of an agent's files says honestly which changes were signed and checked

**Version / slug:** `group-hourly-copy-says-who-signed`

**Change class:** correction — corrects: observed: on computers whose signing program does not accept the form of the machine key, changes went out unsigned, and changes from other computers were never checked although the code had a place for it. — surface: the copy of agent files between its own computers through Git.

## Summary of the change

configureCommitSigning falls back to scripts/git-machine-sign.mjs when ssh-keygen refuses the key. sync() freezes the trusted public keys before the pull and records a status for each incoming commit in commitChecks and in the security log.

## Composition

The single member is upgrades/side-effects/hourly-copy-says-who-signed.md, with its plain record upgrades/side-effects/hourly-copy-says-who-signed.eli16.md and its release fragment upgrades/next/hourly-copy-says-who-signed.md.

## Decision-point inventory

None by a model. Signatures are checked by the installed signing program.

## 1. Over-block

Nothing is refused, held back or removed because of an answer.

## 2. Under-block

A change that is unsigned or not from a known computer is still applied. This is the same as before, but now it stands in the record. After five seconds the program starts no more signature checks for that pull, and the remaining changes stay "unchecked".

## 3. Level-of-abstraction fit

Simplest sound route: the one class that sends and fetches these changes. The list of trusted keys for other tools is now built by the same function.

## Framework generality

Signing and checking run in the server and do not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

No new right. The program signs with the key this computer already had. The answers of the check decide nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made by a model. No model call is added.

## 5. Interactions

The guard that refuses old or unknown entries in the list of computers stays as it is and runs after the check. Signing for other repositories on the computer is not touched: the setting is written into this one repository. If an update moves the small program, the next start tries again and writes the new place.

## 6. External surfaces

No new route, setting or button. The notice about failed signing stays one notice; one half sentence in it is now true again.

## 7. Multi-machine posture

Each computer signs with its own key. Each checks with the keys it knew before the pull, so a pull cannot bring the key that makes it look good. A computer that was removed does not count as known. The computer that pulled the changes records the results in its security log. This change adds no page, route, message or access right for them.

## 8. Rollback cost

Revert the commit. On a computer that used the small program, the next start finds the usual program refusing the key, switches signing off and sends the changes unsigned, as before.

## Conclusion

Each computer keeps using its own key, and an incoming change is called verified only when a known computer signed it. Four cases failed on the code before this change: signing with the original key, a pull without a list of computers, a pull with one unreadable key, and a pull with signed, unsigned and foreign changes. With the change all four give the answer that is right for them.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The check goes through the incoming changes once. After five seconds the program starts no more signature checks for that pull. Nothing is repeated.

## Evidence pointers

tests/unit/git-sync-commit-signing.test.ts. Four cases failed on the code before this change: signing with the original key, a pull without a list of computers, a pull with one unreadable key, and a pull with signed, unsigned and foreign changes. With the change all four give the answer that is right for them.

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

## Second-pass review

**Reviewer:** echo-identity-and-security-levels, a session that did not write the code, on 31 December 2026. It described the repair and read every version; a builder of Increasing Throughput wrote it.

**Verdict:** PASS on the code

1. The first version could say "failed" when the list of computers was missing. An absent list loads as an empty one. It now says "unchecked", with one case for an absent list and one for a single unreadable key.
2. A test run on a Mac showed that the signing program gives the same exit code for every refusal, its own trouble included. The reviewer required independent evidence before an intact signature is called foreign. "Failed" now needs evidence: a named mismatch, or an intact signature whose own key is not in the complete list.
3. The keys are frozen before the pull, so an incoming change cannot bring the key that verifies it. A removed computer stays outside, also if its old entry still says active.
4. No new refusal, no replaced key and no second file with a private key. Unsigned stays possible.
5. The lines were carried to a newer base and compared there byte for byte by the reviewer.
6. The reviewer read the source and ran no suite. The test runs, the type check and the code rules are listed apart.
