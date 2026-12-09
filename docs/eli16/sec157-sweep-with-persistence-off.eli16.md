# Old saved secrets age out even with saving switched off: plain-English overview

**What went wrong.** When someone sends the agent a secret through a Secret Drop link, the agent saves an encrypted copy so the secret survives a restart. Since an earlier security fix, any saved copy more than a day old is cleared. The clean-up ran at startup and each time a new secret arrived. But it only ran while saving was switched on. If an owner switched saving off, every copy saved before that stayed on disk with no end date. The agent never handed those copies out, but they were still sitting there.

**What changes.** The startup clean-up now runs whenever a saved-secrets file already exists, whether saving is on or off. When saving is off, each new secret also triggers the clean-up and still saves nothing new. Copies under a day old are left alone, as before.

**What does not change.** Nothing new is ever saved while saving is off. If the agent has no saved-secrets file, none is created, and no new key is made. How a secret is sent, read and used stays the same.

**Safeguards.** The clean-up reads the whole file once and writes once, only when it removed something. A file that cannot be read is left as it is. Reverting the one commit brings back the old behaviour. The only copies removed are unused secrets more than a day old, and the sender can send them again.

**What you need to decide.** Nothing.
