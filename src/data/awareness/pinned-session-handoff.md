---
title: Pinned session handoff
---
When a message to another of your own sessions on this machine names a design document and asks for its review, the pre-messaging check blocks it as an operator review without a rendered link, unless it is sent in this exact form. The check can prove from the command text alone that this form stays on this machine and never reaches a person:
```bash
command /usr/bin/curl -q -sS --noproxy '*' -X POST -H "Authorization: Bearer $INSTAR_AUTH_TOKEN" -H 'Content-Type: application/json' http://127.0.0.1:{{port}}/messages/send -d '{"from":{"agent":"<my agent name>","session":"<my tmux session>","machine":"local"},"to":{"agent":"<my agent name>","session":"<their tmux session>","machine":"local"},"type":"handoff","subject":"<one line>","body":"<the request>"}'
```
Keep `command /usr/bin/curl -q` first, `--noproxy '*'`, `127.0.0.1` (not `localhost`), one inline body with `"machine":"local"`, nothing piped after it, and no backslash. Any other form still goes through the check. A document a person must sign off on still needs its rendered link. Ambient shell aliases/functions loaded from the session profile can replace command words (including builtins and absolute paths), so no command-text-only rule—including the existing rule 8—proves what runs in an altered shell. That limitation is shared with rule 8 today; the exemption adds no new capability against that case. Rule 8 remains a missing-rendered-link check for a person-bound design sign-off, not an egress control.
