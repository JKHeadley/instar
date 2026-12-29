# A question with one named word gets answer buttons

## What Changed

An agent's Telegram message can end with "What I need from you". Until now that section got buttons when it named two answers or a yes. Now it also gets them when it names exactly one word for one step, such as "carried". The buttons are that word and "Not now". Where the text also holds a side case, a choice or a second request, there are still no buttons. A step without a named word gets none either; the agent can name the buttons itself when it sends the message.

## What to Tell Your User

When I ask you to do one thing and reply with a word, you can now tap that word or "Not now". You can still type. A tap is your typed word and no more, so whatever needs Face ID or your PIN still does.

## Summary of New Capabilities

None to learn. Agents write their questions as before.

## Evidence

Without the change but with the new tests, on a Mac mini on 28 December 2026: exactly the planned 3 cases fail, 2 in tests/unit/answer-buttons.test.ts and 1 in tests/e2e/answer-buttons-alive.test.ts. The other 86 cases of the two files pass. With the change, on the same machine and day: all 150 cases of 5 named files pass (72 unit, 78 end to end), none was skipped. The 130 test files that read whole folders ran with the change on that machine and day too, together with the two changed test files: 19074 of 19077 cases pass, none fails. 3 are skipped, all in tests/unit/voice-transcription-local.test.ts, because they run only where ffmpeg, whisper-cli and a speech model are installed. This change does not touch that file. The cases replace the network, so they do not show Telegram itself.
