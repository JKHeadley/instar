# A question with one named answer also offers a clear no

## What Changed

A question sent with exactly one named answer now shows a second button. After an answer that begins with yes it says “no”. After any other word it says “Not now”. An answer that itself waits or refuses stays alone, and two to four named answers stay exactly as named.

## What to Tell Your User

When I ask you something with a single answer button, you now also get a button to say no or to put it off. You can still write your own answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: repeat the two trial cases that showed one button, and confirm two buttons and one arriving answer in each. In a trial on release 1.3.2955 a simulated Telegram service received a question with one named answer and showed one button in both cases. The new cases send such a question through the real reply route, compare the buttons and tap the second one. Three cases fail on their assertion on the old code, because only one button is there. Seven more cases cannot run without the change, because the function they test is new. Their message is “TypeError: __vite_ssr_import_1__.withClearNo is not a function”. These seven are no proof of the fault.
