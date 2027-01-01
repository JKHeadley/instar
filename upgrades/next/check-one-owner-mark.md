# The agent can check whether one exact saved sign-in is marked as the owner's own, and learns nothing else

## What Changed

Your agent can make sure on a computer that one saved sign-in is really marked as yours alone, without opening it.

## What to Tell Your User

Nothing changes in what your agent may use. It still needs your own message for a sign-in that belongs to you alone.

## Summary of New Capabilities

The agent can ask for one exact name whether it is saved here and marked as the owner's own.

## Evidence

One reading of the store and of the settings file for each question, and one short line in a log. No model call, no network and no timer. The cases run the real helper on a throwaway store with invented entries. They cover a marked and an unmarked entry, one that is not there, a second name, a second factor, and an entry that stands in the settings file. They also cover two marks that contradict each other, a damaged mark, a store that is locked, damaged or missing, a caller without a valid proof, a valid proof under another session name, a pattern, a list, a log that cannot be written, and a log that other accounts on the computer can read. One case opens the store with its second key and checks that the report about it stays out of the answer. Each case compares the store, the settings and the record of uses before and after, and looks for names and values in every output and in the log. No real store was opened.
