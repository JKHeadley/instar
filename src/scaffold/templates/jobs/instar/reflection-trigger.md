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

# Read recent activity logs to understand what happened in last 4 hours
RECENT_LOGS=$(ls -t .instar/logs/activity-*.jsonl 2>/dev/null | head -1)
if [ -z "$RECENT_LOGS" ]; then
  RECENT_LOGS=".instar/logs/activity-$(date +%Y-%m-%d).jsonl"
fi

# Extract recent session activity and key events (filter out noise, keep significant events)
echo "=== RECENT ACTIVITY (Last 4 Hours) ==="
tail -500 "$RECENT_LOGS" 2>/dev/null | python3 -c '
import sys, json, collections
noise, events = ("job_triggered", "job_gate_skip", "job_skipped"), []
for line in sys.stdin.buffer:
    try: events.append(dict(json.loads(line.decode("utf-8", "replace"))))
    except (ValueError, TypeError): pass
for e in [e for e in events if e.get("type") not in noise][-100:]:
    meta = e.get("metadata") if isinstance(e.get("metadata"), dict) else {}
    print(e.get("timestamp"), "[%s]" % e.get("type"), e.get("summary") or meta.get("slug") or "")
print("--- volume summary (noise types excluded above) ---")
for t, n in collections.Counter(str(e.get("type")) for e in events).most_common(): print(n, t)
if not events: sys.exit("no activity events parsed")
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
echo "1. Update .instar/MEMORY.md with the insight (append to the file)"
echo "   After writing it, print this exact line on its own so the completion audit can verify the write actually landed: EFFECT: .instar/MEMORY.md"
echo "2. Be specific: include what was learned, why it matters, and how it should guide future work"
echo "3. Signal completion: curl -s -X POST -H \"Authorization: Bearer \$INSTAR_AUTH_TOKEN\" -H \"X-Instar-AgentId: \$INSTAR_AGENT_ID\" http://localhost:${INSTAR_PORT:-4042}/reflection/record -H 'Content-Type: application/json' -d '{\"type\":\"quick\"}'"
echo ""
echo "If nothing significant, do nothing. Silence means continuity is working as expected."
