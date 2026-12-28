# Verdicts of a judged sample get their own place

## What Changed

Verdicts of somebody who has read and judged real model decisions can now be entered into the decision record. They stand beside the automatic grades and change none.

## What to Tell Your User

Your agent can now keep the result when it reads a sample of its own model decisions and judges them. So it can answer from a record, not from memory, how often a kind of decision was right.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The reader of the new counts is the program behind the page of project metrics. It reads judgedSample from GET /decision-quality every day and shows, per kind of decision, how many were judged and how many of them were right. The first sample is entered after the installation. Fifteen cases fail without the change: storing once, an exact repeat after a restart, a changed verdict, an unknown decision, the own conversation, two judges who disagree, the unchanged winning grade, an older database with two connections, the form of the body, four cases through the route, one of them a kind of decision that was renamed, the read of a started server, and the line for agents. One guard is green on both sides: instructions without the decision section get no new line.
