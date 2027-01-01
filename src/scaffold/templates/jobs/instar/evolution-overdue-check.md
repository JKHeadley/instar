---
name: Evolution Overdue Check
description: Put overdue actions and important undated actions on the internal work list for a session to answer.
schedule: 0 */4 * * *
priority: high
expectedDurationMinutes: 2
model: haiku
enabled: true
tags:
  - cat:learning
  - role:worker
  - exec:script
toolAllowlist: "*"
unrestrictedTools: true
mcpAccess: none
supervision: tier1
runner: script
script: evolution-overdue-check.mjs
scriptTimeoutMinutes: 1
scriptSupervision: deterministic
---
AUTH="${INSTAR_AUTH_TOKEN:-$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)}"
AGENT_ID="${INSTAR_AGENT_ID:-$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)}"
PORT="${INSTAR_PORT:-4042}"

Report only. Put overdue actions and high or critical actions undated for more than fourteen days in the agent's work list. Leave the actions open for a session to answer. Do not message the user.
curl -fsS -X POST -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $AGENT_ID" http://localhost:$PORT/evolution/actions/work-list
