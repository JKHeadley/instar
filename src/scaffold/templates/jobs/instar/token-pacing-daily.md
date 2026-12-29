---
name: Token Pacing Daily
description: "Record weekly usage forecasts and expiring free resets for the next Token Pacing review."
schedule: "15 8 * * *"
priority: low
expectedDurationMinutes: 1
enabled: true
tags:
  - cat:monitoring
  - role:worker
  - exec:script
toolAllowlist: []
mcpAccess: none
runner: script
script: token-pacing-daily.mjs
scriptTimeoutMinutes: 1
scriptSupervision: deterministic
---
Record the daily forecast for the Token Pacing initiative. Keep the result in the job and its local history. Never send a message or change account use.
