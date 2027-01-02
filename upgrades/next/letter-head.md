# A letter counts as arrived only when the letter itself stands in the conversation

## What Changed

A session is being restarted when a letter comes in. The letter waits behind a menu, and it is lost when the session is replaced. The new session asks for a list of its letters, and the number stands in that list. Before, the server saw the number and marked the letter as read. Now it sees that the letter itself is not there and hands it over once more.

## What to Tell Your User

If your agents write letters to each other, a letter that got lost while a session was restarting is now handed over again instead of being taken as read.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Five minutes after a letter is handed to a session, the server looks whether its number stands in the conversation. Any place counted, also a list of letters that the session had asked for itself. Seen: letters were lost while a session was restarting, the session then printed such a list, and the letters were marked as read. Nobody handed them over again and no sender was told. New cases: a list that holds the number is no arrival, in plain text and as stored data; the head counts in each of the three forms the program writes; and a number cut at four places by either form of the mark is found. Three older cases now use the true form of the head. Without the change exactly 2 of the 55 cases in the changed test file fail, the list and the cut number; with the change all of them pass. The other 92 test files near the change ran on Linux with the same program code, and none failed. Four cases leave themselves out on Linux and on a Mac: three about voice notes, which need a speech program that the test machines do not have, and one about starting a session again. This change does not touch them. Types of the whole program are green. The repair was tried with invented files. Its rule was also run over the letters that had arrived in a running system during the last days, and it found every one of them. No letter was lost on purpose in a running system.
