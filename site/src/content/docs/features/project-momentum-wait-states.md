---
title: How Project Momentum counts a wait
description: Which reported waits count toward a project hold.
---

A reported wait represents unfinished project work that a standing judgment says is blocked. A project can still report a wait without having it count toward a project hold. For example, a wait may be too old, its blocked work may already be finished, or the evidence may still need judgment.

`MomentumWaitStates` folds the current project view and its recorded evidence at the same time. The ordinary wait check excludes owner waits. When the owner-wait pass is enabled, it opts in and the fold also requires an explicit confirmation from the standing judgment. A keep issued by the project itself uses the previous judge's confirmation. The fold classifies waits without approving access, contacting the owner, or starting work.

See [Project Momentum internals](/architecture/project-momentum/) for how checks, judgments and wakes fit together.
