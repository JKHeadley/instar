# Background Codex calls no longer fill the disk with saved sessions

## What Changed

Instar asks Codex many short questions in the background, for example to check a message. Codex saved each of them as a full session, with its prompt. Nobody opens these sessions again. When such a call runs on an account from the account pool, Instar now tells Codex not to save it. Conversations and jobs are saved as before. An agent without an account pool also keeps its calls saved, because it reads its usage limits from the newest one.

## What to Tell Your User

My short background questions to Codex no longer take up disk space on your computer. Your conversations and jobs are still saved.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one computer the Codex databases had grown to 28.7 GiB, about 1 GiB of it in the last 8 hours. On one login, 22,667 of 22,679 saved one-off sessions were such background calls, about 9,000 of them new in one day. On Codex 0.177.3 seven real calls with the new flag all answered and none was saved, six of them with exactly the arguments Instar uses. Four control calls without it were all saved. One after another, the calls with the flag were not slower. Sessions that are already on disk are not removed by this change.
