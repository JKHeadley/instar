# Private secret retrieval

**Change class:** correction — corrects: observed: vault output could reach an unintended destination during redirection — surface: private secret delivery

**Side effects:** The helper refuses unsafe output destinations. Existing scalar pipe capture remains available during migration. An installed normal-chrome-browser skill has its three old vault sentences replaced whole, once, so an untouched copy matches a fresh install; edited text is kept.

A selected leaf can be delivered to a command's stdin with both child output streams suppressed. Built-ins can receive it through an explicitly configured separate inherited pipe on descriptor 3. Terminal, regular-file and merged stdout/stderr requests are refused. The temporary scalar pipe mode emits a fixed deprecation notice. A distinct pipe alone cannot distinguish shell capture from a transcript collector. Aggregate arrays require a named leaf.

The update refreshes the bundled helper and load assessment script, and patches known guidance. In the normal-chrome-browser skill, a separate update step (migrateNormalChromePrivateVaultInput, run after the other skill steps) replaces each previously shipped sentence that named the vault helper with its current sentence, wherever it still appears word for word. This covers the last release text, the macOS and Windows release text and the first release text kept in an edited copy. It keeps the file's own line endings (LF or CRLF), leaves a sentence the agent rewrote alone, and finds nothing on a second run. The shipped skill text is built from the same sentence constants, so the two cannot drift. The output warning (run mode discards the client's output) and the private pipe route for a needed response are unchanged. The earlier version of this change swapped only the command inside the skill and left the old words around it. It also ran again on each update for an edited copy, so an edited skill changed on every update. Custom callers retain scalar pipe capture during the compatibility window. The fleet inventory and migration precede the later strict cutoff. Synthetic fixtures verify compatibility and containment.

## Seen before

- Searched: Compared the proposed changes and original pull request #3899 against main 62c15b6d on 13 December 2026.
- Found: 2026-11-26. The November private delivery proposal describes the unsafe redirection case.
- Differs: The helper refuses unsafe output destinations. Existing scalar pipe capture remains available during migration.
- Searched (revision 1, 13 December 2026): the screen 903 result for tests/unit/PostUpdateMigrator-normalChromeBrowser.test.ts and tests/integration/normal-chrome-browser-update.test.ts, and the frozen skill fixtures v1, v2 and v3.
- Found: 2026-12-13. Screen 903 failed four unit cases and two integration cases, because the skill upgrade rewrote only the command and repeated on edited copies.
- Differs: whole old sentences are replaced in a separate step that is a no-op once applied; the frozen fixture hashes are unchanged.

## Earlier review

**Reviewer:** One Decision Card, independent reviewer, 2026-12-13 at 01:50 PT. CONCUR on trial a1f6f44e over 62c15b6d.

The reviewer checked old callers with the new helper and new callers with the old helper. A dummy value passed through the private pipe in both bash and zsh. Terminal output, ordinary files and merged output streams were refused. The consumer's output is discarded in run mode. A caller that needs the response should use the private pipe. Legacy scalar capture emits a deprecation notice on each use.

Revision 1 (13 December 2026, the skill upgrade step above) was reviewed separately below. The reviewer concurrence above covers the trial a1f6f44e only.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 11379b35. The upgrade now replaces the old shipped sentences after the platform migrations. The fresh install uses the same new sentences, including the warning that consumer output is discarded. The old single-command substitution is gone. The update preserves unrelated edits and line endings, and none of the new sentences includes its old text. The original test assertions remain, with new checks for repeat updates and edited copies. The helper and its callers are unchanged from the earlier review. The two affected suites still need a fresh run.
