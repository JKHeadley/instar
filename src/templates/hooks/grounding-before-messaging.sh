#!/bin/bash
# Grounding before messaging — ensures the agent is grounded and message is
# quality-checked before sending any external communication.
#
# Two-phase defense:
# 1. Identity injection — re-ground the agent in who they are
# 2. Convergence check — heuristic quality gate on the message content
#
# Structure > Willpower: these checks run automatically before
# external messaging, not when the agent remembers to do them.
#
# The 164th Lesson (Dawn): Advisory hooks are insufficient.
# Grounding must be automatic — content injected, not pointed to.
#
# Installed by instar during setup. Runs as a Claude Code PreToolUse hook on Bash.

INPUT="$1"
# The hook event arrives on stdin for every caller. Read it once: it carries
# transcript_path, which the URL provenance check uses to credit a link that
# appeared in this session's tool output.
HOOK_EVENT=""
if [ ! -t 0 ]; then
  HOOK_EVENT="$(cat 2>/dev/null)"
fi

# Text that a command only writes into a file is not a message. Prints the command without such text; a send outside
# of it stays and is found. When the file is named again in the same command (run, or handed to a sender), the text
# counts, unless it is python or javascript that neither reaches the network nor starts a program.
outside_written_files() {
  printf '%s' "$1" | python3 -c '
import re, sys
t = sys.stdin.read()
opener = re.compile(r"""(?:^|[;&(]|\s)(?:cat\s*>>?\s*(?P<file>[^\s<>|;&()]+)|(?:python3?|node)(?:\s+-\w+)*(?:\s+-(?:\s+[\w./-]+)*)?)\s*<<\s*(?P<q>["\x27])(?P<end>\w+)(?P=q)\s*(?:(?:&&|;)[^|]*)?$""")
reaches = re.compile(r"curl|wget|https?:|localhost|127\.0\.0\.1|fetch\s*\(|[\x22\x27](?:node:)?(?:https?|http2|net|tls)[\x22\x27]|(?:from|import)\s+http|http\.client|\b(?:requests|socket|aiohttp|httpx)\b|urllib|urlopen|axios|child_process|subprocess|__import__|importlib|os\.(?:system|popen|exec|spawn)|telegram-reply|send-(?:email|message)", re.I)
lines = t.split("\n")
out = []
i = 0
while i < len(lines):
    m = opener.search(lines[i])
    out.append(lines[i])
    i += 1
    if not m or m["end"] not in lines[i:]:
        continue
    j = lines.index(m["end"], i)
    body = "\n".join(lines[i:j])
    name = (m["file"] or "").strip("\"\x27")
    others = "\n".join(lines[:i] + lines[j:])
    alone = name and not re.search(r"[$*?]|^/dev/", name) and others.count(name.split("/")[-1]) == 1 and not re.search(r"[*]|(?<!\$)\?", others)
    harmless = (not name or re.search(r"\.(?:py|[cm]?js|ts)$", name)) and not reaches.search(body)
    if not (alone or harmless):
        out += lines[i:j]
    i = j
print("\n".join(out))
' 2>/dev/null
}

# Detect messaging commands (telegram-reply, email sends, API message posts, etc.)
MESSAGING="(telegram-reply|send-email|send-message|POST.*/telegram/reply|POST.*/message|/reply)"
OUTSIDE="$INPUT"
if echo "$INPUT" | grep -qE "$MESSAGING"; then
  OUTSIDE="$(outside_written_files "$INPUT")"
  [ -n "$OUTSIDE" ] || OUTSIDE="$INPUT"
fi
if echo "$OUTSIDE" | grep -qE "$MESSAGING"; then
  INSTAR_DIR="${CLAUDE_PROJECT_DIR:-.}/.instar"
  SCRIPTS_DIR="$INSTAR_DIR/scripts"

  # Phase 1: Identity injection (Structure > Willpower — output content, not pointers)
  if [ -f "$INSTAR_DIR/AGENT.md" ]; then
    echo "=== PRE-MESSAGE GROUNDING ==="
    echo ""
    echo "--- YOUR IDENTITY ---"
    cat "$INSTAR_DIR/AGENT.md"
    echo ""
    echo "--- END IDENTITY ---"
    echo ""
  fi

  # Phase 2: Convergence check (heuristic quality gate)
  if [ -f "$SCRIPTS_DIR/convergence-check.sh" ]; then
    # Pipe the full tool input through the convergence check.
    # The check looks for common agent failure modes (capability claims,
    # sycophancy, settling, experiential fabrication, commitment overreach).
    TRANSCRIPT_PATH="$(printf '%s' "$HOOK_EVENT" | python3 -c "import sys,json
try:
    d=json.load(sys.stdin)
    print((d.get('transcript_path') or '') if isinstance(d, dict) else '')
except Exception:
    print('')" 2>/dev/null)"
    CHECK_RESULT=$(echo "$INPUT" | CONVERGENCE_TRANSCRIPT_PATH="$TRANSCRIPT_PATH" bash "$SCRIPTS_DIR/convergence-check.sh" 2>&1)
    CHECK_EXIT=$?

    if [ "$CHECK_EXIT" -ne "0" ]; then
      # BLOCK output goes to STDERR: on a PreToolUse exit-2 block, Claude Code
      # surfaces ONLY stderr to the agent. Writing the reason to stdout rendered
      # every block as an unreadable "hook error ... No stderr output" — the agent
      # saw a malfunction instead of the actual quality findings (2026-06-05 live
      # incident: milestone reports bounced repeatedly with no visible reason).
      echo "$CHECK_RESULT" >&2
      echo "" >&2
      echo "=== MESSAGE BLOCKED — Review and revise before sending. ===" >&2
      exit 2
    fi
  fi

  echo "=== GROUNDED — Proceed with message. ==="
fi
