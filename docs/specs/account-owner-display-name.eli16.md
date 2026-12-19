# The account screen with a name on it — Plain-English Overview

> The one-line version: Claude Code started printing the account owner's name next to the email on one of its screens, instar stopped recognising that screen, and this change teaches it to read the screen with or without the name.

## The problem in one breath

An agent can use several Claude subscriptions. When one runs out, instar moves a running conversation to another subscription by restarting it there. Claude Code then shows a screen: "This session belongs to another account", with three choices: exit, change login, or copy the conversation to the current account and continue. instar answers it by picking the copy choice, then "Continue" on a second confirmation screen. In the newest Claude Code the screen shows the account's name in brackets after the email. instar's reader expected the email to be the last thing on the line, so it decided the screen was unfamiliar and, as designed, pressed nothing. The conversation stopped there.

## What already exists

- **A strict screen reader.** It picks choices by their words, never by position, checks the focus after every key, and refuses any screen it does not fully recognise. Refusing is deliberate: a wrong key could exit the session or change the login.
- **A login check.** The copy choice must name the same email as "Logged in as", and the confirmation must name it too. A screen naming another login is refused.

## What changes

The reader now accepts an optional name in brackets after the email, in three places: "Logged in as", the copy choice, and the confirmation's heading. It still reads only the email, and the email is still the only thing compared. The name is for people; it never decides anything.

## What stays the same

Any screen with a shape the reader has not seen is still refused with no key pressed. A screen naming a different email is still refused. Choices are still picked by their words, and Enter is still pressed only after the focus has been checked.

## Safeguards and evidence

Seven new tests use the real screens captured on a throwaway test login, with the email and name replaced. Five of them fail on the old reader and all pass with the change. On the same throwaway, the copied conversation kept its full history. Claude Code gives the copy a new conversation id; instar learns it from the session's later activity reports rather than at once, and we will check after installation that it is picked up on the first real move.

## What you need to decide

Nothing. This is a small correction, undone by a revert.
