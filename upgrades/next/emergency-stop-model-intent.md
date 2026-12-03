<!-- bump: patch -->

## What Changed

Telegram handles exact emergency stop commands immediately. For other wording, the agent checks whether the message asks it to halt current work. If it cannot make that judgment, the message follows normal delivery.

## What to Tell Your User

A stop reply includes your original message and the result. If Telegram retries that request, the saved result prevents it from stopping a replacement session.

## Summary of New Capabilities

The existing emergency-stop reply now carries the outcome and the original text.

## Evidence

The focused sentinel, Telegram forwarding and lifecycle tests cover direct commands, model fallback and replay after restart.
