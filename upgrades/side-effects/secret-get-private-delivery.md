# Private secret retrieval

**Change class:** correction — corrects: observed: vault output could reach an unintended destination during redirection — surface: private secret delivery

**Side effects:** The vault helper refuses unsafe output destinations while keeping existing scalar pipe capture during migration, an installed normal-chrome-browser skill has its old vault sentences replaced whole once, and the CLAUDE.md update still adds the Secret Drop atomic use-and-consume bullet when the new vault --run guidance is already present.

A selected leaf can be delivered to a command's stdin with both child output streams suppressed. Built-ins can receive it through an explicitly configured separate inherited pipe on descriptor 3. Terminal, regular-file and merged stdout/stderr requests are refused. The temporary scalar pipe mode emits a fixed deprecation notice. A distinct pipe alone cannot distinguish shell capture from a transcript collector. Aggregate arrays require a named leaf.

The update refreshes the bundled helper and load assessment script, and patches known guidance. In the normal-chrome-browser skill, a separate update step (migrateNormalChromePrivateVaultInput, run after the other skill steps) replaces each previously shipped sentence that named the vault helper with its current sentence, wherever it still appears word for word. This covers the last release text, the macOS and Windows release text and the first release text kept in an edited copy. It keeps the file's own line endings (LF or CRLF), leaves a sentence the agent rewrote alone, and finds nothing on a second run. The shipped skill text is built from the same sentence constants, so the two cannot drift. The output warning (run mode discards the client's output) and the private pipe route for a needed response are unchanged. The earlier version of this change swapped only the command inside the skill and left the old words around it. It also ran again on each update for an edited copy, so an edited skill changed on every update. Custom callers retain scalar pipe capture during the compatibility window. The fleet inventory and migration precede the later strict cutoff. Synthetic fixtures verify compatibility and containment.

## Revision 2 (13 December 2026, after the Group 17 failure)

The new vault guidance (the Session Boot Self-Knowledge rule and the vault lookup upgrade) contains `--run -- `. The older Secret Drop step in migrateClaudeMd skipped its atomic use-and-consume bullet whenever `--run -- ` appeared anywhere in the document, so an agent updating in place would never be told about Secret Drop's `--run` mode. The presence check is now scoped to Secret Drop itself: the dedicated bullet (`**Atomic use-and-consume`) or a `secret-drop-retrieve.mjs` invocation carrying `--run -- ` inside one code span. The anchor, inserted text, old guidance upgrades and repeat-run behavior are unchanged. No other step in PostUpdateMigrator checks for `--run` across the whole document, and the browser password step has its own marker. Four regression cases were added to tests/unit/PostUpdateMigrator-secretDropHardenedRetrieve.test.ts: unrelated secret-get `--run` guidance, existing atomic guidance, a second run with no duplicate, and a stale copy whose old boot guidance is upgraded in the same run. Every existing assertion is kept. The fixtures use placeholder names only.

## Seen before

- Searched: Compared the proposed changes and original pull request #3899 against main 62c15b6d on 13 December 2026.
- Found: 2026-11-26. The November private delivery proposal describes the unsafe redirection case.
- Differs: The helper refuses unsafe output destinations. Existing scalar pipe capture remains available during migration.
- Searched (revision 1, 13 December 2026): the screen 903 result for tests/unit/PostUpdateMigrator-normalChromeBrowser.test.ts and tests/integration/normal-chrome-browser-update.test.ts, and the frozen skill fixtures v1, v2 and v3.
- Found: 2026-12-13. Screen 903 failed four unit cases and two integration cases, because the skill upgrade rewrote only the command and repeated on edited copies.
- Differs: whole old sentences are replaced in a separate step that is a no-op once applied; the frozen fixture hashes are unchanged.
- Searched (revision 2, 13 December 2026): review-3899-r1-g17.md, the Group 17 (#4667) failure and every `--run` check in src/core/PostUpdateMigrator.ts on a rebuild over main ac3dec6403.
- Found: 2026-12-13. The Secret Drop step's document-wide `--run -- ` check was satisfied by the new vault guidance and suppressed the atomic use-and-consume bullet.
- Differs: the check now looks only at the Secret Drop bullet or a secret-drop-retrieve.mjs invocation, so the two helpers no longer share one marker.

## Earlier review

**Reviewer:** One Decision Card, independent reviewer, 2026-12-13 at 01:50 PT. CONCUR on trial a1f6f44e over 62c15b6d.

The reviewer checked old callers with the new helper and new callers with the old helper. A dummy value passed through the private pipe in both bash and zsh. Terminal output, ordinary files and merged output streams were refused. The consumer's output is discarded in run mode. A caller that needs the response should use the private pipe. Legacy scalar capture emits a deprecation notice on each use.

Revision 1 (13 December 2026, the skill upgrade step above) was reviewed separately below. The reviewer concurrence above covers the trial a1f6f44e only.

## Earlier review of revision 1 (historical)

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 11379b35. The upgrade now replaces the old shipped sentences after the platform migrations. The fresh install uses the same new sentences, including the warning that consumer output is discarded. The old single-command substitution is gone. The update preserves unrelated edits and line endings, and none of the new sentences includes its old text. The original test assertions remain, with new checks for repeat updates and edited copies. The helper and its callers are unchanged from the earlier review. The two affected suites still need a fresh run.

The reviews above cover earlier revisions only.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 003f4e8399. I compared the revision with the earlier trial on the same base. The migration now recognizes the atomic Secret Drop bullet or a retrieval command with its own run flag. A vault example alone leaves the insertion path open. The earlier assertions remain intact. Four added cases cover both helpers together, existing guidance, repeated migration and upgrading the older vault wording. The expanded migration and template tests still need to run.
