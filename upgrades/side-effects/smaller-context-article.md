# The rule that a smaller context never costs coherence is now in the rule book: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the source and a design document on main named this article, and the standards registry did not contain it — surface: docs/STANDARDS-REGISTRY.md, the reviewer question of /spec-converge and a warning at commit time

Tier 1. Runtime file: docs/STANDARDS-REGISTRY.md, docs/constitution-alignment-map.md, skills/spec-converge/SKILL.md, scripts/warn-context-reductions.mjs, .husky/pre-commit, src/core/PostUpdateMigrator.ts. Test file: tests/unit/warn-context-reductions.test.ts, tests/unit/spec-converge-smaller-context-question.test.ts, tests/unit/standards-coverage-ratchet.test.ts.

- **Harm removed.** On 26 December 2026 a comment in the source and a design document on main named the article "A Smaller Context Never Costs Coherence" and one of its obligations, but the rule book did not contain it. A reviewer who followed the name found nothing, and no review asked for the evidence the article requires.
- **Smallest change.** The approved text enters the registry unchanged, with its line in the parent article, the generated tree, the alignment map and the family audit. The promised question stands in the review skill, and a small script prints the promised warning.
- **Left out on purpose.** Every other article, every review step, and everything a session loads. No reduction is switched on, off or judged by this change.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: the warning does not see a place outside its list.
- **Failure.** If the script cannot run, its error is printed and the commit goes on: it is a warning and must not become a refusal. An empty change prints nothing. An installed copy of the review skill that was edited is left alone and reported.
- **Does the server wait?** One short program at each commit. No waiting for anything.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Text and one development script. Nothing is stored or shared between machines.
- **External surfaces.** The registry, the review skill in its installed copies, and the terminal of somebody who commits a change to Instar.
- **Rollback.** Revert the commit. Installed copies keep the question until the next update of that skill; it is only a sentence.
- LIVE: on with the installation.

## Seen before

- **Searched:** the title, its identifier and the wording of the question in documents, skills, source, scripts, tests and release notes of main, and in open pull requests.
- **Found:** the article was named in two places on main and written in none. The question and the warning did not exist.
- **Reused:** the update path that already brings one marked block into installed copies of the review skill. It now serves both blocks.
- **Honest limit:** the warning knows five kinds of places. A new way to make a context smaller is not seen by it.

## Constitution check

One completed run, 113 standards, three possible points, all answered. No code changed after it; one sentence of this record did.

- **Does the second book need the article too?** Yes. The same text, word for word, is proposed there as Rule 132 in JKHeadley/instar-2#212, and that change lands first. Constitutional Alignment keeps the two books in line and has read both texts.
- **What does the warning prevent that the question does not?** The question reaches only changes that come with a plan to review. A small change to one of the known places often has none, and it can still take something out of a session's view. The warning is part of what the owner approved with the article. It is one script without a setting or a stored file.
- **Is it shown that a review really asks?** No. Shown is that the question stands in the review skill and reaches installed copies. The record said more than that and has been corrected. The first plan reviewed after the installation is looked at once.

## Framework generality

The registry and the question are the same on every framework. The update reaches the copies for claude-code, codex-cli and the shared skill folder.
