# A new Codex session gets the model it was started for

## What Changed

A new Codex session now gets the model it was started for, also when the server was busy for a moment.

## What to Tell Your User

When you start a Codex session, it runs on the model you chose, also right after your agent was restarted. An older model is used only when the installed Codex program cannot run yours or does not answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With the new tests on the program as it was, exactly four cases fail, each as written down beforehand. With the change, on a main version shortly before the present base, the tests near the change and the fast tests over whole folders pass: 161 files, 20,406 cases, 0 red; three of them leave themselves out because a speech program is missing there. None of the files of this change differs between that version and the base. One existing case, the program that never answers, got a longer limit, because a session start now asks twice.
