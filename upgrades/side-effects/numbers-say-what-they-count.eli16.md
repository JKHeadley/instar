# A number says what it counts, and that it was counted when nothing was found

**Change class:** correction — corrects: observed: between 27 and 30 December 2026 the judge of a milestone refused the same correct check twice, because it saw only the name and the limits of the number; on 30 December 2026 a number whose program had counted its cases and found none stood on the metrics page as not measured yet; in a practice run part of the quiz questions had an expected answer that their original words did not give, and others asked about finished tool output — surface: the question a model answers before a milestone may be checked by a measured number and the metrics page of a project in the dashboard and src/monitoring/foldProbe.ts, src/monitoring/foldGrade.ts, src/monitoring/foldShadowRunner.ts

These three small changes are tested together.

Before a measured number may tick off a milestone, a model checks that the number fits. It saw only the name of the number, so it refused a correct one twice. Now a project can add one sentence that says what counts, and the model reads it.

On the page of a project a number could read "Not measured yet" although it had been counted and the answer was none. Now it can say so, for example "None seen yet", with the number of cases that were looked at. If the count failed or is old, the page still says that it was not measured.

Before an agent may shorten long conversations by itself, practice runs show what would be lost. They ask an agent questions about the conversation. Some of these questions were unfair, so the result could be too good or too bad. Now a question is asked only if its answer stands in the original words.

To undo all three, revert the change.

## The judge of a milestone reads what counts

Mia grows sunflowers. Her aunt Rosa has promised a party when ten of them are "good".

Mia writes on a card: "Good sunflowers: 10." She brings it to Rosa.

Rosa reads the card and shakes her head. "Good? What does that mean? Maybe you count the tiny ones too. I cannot say yes to this."

But Mia does not count the tiny ones! She only counts a flower that is taller than she is and has stood up for a whole week. She just did not write it down.

So she writes a second line under the first: "Counts only when it is taller than me and stood for a week."

Now Rosa can decide. She says yes and signs the card.

What if Mia crosses out the second line later, so that tiny flowers count? Then the signature is gone, and Rosa has to read the card again.

And one thing stays as it was: Rosa believes the card. If she wants to be sure, somebody has to go into the garden and look.

To undo the change, revert it.

## A number that was counted and found nothing says so

Ben wants to know how many frogs live in the pond. He asks Lena to look.

Lena walks around the whole pond. She looks under every leaf. There is not one frog. She comes back and says so. But on the board by the door it says: "Nobody has looked yet."

That is not true. Lena did look! And if Ben reads the board, he sends her again.

Now the board says: "No frogs seen yet." So Ben knows two things: somebody looked, and there were none.

But the board has to be careful. When Lena falls into the water halfway and comes home wet, she has not seen the whole pond. Then the board may not say "no frogs". It says that the count did not work. And when she looked three weeks ago, it does not count either, because frogs hop.

To undo the change, revert it.

## The practice quiz asks only questions with a settled answer

A teacher wants to know whether a short summary of a long book is good enough. So the teacher gives a student only the summary and asks questions about the book.

The first quiz was not fair. Some questions were about the page numbers and the smell of the paper. Nobody needs that, and the student could not know it. Other questions had an answer that did not stand in the book at all. It stood only in the summary. The student read it there and got a good mark, although nothing was tested.

Now the teacher takes questions only from what the people in the book said. Before the quiz begins, a helper looks up every answer in the book and has to put a finger on the sentence. No sentence, no question. A computer then checks that the sentence really stands there.

The helper does not see the summary or the answers of the student. So the helper cannot know which question the student would miss.

If too few questions are left, the quiz does not count. It is not called a good result.

To undo the change, revert it.
