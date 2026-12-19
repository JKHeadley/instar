# Testing a Telegram Send Without Waiting for Time to Pass

**Change class:** no-behaviour-change — only the Telegram delivery tests simulate elapsed time. The production clock, worker and delivery rules are unchanged.

## What this is

A message needs short-lived permission to go out. The tests check what happens when a reply takes longer than that permission lasts.

## What changes

Three tests move the clock forward after the real work finishes. They still check that a slow save allows a send and that an expired permission stops it.

## Why it matters

The tests can check the same deadline without sleeping for nearly a second in total. People using Telegram see no change.

## How to undo it

Revert the test change to restore the waits.

## Seen before

- **Searched:** The Telegram delivery test history and earlier clock changes in upgrades/side-effects.
- **Found:** 2026-11-18 telegram-late-capacity and 2026-12-14 owner-dialog-test-fake-timers.
- **Differs:** The first established when permission to send expires. The second replaced polling delays in account tests. Here three delivery cases advance the caller clock after real replies.

## What to decide

No setting or user action is needed.
