# A later wish takes the place of the one it contradicts: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and in a trial with invented sentences, the opposite of a kept wish was only counted under the same entry and never stored — surface: GET /preferences/session-context and POST /corrections/analyze

Tier 1. Runtime file: src/monitoring/CorrectionLedger.ts, CorrectionAnalyzer.ts, correctionFirstMention.ts, src/core/PreferencesManager.ts. Test file: tests/unit/correction-first-mention.test.ts, PreferencesManager.test.ts, tests/e2e/correction-learning-lifecycle.test.ts.

- **Harm removed.** Two wishes made of the same words share one entry: "use red" and "do not use red" with a short form, or "blue rather than red" and "red rather than blue". The first sentence stays, the later one is only counted. The session start then shows the opposite of what the person last asked for. Seen in the code and in a trial with invented sentences on 26 December 2026; no live case was counted.
- **Smallest change.** If the later wording passes the same judgment as a first mention, it replaces the kept sentence and the entry opens again, so that it is stored at once. In a group of similar wishes only the one mentioned last can count at its first mention; an earlier one that is still open waits for repeats as before. The start text says plainly to follow the wish higher up in the list.
- **Left out on purpose.** The entry key, the word list and the grouping. Opposites with different keys that are stored at different times stay as two entries, the newer one first; so does the opposite of a wish that was stored through a group. If the person then goes back to the first wording in exactly the same words, that entry is already stored and is not stored again. A self-violation pattern that somebody entered by hand stays when the sentence changes, because it is never cleared silently; it only writes a note, which may then name the new wish. These limits are named, not solved. Jev looks for them in the count that follows one week after the switch goes on, and that count decides whether they need a change.
- **Over-block and under-block.** Over-block: a later opposite that one of the checks does not trust does not replace the kept wish; that is the state before. Under-block: a sentence that both models wrongly call lasting replaces a good one. It is advice at session start, below real instructions, and the next message can put it right.
- **Failure.** The sentence, its answers and the reopened state are written in the same transaction as the mention itself. If the run at once fails, the entry stays open and the weekly run finds it.
- **Does the server wait?** No. It happens in the step that records a wish, in the background, with one database write as before. No new call and no wait.
- **Layer and authority.** It decides only which of two wishes is shown as advice. It blocks and permits nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine judges only its own messages. The replaced sentence travels under the same key, as every stored wish does today. Where two machines hold different sentences under one key, the one recorded last wins, in whatever order they arrive. The self-violation pattern stays on its machine, as before.
- **External surfaces.** The start text of a session shows the later wish. With the switch off only one thing changes: the first line of the list is clearer. No route, setting or message is added.
- **Rollback.** Turn the switch off, which works at once, or revert the commit. No column, key or file format changes.

## Seen before

- **Searched:** every reader and writer of a kept wish: the ledger, the analyzer, the driver, the preference file, the copy for other machines and the self-violation signal; open pull requests and waiting changes.
- **Found:** the preference file already overwrites the sentence under the same key, and the copy for other machines follows it. Only the ledger kept the first wording.
- **Set aside:** keeping the short form of "do not" in the key. It would miss wishes that differ only in the order of their words.
- **Differs:** the change before this one took the early yes back when another wording came. This one lets the later wording win if it is judged lasting itself.

## Constitution check

The check was completed twice on this record, on 26 December 2026, against 112 standards, the last time on the final text. The first run named six points, the last one four; all are answered here.

- **Intelligence Infers, Keywords Only Guard.** The check for a sentence that loosens a rule needs a loosening word and a safety word together. It only guards: a hit means that the sentence waits for repeats, as before. It is there because an entry brings its count along, and a loosening sentence must not profit from mentions of the rule itself.
- **Judgment Within Floors.** Separate wishes do not displace each other. Each one is judged and stored when it is said. "Only the last one" applies to wishes in one group of similar sentences that are still open together, and there the earlier one waits for repeats. One message replaces at most one entry because one message is worded into one wish; this is no new limit.
- **Verify the State, Not Its Symbol (last run).** A hand-made self-violation pattern stays when its sentence changes. A wrong note can be put right by whoever wrote the pattern; a pattern that was silently deleted is lost. No program enters such patterns.
- **Verify the State, Not Its Symbol (first run).** The count does not carry the new wording in. It is stored because both models called it lasting. The count goes on for the entry, which also covers the same wish in other words.
- **Never-Waste Feedback, No Deferrals.** Four limits stay and are named: a hand-made self-violation pattern stays with a changed sentence, because it is never cleared silently; opposites with different keys, the opposite of a wish stored through a group, and going back to the first wording word for word. No live case is known. Jev owns the switch and looks for them in the count one week after it goes on. The first two are eased by the clearer first line of the list, which was measured.
- **Cross-Machine Coherence.** Late or crossed deliveries do not decide. Where machines hold different sentences under one key, the one recorded last wins when the list is read.

## Framework generality

The same for every engine: the judgment that already exists decides, and the start text is the same for each of them.
