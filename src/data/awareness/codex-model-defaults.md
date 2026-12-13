---
title: Codex model defaults
---
New Codex conversations use the newest reviewed Sol model by default. In `sessions.frameworkDefaultModels`, use `latest:astra` to follow Astra or enter an exact model ID to keep a pin. Set this in the operator’s local config file. The server loads it at startup. Running conversations keep their current model. If a pinned framework default falls behind, the server logs a warning. The newest Astra model needs a recent Codex CLI. On a machine with an older CLI, a conversation that asks for it starts on the previous Astra model instead of failing. When asked what model a new conversation will use, read its resolved profile at `GET /topic-profile/:topicId`.
