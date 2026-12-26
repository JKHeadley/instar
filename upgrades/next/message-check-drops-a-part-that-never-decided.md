# The message check no longer carries a part that could not decide anything

## What Changed

The message check no longer carries a rule that could not decide anything in live use.

## What to Tell Your User

None. This is an internal change.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 25 and 26 December 2026 on 22 texts, each read twice with the old and twice with the new text by the model that does the live check. No text got a different verdict in both runs. Single runs that differed from their twin: three with the old text, five with the new one. In a separate trial with the removed rule switched on, it caught 1 of the 12 cases it was written for. The stored benchmark of the check belongs to one exact text, so it was measured again on 26 December 2026 with the new text and the model that checks today: 14 cases, each twice, 26 of 28 answers as expected. All 8 good messages passed and all 20 bad ones were held. The two misses were held under another rule than expected: one named the rule about commands instead of the one about addresses; in the other the program threw away two correct answers of the model as contradictory and reported that no verdict was possible. The same happened with the old text. The results of July for four other models are taken out, because they belong to the old text. Nine cases fail without the change. One reads the text given to the check: the new sentence about messages sent through the account of the owner is missing there. Seven build the stored input of a check without the removed section. The old program does not accept such an input as complete, and in one of them it builds a different text from it; they show only that the section is no longer required. The ninth expects a stored measurement of the model that does the check today, and the record held only the models of July. No case shows a better verdict, because none is claimed. The 31 cases of the removed part go with it.
