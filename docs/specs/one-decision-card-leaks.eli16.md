# One Decision Card: three leaks closed (plain overview)

Three small fixes, put first because each one either leaked something or had no way back.

- **The dashboard PIN no longer goes into chat.** Typing "fix dashboard" used to post the PIN itself into Telegram, where anyone in the chat could read it. Now the reply says where the PIN is kept instead.
- **An agent can no longer delete an agent.** One command with "--yes" removed a whole agent (memories, relationships, settings) with no copy kept. The agent's safety guard now refuses it, with a plain refusal and no task handed to a person. A person at their own computer can still run it.
- **The agent cannot switch its own watchdog off.** The watchdog ends stuck sessions. Switching it off now needs the owner's approval, the same as the settings page already asked. Switching it on is still instant.

Nothing to set up. It arrives with the next update.
