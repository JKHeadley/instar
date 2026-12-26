- **Harm:** two wishes made of the same words share one entry: "use red" and "do not use red" with a short form, or "blue rather than red" and "red rather than blue". The first sentence stays, the later one is only counted. The session start then shows the opposite of what the person last asked for. Seen in the code and in a trial with invented sentences on 26 December 2026; no live case was counted.
- **Smallest change:** if the later wording passes the same judgment as a first mention, it replaces the kept sentence and the entry opens again, so that it is stored at once. In a group of similar wishes only the one mentioned last can count at its first mention; an earlier one that is still open waits for repeats as before. The start text says plainly to follow the wish higher up in the list.
- **Left out on purpose:** the entry key, the word list and the grouping. Opposites with different keys that are stored at different times stay as two entries, the newer one first; so does the opposite of a wish that was stored through a group. If the person then goes back to the first wording in exactly the same words, that entry is already stored and is not stored again. A self-violation pattern that somebody entered by hand stays when the sentence changes, because it is never cleared silently; it only writes a note, which may then name the new wish. These limits are named, not solved. Jev looks for them in the count that follows one week after the switch goes on, and that count decides whether they need a change.

# Side-Effects Review — Group: a later wish takes the place of the one it contradicts

**Version / slug:** `group-a-later-wish-replaces-the-one-it-contradicts`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and in a trial with invented sentences, the opposite of a kept wish was only counted under the same entry and never stored — surface: GET /preferences/session-context and POST /corrections/analyze

## Summary of the change

The ledger replaces the kept sentence if the new wording qualifies. The analyzer looks at the wish mentioned last and at no earlier one. The judgment says no to a sentence that loosens a rule. The first line of the start text says which of two wishes to follow.

## Composition

The single member is upgrades/side-effects/a-later-wish-replaces-the-one-it-contradicts.md, with its plain record upgrades/side-effects/a-later-wish-replaces-the-one-it-contradicts.eli16.md and its release fragment upgrades/next/a-later-wish-replaces-the-one-it-contradicts.md.

## Decision-point inventory

One: whether a later wording replaces the kept one. The existing judgment must pass in full. A sentence that loosens a rule never passes.

## 1. Over-block

A sentence that names both a safety word and a loosening word waits for repeats even if it is harmless.

## 2. Under-block

A later sentence that both models take for lasting although it was meant once replaces the kept wish.

## 3. Level-of-abstraction fit

Simplest sound route: the ledger, where both sentences meet under one key. The preference file already overwrites by itself.

## Framework generality

The same for every engine: the judgment that already exists decides, and the start text is the same for each of them.

## 4. Signal and authority

It decides only which of two wishes is shown as advice. It blocks and permits nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new one. The two questions of the first mention decide as before; one fixed check stands before the second question and saves that call for a sentence that loosens a rule.

## 5. Interactions

The count of mentions goes on, but it is not what lets the new wording in: its own judgment does. The entry may already be over the gate for repeats; it is then still stored at once and not a week later. For the opposite this count is harmless only because a sentence that loosens a rule never replaces. The fixed first line of the start text is 42 bytes longer. In the ordinary space of 4000 bytes that is hardly noticed; one older test, which allows only 600 bytes, had no room left for a single wish and now allows 700.

## 6. External surfaces

The start text of a session shows the later wish. With the switch off only one thing changes: the first line of the list is clearer. No route, setting or message is added.

## 7. Multi-machine posture

Each machine judges only its own messages. The replaced sentence travels under the same key, as every stored wish does today. Where two machines hold different sentences under one key, the one recorded last wins, in whatever order they arrive. The self-violation pattern stays on its machine, as before.

## 8. Rollback cost

Turn the switch off, which works at once, or revert the commit. No column, key or file format changes.

## Conclusion

With the switch on, the later of two opposite wishes holds. Every doubt keeps the earlier one. In a trial with invented sentences on 26 December 2026 the start text kept the first of two opposite wishes in both pairs that were tried; with the change it keeps the last one. The clearer first line was measured by Jev on the same day: one small model followed the newer of two opposite wishes in 10 of 12 tries instead of 3 to 4; another model did so in 12 of 12 with both lines. That was one run with 12 simple questions for each model.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each replacement needs a new message of the owner that passes both models. One message causes at most one.

## Evidence pointers

tests/unit/correction-first-mention.test.ts, PreferencesManager.test.ts, tests/e2e/correction-learning-lifecycle.test.ts. In a trial with invented sentences on 26 December 2026 the start text kept the first of two opposite wishes in both pairs that were tried; with the change it keeps the last one. The clearer first line was measured by Jev on the same day: one small model followed the newer of two opposite wishes in 10 of 12 tries instead of 3 to 4; another model did so in 12 of 12 with both lines. That was one run with 12 simple questions for each model.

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

## Second-pass review

**Reviewer:** echo-no-security-stalls for the code and echo-jev for the meaning, not the author; echo-increasing-throughput also read the program lines
**Verdict:** PASS on the code

- Read on 26 December 2026. All three PASS stand on head e96ef90e.
- The first head also dropped a hand-made self-violation pattern when its sentence changed. That was taken out again: such a pattern is never cleared silently, and a wish that is only worded anew would have deleted it. It is named as a known limit.
- The replacement stands in the same transaction as the mention. A sentence that loosens a rule cannot qualify, so it cannot inherit the count of the rule.
- With the switch off, only the first line of the start text is different.
- 26 December: the first full run showed one older test red. It allows 600 bytes for the start text, and the longer first line left no room for one wish. The ordinary space is 4000 bytes; the test now allows 700. Nothing in the program changed.
- 26 December: code PASS (echo-no-security-stalls) and meaning PASS (echo-jev) carry over to the final head 0089e17b; the measured first line stays.
- 26 December: the change now stands on main behind the change it builds on, head 0fb8c83c. echo-ladder-operations compared all nine files with head 0089e17b: byte for byte the same, so the PASS carries over.
