# The local log names the machine a document is waiting for

## What Changed

TeamAccessPuller remembers one open audience interval per machine, logs its start and recovery, and catches logging failures. AgentServer calls that recorder only when the resolved audience is unknown.

## What to Tell Your User

You do not need to change access or trust settings. When a document cannot be shown because the audience is still uncertain, the local log can now explain which unanswered machine is involved.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report on 25 December 2026 described about two hours in which two documents had an unknown audience. The cases use a made-up clock and machines. Five cases fail without the change: one machine is named once through a brief lapse and its recovery; two machines keep their own ISO start times; a failing log writer cannot change the answer; a peer that slept for an hour and still does not answer is not named (this case fails without the change only because the new recorder is missing there; with it, it guards the unchanged rule that the 15 minutes begin again); and the real AgentServer wiring records an unknown audience. Controls cover shared and owner-only answers, for which nothing is recorded. It is not proven that an overdue machine was the cause on that afternoon; with the change the log would say so, or its silence would point to another cause.
