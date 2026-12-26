# A session starts with your newest wish first, and an idle project keeps its wake when its assessment has stopped

**Change class:** correction — corrects: observed: on 26 December 2026 the correction loop kept no wish at its first mention, however plainly it was meant to last, and an old wish seen twice stood above every new one at session start; on 25 December 2026 the same silent project was put to the real answer of the program twice, with made-up data; with Project Momentum off it got one wake, with it on and the assessment frozen it got none — surface: POST /corrections/analyze and GET /preferences/session-context and the wake request of the idle check for a project

These two small changes share no file and are tested together.

If you tell your agent something that should always hold, it needs several repeats before it is kept. Now two models can agree that a wish is meant to last, and then one mention is enough; this part is off at first. What works at once: when a session starts, your newest wish stands first, and it holds where two wishes disagree.

Your agent watches its projects and wakes one that went quiet with work left. If the part that watches had stopped itself, a quiet project was refused its wake and stayed silent. Now the server looks into its own records, sees that nobody is watching, and sends one wake. Paused, waiting and busy projects are left alone.

To undo both, revert the change.

## A lasting wish can count at its first mention

Your agent learns from what you tell it. If you say "write recipes in grams" and mean it for good, you want it kept.

Until now one mention was never enough. The agent waited until it had heard the wish three or four times, on two days and in two sessions. That protects against keeping an order that was meant only once. But it also means that you have to repeat yourself.

Now there is a second way, behind a switch that is off at first. When the agent words your correction, it also asks how long the wish holds: for good, for a limited time, or only this once. If the answer is "for good", a second model looks at your own sentence and at the sentence the agent wants to keep. It answers four questions. Is this really meant to last? Does it give the agent a permission? Can it be understood alone? Did the agent add something you did not say?

Only if every answer is right does the wish count at once. If you named an end, such as "until June", it waits for repeats as before. The same happens if an answer is missing or unclear. A wish that gives the agent more freedom never takes this way.

If you later say something else about the same thing, the early yes is taken back.

One more thing changes at once, with or without the switch. At the start of a session the agent reads the wishes it has learned. The newest now stands first. Before, an old wish heard twice stood above every new one. And the agent is told that the newer wish holds where two disagree.

To undo the change, revert it.

## An idle project is still woken when its assessment has stopped

A project session sometimes goes quiet although there is work left. A simple outside check notices this and asks the server to wake the session. The server does not wake everybody who asks. It first looks at its own notes about the project.

Those notes are written by a part of the program that looks at every project every few minutes. If its last note says "this project is stuck", the server allows the wake. If the last note says "it was moving", the server refuses. That is right as long as somebody keeps looking.

But the looking part can stop. Then the last note stays "it was moving" for hours. The outside check asked, the server read the old note and refused, and nobody looked again. The project stayed silent although everything needed to wake it was there.

Now the outside check may say: this is a fresh look, the session is idle. The server does not simply believe it. It works out from its own records how late the next look is. If that is more than twelve minutes, and a step is left that is not waiting for anything, the server sends one wake itself.

Twelve minutes is not a new number. By then the last look is so old that the ordinary wake would not be sent any more, so the two cannot both wake the session.

Late is not the only sign. The next look can be planned for an hour from now, so the looking part could be dead and nothing would be late yet. But after each round that part writes a short sign of life. If the sign is older than half an hour, the server counts that too.

One thing needed care. When the server has been off for a while, every note is old when it comes back, although nobody failed to look. So after a start the server first waits for one complete round of looks, twelve minutes at most.

If the same question comes twice, only one wake goes out. A paused project, a parked one, a busy session and a project that is waiting are left alone as before.

To undo the change, revert it.
