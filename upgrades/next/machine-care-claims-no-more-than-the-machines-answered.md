# Machine care claims no more than the machines answered

## What Changed

If a machine does not answer, or its card says that I can’t tell, the first line of "Machine care" now says "I can’t tell whether any machine is signed up for restarts" or "At least 1 machine is signed up".

## What to Tell Your User

Machine care no longer says that no machine is signed up when it does not know.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chrome on 25 December 2026, on the shipped page with made-up answers, the first line claimed "No machine is signed up" in all three tried cases in which an answer was missing and none was known to be signed up, and "1 machine is signed up" beside a silent one. With the change it says that it can’t tell, and "At least 1 machine". With every answer the words are the same before and after. Six new cases in the existing file: none known and one machine silent; a card that can’t tell, alone and beside a machine that is signed up; two signed up and one silent; every answer there; care switched off here or not turned on there; and the cards and buttons, which a silent machine does not change. Three of them are planned to fail without the change. One older case also fails without it: its expected first line changes on purpose, because one of its machines did not answer.
