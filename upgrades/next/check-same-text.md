# The message check knows which text the constitution check read

## What Changed

Before: the file ended with a line break, the message did not, and the message was held as a text without a check. After: both are one text, and the message goes out. The same holds when the line with the result was added after the check.

## What to Tell Your User

When I ask for your approval of a design, my request no longer gets stuck because of a line break or because an earlier test run said something else.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-27 a request for an approval was held three times although its constitution check had run. The record of a check carries a short sum of the checked text. The model that reads the message saw the sum, could not compare it, and took the record for a check of another text. A line break at the end of the file was enough to make it a new text. A message without a heading had no name in the records at all, and the rule asked for every run ever made of the text. tests/unit/spec-approval-constitution-check.test.ts: a text checked with and without a line break at its end is one text and is marked for the message check and for board cards, another text is not; two texts without a heading keep a record each; the rule holds an earlier, cleaner run. On the code before this change exactly the 3 new or changed cases of the test file fail, all on what they check; the 37 others pass. With the change, joined with main of 2026-12-27, all 40 pass, the ratchets 20 of 20, and altogether 122 test files with 1845 of 1870. The 25 others are one file about the watchdog of a Mac; these runs were made on Linux, where it is skipped, and it stays in the list for the Mac. Types of the whole program are green, and all 58 lint steps passed.

Tone-check trial: 13 cases read twice with the old and twice with the new wording by the model that does the live check, 26 of 26 as expected with the new and 26 of 26 with the old wording, evidence in the package folder. So the trial shows that nothing gets worse; that the comparison no longer depends on a guess follows from the code, not from this trial. The cases are made up; after a first round of answers one was added and one, whose record was made up wrongly, was corrected, and only one complete round of all of them is reported here. The 14 stored benchmark cases, each read twice by another session on this version: 26 of 28 as expected, none held under the changed rule. One miss was held without a usable verdict, as before the change. The other was let through once; read ten times more on each text, it was held 8 times with the old and 9 times with the new one, so it wavers without this change too. These ten repeats were added after the miss was seen. The trial uses made-up texts and made-up records. The fixed text of the message check, on which the stored benchmark was measured, is unchanged; the rule is added to it at each call.
