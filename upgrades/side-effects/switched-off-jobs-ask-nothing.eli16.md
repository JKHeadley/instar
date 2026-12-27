# Switched-off jobs ask nothing, and doubled and unused code goes

**Change class:** correction — corrects: observed: on 26 December 2026, 40 open "Review missed job" notices were for jobs that were switched off; on 26 December 2026 the setup of Telegram stood twice in the code, word for word; on 26 December 2026 a script that is started by hand held three steps that nothing called — surface: the notice "Review missed job" for a job that is switched off and the Telegram step of the Codex and the Gemini setup and a script for developers

These three small changes share no file and are tested together.

The first is about jobs that somebody has switched off. When a planned run was missed, the agent put up a notice asking a person to look at it, and it did so for switched-off jobs too, where there is nothing to decide. Such a notice is now closed by itself. If the job is switched on again, the question comes back.

If you set up an agent with Codex or Gemini and connect it to Telegram, you see the same questions as before; behind them there is now one piece of code, so a repair reaches both.

The other removes three unused steps from a script that developers start by hand.

To undo all three, revert the change.

## No missed-job notice for a switched-off job

An agent can run on several computers, and one of them leads. When the lead moves to another computer, a planned job may miss its moment. The agent then puts up a notice: "Review missed job", so that a person can decide whether the job should run after all. The notice comes back once a day until the job has run.

That is useful for a job that is in use. But the agent did the same for jobs that somebody had switched off. Such a job will not run, so its notice could never go away by itself, and there was nothing to decide. On one day 40 open notices were of this kind. Among so many, the 15 real ones were easy to miss.

Now the agent looks first whether the job is switched on. If it is off, the notice is closed with the plain reason "Job is switched off", and no new one is raised. Notices that are already open are closed by themselves within five minutes of the start. The agent still remembers that a run was missed: if somebody switches the job on again, the question comes back, also for an old missed run, because then it matters again. For jobs that are switched on, nothing changes.

To undo the change, revert it.

## The Codex and the Gemini wizard share one Telegram setup

When somebody sets up an agent with Codex or Gemini, a wizard in the terminal can connect it to Telegram. It explains how to create a bot, asks for the token, checks it with Telegram, finds the group and saves the result.

This part of the wizard existed twice in the code, word for word. That is not a fault anybody could see. But whoever repairs one copy has to remember the other, and one day somebody would have forgotten it.

Now there is one copy, and both wizards use it. The questions, the order, the texts, the number of attempts and what is saved are exactly the same.

The two old copies were compared line by line with the new one, and the old and the new setup were run side by side with invented answers. Both gave the same result every time. If the shared file were missing in a release, the wizards could not start, so its presence in the built release is checked before this lands.

To undo the change, revert it.

## Three unused functions leave a script

Documents can hold a decision that the owner answers right on the page. To be sure that this works for a real person, there is a script that developers start by hand. It opens a real browser, pairs a phone and goes through the steps.

Three steps in it were never started: pairing the phone of a second person, marking a phrase in the text and writing a comment on it. They look like leftovers from the script it was made from.

That matters a little, because the script is a proof. Whoever reads it could think that comments and a second person are checked here. They are not, and now the script no longer looks as if they were.

The script does exactly what it did before. The product itself is not touched at all: nothing in the running program uses this file. If somebody wants these cases checked here one day, the steps can be read in the history.

To undo the change, revert it.
