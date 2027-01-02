---
name: Reflection Trigger
description: Review recent work and update MEMORY.md if any learnings exist.
schedule: 0 */4 * * *
priority: medium
expectedDurationMinutes: 5
model: opus
enabled: true
tags:
  - cat:learning
toolAllowlist: "*"
unrestrictedTools: true
mcpAccess: none
conditionalEffects:
  - .instar/MEMORY.md
---
AUTH=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('authToken',''))" 2>/dev/null)

# Read one bounded sample across the UTC log rotation.
echo "=== RECENT ACTIVITY (Last 4 Hours) ==="
python3 -c '
import sys, json, collections, subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
now = datetime.now(timezone.utc)
since = now - timedelta(hours=4)
lines = []
for day in sorted({since.date(), now.date()}, reverse=True):
    log = Path(".instar/logs/activity-%s.jsonl" % day)
    if len(lines) < 500 and log.is_file():
        lines[:0] = subprocess.check_output(["tail", "-n", str(500 - len(lines)), str(log)]).splitlines()
noise, events = ("job_triggered", "job_gate_skip", "job_skipped"), []
parsed = False
for line in lines:
    try:
        e = json.loads(line.decode("utf-8", "replace"))
        at = datetime.fromisoformat(e["timestamp"].replace("Z", "+00:00"))
        if since <= at <= now: events.append(e)
        parsed = True
    except (ValueError, TypeError, KeyError, AttributeError): pass
for e in [e for e in events if e.get("type") not in noise][-100:]:
    meta = e.get("metadata") if isinstance(e.get("metadata"), dict) else {}
    print(e.get("timestamp"), "[%s]" % e.get("type"), e.get("summary") or meta.get("slug") or "")
print("--- volume summary (noise types excluded above) ---")
for t, n in collections.Counter(str(e.get("type")) for e in events).most_common(): print(n, t)
if not parsed: sys.exit("no activity events parsed")
' || echo "WARNING: activity log could not be read; do not treat this as a quiet period"

echo ""
echo "=== YOUR TASK ==="
echo "Analyze the activity above. Identify any learnings, patterns, or insights worth preserving in MEMORY.md:"
echo "- Session patterns or repeated issues"
echo "- Completed commitments or action items"
echo "- Gaps between intended behavior and actual behavior"
echo "- Unexpected interactions or failure modes"
echo "- Process improvements or capability gaps"
echo ""
echo "If you find genuine learnings:"
echo "1. Add the insight at the end of .instar/MEMORY.md, below the line that begins with Auto-generated from SemanticMemory if there is one. Never write above that line: the next export replaces everything there."
echo "   After writing it, print this exact line on its own so the completion audit can verify the write actually landed: EFFECT: .instar/MEMORY.md"
echo "2. Be specific: include what was learned, why it matters, and how it should guide future work"
echo "3. Signal completion: curl -s -X POST -H \"Authorization: Bearer \$INSTAR_AUTH_TOKEN\" -H \"X-Instar-AgentId: \$INSTAR_AGENT_ID\" http://localhost:${INSTAR_PORT:-4042}/reflection/record -H 'Content-Type: application/json' -d '{\"type\":\"quick\"}'"
echo ""
echo "If nothing significant, do nothing. Silence means continuity is working as expected."
