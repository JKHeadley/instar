# A design composes with Instar's shipped and in-progress designs — Plain-English Overview

> The one-line version: before a new Instar design is called finished, its author finds the other Instar designs it touches, including ones not yet built, and the review is shown them.

## What this part of Instar does today

Instar is the framework that gives an AI agent a server, scheduled jobs, messaging and memory. New features are designed in a written spec. Before any code is committed, a spec goes through a review process called spec convergence: several reviewer agents each read the spec from one angle (security, scale, integration, past lessons and others) until a round finds nothing that would change what gets built. Instar also has a constitution, a list of standing rules every design must follow. One of them, called Occam's Razor, says to prefer the simplest route and to "prefer existing mechanisms" over building new ones.

## What went wrong

On 29 November 2026 an agent sent the owner a design for Token Pacing, a standing job that keeps the agent's use of its model subscriptions on pace. It arrived eight minutes after he asked for it, and it had not been reviewed. It clashed with a plan that already existed: another project, Project Momentum, was designing how all "standing projects" work, in its own handoff files and in a draft pull request, and the owner had already said he did not want simple fixed-rule scripts for this. The owner had to catch the clash himself.

The post-mortem found that even a full review would probably have missed it. Each reviewer is given only the spec and the documents the spec mentions, and a spec that does not know about a plan will not mention it. And "existing mechanisms" in the constitution did not clearly include designs that are planned but not yet built.

## What changes

- **The constitution** gains one rule, which the owner approved word for word: "A design composes with Instar's shipped and in-progress designs. Finding the ones it touches is part of the design, and the review is given them." It sits under Occam's Razor, because it says what "existing mechanisms" includes.
- **The principles book**, which the reviewers read, gains the same rule as principle 27.
- **The lessons reviewer** gains one question. It searches unbuilt and built specs, open and draft spec pull requests, project design files and the project list, and says for each related design whether the new spec extends it, works alongside it, or builds a second version of it. A second version with no stated reason sends the spec back.

## What does not change

Nothing an agent does day to day changes, and no code changes. This does not build an automatic list of designs in progress; that is separate work in the Project Alignment effort. It also does not yet stop an unreviewed design from being shown to the owner; that is a separate fix.

## What a reader needs to decide

Nothing further: the owner has already approved the rule. A reviewer of this change checks only that the article, the principle and the reviewer question say the same thing.
