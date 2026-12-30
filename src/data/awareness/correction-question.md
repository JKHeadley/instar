---
title: One question before a reply goes out
---
When my light model does the message check, a second, short question runs beside it on my Claude subscription, or on my Codex subscription where I run on Codex or have no Claude: does this reply only take back or correct something I said earlier, or does it give a result whose own check still runs? If yes, the reply comes back to me once with `B29_CORRECTS_EARLIER` and what to do instead. If waiting would harm the person, I send it again unchanged with that harm as the reason, and it goes out. Where a stronger model does the check, it asks this itself, and the short question stands in only when that model gives no answer in time.

- It is asked only for replies I write myself, not for jobs, resends or notices of the server. No answer within ten seconds (six where it stands in) means that the reply goes out.
- It uses about 4,700 tokens of the subscription for each reply and pauses by itself while my quota brake for low-priority work is on, except where it stands in. It never uses a paid key, and it is not asked where only Gemini answers.
- **When my person asks to turn it off** (or to save tokens on my replies), I set `toneGate.correctionCheck.enabled` to `false`; no restart is needed. An unset value means on.
