# A development agent keeps what its request judges were shown, so that their answers can be graded

## What Changed

A development agent can now show what its request judges were asked and what they answered, on its own computer.

## What to Tell Your User

Nothing changes for you. This helps to find out how often your agent understands a request correctly.

## Summary of New Capabilities

A development agent can grade its request judges: the decision log holds their masked question and the whole masked answer, on this computer only.

## Evidence

One more row in the local log for each question of these judges. No additional model call and no network. The rows go with the regular cleanup, by default after 14 days. The cases use invented sentences and throwaway folders. They go through the real router, the real recorder and the real log. Each of the six labels keeps its masked question, its whole masked answer, the model and, when reported, the account. A key inside the text is masked in the file. Neither view of the log shows a word of the question, the answer or the account. A question or an answer that cannot be masked leaves no text at all. With the switch off the row keeps its label, the class of the verdict, the model, the tokens and the time, but neither the question nor the answer. A call that fails keeps its question without an answer. A question that waits in the queue while a conversation is deleted keeps none of its words, also when its turn comes eleven minutes later.
