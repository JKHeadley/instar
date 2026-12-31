#!/bin/bash
# Never trace this script: a resolved credential must not reach stderr.
{ set +x; } 2>/dev/null
# imessage-reply.sh — Send a reply via iMessage with validate-before-send safety.
#
# Usage:
#   ./imessage-reply.sh RECIPIENT "message text"
#   echo "message text" | ./imessage-reply.sh RECIPIENT
#   cat <<'EOF' | ./imessage-reply.sh RECIPIENT
#   Multi-line message here
#   EOF
#
# RECIPIENT is a phone number (+14081234567) or email (user@icloud.com).
#
# This script implements Layer 1 of the 5-layer outbound safety defense:
#   1. Validates recipient with server BEFORE sending (gets single-use token)
#   2. Sends the iMessage via `imsg send` CLI (requires Automation permission)
#   3. Confirms delivery to server with token (for logging + stall tracking)
#
# If validation fails, the message is NOT sent. This is the reverse of the
# original flow which sent first and notified second.

# imessage-reply-feature: sender-label
# imessage-reply-feature: tone-reaction
# imessage-reply-feature: vault-fallback  (stale/missing session token resolved from the vault in process)
# Answering a 422 tone-gate-advisory. Flags go BEFORE everything else:
#   --tone-complied <RULE>     You agreed and revised the text.
#   --tone-ack <RULE>          You disagree and send unchanged; needs --tone-reason.
#   --tone-reason "<why>"      Why the nudge is wrong here.
#   --tone-decision-ref <REF>  The decisionRef from the 422.
TONE_ACK=""; TONE_REASON=""; TONE_COMPLIED=""; TONE_REF=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tone-ack|--tone-reason|--tone-complied|--tone-decision-ref)
      [ $# -ge 2 ] || { echo "Error: $1 needs a value" >&2; exit 1; }
      case "$1" in
        --tone-ack) TONE_ACK="$2" ;;
        --tone-reason) TONE_REASON="$2" ;;
        --tone-complied) TONE_COMPLIED="$2" ;;
        --tone-decision-ref) TONE_REF="$2" ;;
      esac
      shift 2 ;;
    *) break ;;
  esac
done
# Rule ids are charset-clamped and a decision ref must have the router's shape, so nothing
# shell- or JSON-hostile rides the metadata. Empty when no reaction was given.
TONE_META=$(TONE_ACK="$TONE_ACK" TONE_REASON="$TONE_REASON" TONE_COMPLIED="$TONE_COMPLIED" TONE_REF="$TONE_REF" python3 -c '
import json, os, re
clamp = lambda v: re.sub(r"[^A-Z0-9_]", "", v)[:64]
m = {}
if os.environ["TONE_ACK"]:
    m["toneAdvisoryAck"] = clamp(os.environ["TONE_ACK"])
    if os.environ["TONE_REASON"]:
        m["toneAdvisoryAckReason"] = os.environ["TONE_REASON"][:500]
if os.environ["TONE_COMPLIED"]:
    m["toneAdvisoryComplied"] = clamp(os.environ["TONE_COMPLIED"])
ref = os.environ["TONE_REF"]
if len(ref) <= 128 and re.fullmatch(r"[db]-(?:[A-Za-z0-9_]{1,64}-)?[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}", ref):
    m["toneAdvisoryDecisionRef"] = ref
print(json.dumps(m) if m else "")
' 2>/dev/null || true)

RECIPIENT="$1"
shift

if [ -z "$RECIPIENT" ]; then
  echo "Usage: imessage-reply.sh RECIPIENT [message]" >&2
  exit 1
fi

# Read message from args or stdin
if [ $# -gt 0 ]; then
  MSG="$*"
else
  MSG="$(cat)"
fi

if [ -z "$MSG" ]; then
  echo "No message provided" >&2
  exit 1
fi

# ── Setup ─────────────────────────────────────────────────────────────

PORT="${INSTAR_PORT:-4042}"

# Auth: env first (SessionManager injects it per spawned session and it
# survives secret-externalization), legacy plaintext-config fallback with
# string-type guard so the { "secret": true } placeholder produced by
# SecretMigrator cannot leak through as a bogus Bearer.
AUTH_TOKEN="${INSTAR_AUTH_TOKEN:-}"
AGENT_ID="${INSTAR_AGENT_ID:-}"
if [ -z "$AUTH_TOKEN" ] && [ -f ".instar/config.json" ]; then
  AUTH_TOKEN=$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)
fi
if [ -z "$AGENT_ID" ] && [ -f ".instar/config.json" ]; then
  AGENT_ID=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)
fi

# Escape message for JSON
JSON_MSG=$(printf '%s' "$MSG" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))' 2>/dev/null)
if [ -z "$JSON_MSG" ]; then
  JSON_MSG="\"$(printf '%s' "$MSG" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\n/\\n/g')\""
fi

# URL-encode the recipient
ENCODED_RECIPIENT=$(printf '%s' "$RECIPIENT" | python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.stdin.read().strip(), safe=""))' 2>/dev/null)
if [ -z "$ENCODED_RECIPIENT" ]; then
  ENCODED_RECIPIENT="$RECIPIENT"
fi

# ── Current token from the vault (spec reply-vault-fallback) ──
# The session's INSTAR_AUTH_TOKEN is a copy taken at session start and
# config.json holds only a placeholder, so after a token rotation the copy is
# stale. The resolver hands the current value over a private pipe (fd 3): it is
# never in argv, on stdout/stderr or in a log. Sets VAULT_TOKEN, or returns 1.
resolve_vault_token() {
  VAULT_TOKEN=""
  # A credential-stripped launch (SEC-107) carries INSTAR_ORIGIN_OMITTED and a
  # blanked INSTAR_AUTH_TOKEN on purpose: never hand it the agent token.
  [ -z "${INSTAR_ORIGIN_OMITTED+x}" ] || return 1
  [ -n "${INSTAR_AUTH_TOKEN-unset}" ] || return 1
  # A session serving a person or a shared place (memory privacy) carries a
  # narrowed session token on purpose: never hand it the agent token.
  # owner, system and open keep the agent's own memory (MemoryAudience); only
  # person-*, place-* and none are guest or place sessions. An unknown value
  # is refused (fail safe).
  case "${INSTAR_MEMORY_SCOPE:-}" in
    ''|owner|system|open) ;;
    *) return 1 ;;
  esac
  # The vault token goes only to this agent's own server: the port in use must
  # be the one this agent home's config names (no default, no other port).
  # This script takes its port from INSTAR_PORT (else a default), so an
  # unset or different INSTAR_PORT refuses the vault read.
  # Config and resolver come from the agent home this script is installed in
  # (<home>/.instar/scripts or <home>/.claude/scripts), never from the
  # caller's working directory, which can be a different checkout.
  local _sd _home _cp
  _sd=$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd -P) || return 1
  case "$_sd" in */.instar/scripts|*/.claude/scripts) ;; *) return 1 ;; esac
  _home="${_sd%/*/scripts}"
  [ -f "$_home/.instar/config.json" ] && [ -f "$_home/.instar/scripts/secret-get.mjs" ] || return 1
  _cp=$(python3 -c "import json,sys; v=json.load(open(sys.argv[1])).get('port',''); print(v if isinstance(v,int) else '')" "$_home/.instar/config.json" 2>/dev/null) || return 1
  [ -n "$_cp" ] && [ "$PORT" = "$_cp" ] || return 1
  command -v node >/dev/null 2>&1 || return 1
  local _vt
  _vt=$(cd "$_home" && node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null) || return 1
  case "$_vt" in
    ''|*$'\r'*|*$'\n'*|*' '*) return 1 ;;
  esac
  VAULT_TOKEN="$_vt"
  return 0
}
# A scoped credential is refused on its own terms, never widened.
is_scoped_token() {
  case "$1" in
    dst_*|pak_*|mps_*) return 0 ;;
  esac
  return 1
}
# Missing token: resolve before the first request (nothing sent yet).
if [ -z "$AUTH_TOKEN" ] && resolve_vault_token; then
  AUTH_TOKEN="$VAULT_TOKEN"
fi
VAULT_TOKEN=""
# The Authorization header goes to curl on stdin (--header @-, written by the
# builtin printf), never in argv.
auth_header_stdin() {
  if [ -n "$AUTH_TOKEN" ]; then printf 'Authorization: Bearer %s\n' "$AUTH_TOKEN"; fi
}
AGENT_HEADER=""
if [ -n "$AGENT_ID" ]; then
  AGENT_HEADER="X-Instar-AgentId: ${AGENT_ID}"
fi

# ── Step 1: Validate with server BEFORE sending (get single-use token) ──

VALIDATE_JSON="{\"text\":${JSON_MSG}}"
[ -z "$TONE_META" ] || VALIDATE_JSON="{\"text\":${JSON_MSG},\"metadata\":${TONE_META}}"

validate_once() {
  VALIDATE_RESPONSE=$(auth_header_stdin | curl -q -s -w "\n%{http_code}" \
    -X POST "http://localhost:${PORT}/imessage/validate-send/${ENCODED_RECIPIENT}" \
    ${AUTH_TOKEN:+--header @-} \
    ${AGENT_HEADER:+-H "$AGENT_HEADER"} \
    -H 'Content-Type: application/json' \
    -d "$VALIDATE_JSON" 2>/dev/null)
  VALIDATE_CURL_STATUS=$?
}
validate_once

# Stale token (spec reply-vault-fallback): retry the VALIDATE step once with the
# vault value, only on the auth middleware's exact refusal of an unknown token
# (HTTP 403, error "Invalid auth token"), which comes before any route handler
# runs. Nothing has been sent at this step. The confirm call in step 3 runs
# after the message really went out and is never retried.
if [ "$VALIDATE_CURL_STATUS" -eq 0 ] && [ -n "$AUTH_TOKEN" ] && ! is_scoped_token "$AUTH_TOKEN" \
   && [ "$(printf '%s\n' "$VALIDATE_RESPONSE" | tail -n 1)" = "403" ]; then
  FIRST_ERROR=$(printf '%s\n' "$VALIDATE_RESPONSE" | sed '$d' | python3 -c 'import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get("error","") if isinstance(d,dict) else "")
except Exception:
  print("")' 2>/dev/null)
  if [ "$FIRST_ERROR" = "Invalid auth token" ] && resolve_vault_token && [ "$VAULT_TOKEN" != "$AUTH_TOKEN" ]; then
    AUTH_TOKEN="$VAULT_TOKEN"
    echo "imessage-reply: the session's auth token was refused as stale; retrying validation once with the current token from the vault (value not shown)." >&2
    validate_once
  fi
  FIRST_ERROR=""
fi
VAULT_TOKEN=""

VALIDATE_BODY=$(echo "$VALIDATE_RESPONSE" | sed '$d')
VALIDATE_CODE=$(echo "$VALIDATE_RESPONSE" | tail -n 1)

if [ "$VALIDATE_CODE" != "200" ]; then
  # Validation failed — DO NOT SEND.
  # Body may be either:
  #   { "reason": "..." }  from validateSend (authz, rate limits, TOCTOU)
  #   { "issue": "...", "suggestion": "..." }  from the tone gate
  REASON=$(echo "$VALIDATE_BODY" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("reason") or d.get("issue") or "unknown")' 2>/dev/null || echo "unknown")
  SUGGESTION=$(echo "$VALIDATE_BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("suggestion",""))' 2>/dev/null || echo "")
  if [ "$VALIDATE_CODE" = "422" ]; then
    TONE_NUDGE=$(printf '%s' "$VALIDATE_BODY" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
kind = d.get("blockedBy") or d.get("error")
rule = d.get("rule") or "RULE"
ref = d.get("decisionRef") or ""
tail = (" --tone-decision-ref " + ref) if ref else ""
if kind == "tone-gate-advisory":
    print("ADVISORY: not sent yet, and the decision is yours (a nudge, not a wall).")
    print("  Rule: " + rule)
    print("  Issue: " + str(d.get("issue", "unknown")))
    if d.get("suggestion"):
        print("  Suggestion: " + str(d["suggestion"]))
    if ref:
        print("  decisionRef: " + ref)
    print("  AGREE: revise, then re-run with: --tone-complied " + rule + tail)
    print("  DISAGREE: re-run unchanged with: --tone-ack " + rule + " --tone-reason \"why the nudge is wrong here\"" + tail)
elif kind == "tone-gate-advisory-reason-required":
    print("NOT SENT: an override needs a reason.")
    print("  Re-run with: --tone-ack " + rule + " --tone-reason \"why the nudge is wrong here\"")
' 2>/dev/null || true)
    if [ -n "$TONE_NUDGE" ]; then
      printf '%s\n' "$TONE_NUDGE" >&2
      exit 1
    fi
    echo "BLOCKED by tone gate — message not sent to user." >&2
    echo "  Issue: $REASON" >&2
    if [ -n "$SUGGESTION" ]; then
      echo "  Suggestion: $SUGGESTION" >&2
    fi
    echo "  Revise the message (remove CLI commands, file paths, config syntax, API endpoints) and retry." >&2
  else
    echo "BLOCKED: $REASON" >&2
  fi

  # Log blocked attempt locally as backup
  echo "{\"blocked\":true,\"recipient\":\"${RECIPIENT}\",\"reason\":\"${REASON}\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}" >> .instar/imessage-outbound-local.jsonl 2>/dev/null

  exit 1
fi

# Extract send token
SEND_TOKEN=$(echo "$VALIDATE_BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("token",""))' 2>/dev/null)

if [ -z "$SEND_TOKEN" ]; then
  echo "BLOCKED: no send token received from server" >&2
  exit 1
fi

# ── Step 2: Send via imsg CLI (only after validation passes) ──────────

# Only a unique direct address on the owner's own profile can omit the label.
# Read this installation's records, never a project in the caller's directory.
LABEL=$(python3 - "$0" "$RECIPIENT" <<'PYLABEL'
import json, pathlib, re, sys
root = pathlib.Path(sys.argv[1]).resolve().parents[2] / ".instar"
recipient = sys.argv[2]
label = "[Agent]"
try:
    config = json.loads((root / "config.json").read_text())
    channel = next((m.get("config", {}) for m in config.get("messaging", [])
                    if m.get("type") == "imessage" and m.get("enabled")), {})
    name = (channel.get("agentName") or config.get("projectName") or "").strip()
    if name:
        label = "[" + (name if re.match(r"^Agent(?:\s|$)", name, re.I) else "Agent " + name) + "]"
    if re.fullmatch(r"\+[0-9]{7,15}|[\w.+-]+@[\w.-]+", recipient):
        file = root / "users.json"
        users = json.loads(file.read_text()) if file.exists() else config.get("users", [])
        owner = config.get("memoryPrivacy", {}).get("ownerUserId")
        owners = [u for u in users if (u.get("id") == owner if owner else u.get("orgRole") == "owner")]
        matches = [u for u in users if any(c.get("type") == "imessage" and c.get("identifier") == recipient
                                          for c in u.get("channels", []))]
        if len(matches) == len(owners) == 1 and matches[0] is owners[0] and owners[0].get("id"):
            label = ""
except (OSError, ValueError, AttributeError, TypeError):
    pass  # Unproved recipients keep the label.
print(label)
PYLABEL
) || LABEL='[Agent]'
if [ -n "$LABEL" ]; then
  case "$MSG" in
    "$LABEL"*) ;;
    *) MSG="$LABEL $MSG"
       JSON_MSG=$(printf '%s' "$MSG" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))') ;;
  esac
fi

IMSG="${IMSG_PATH:-imsg}"
if ! command -v "$IMSG" &>/dev/null; then
  for candidate in /opt/homebrew/bin/imsg /usr/local/bin/imsg "$HOME/homebrew/bin/imsg"; do
    if [ -x "$candidate" ]; then
      IMSG="$candidate"
      break
    fi
  done
fi

if ! command -v "$IMSG" &>/dev/null && [ ! -x "$IMSG" ]; then
  echo "imsg not found. Install: brew install steipete/tap/imsg" >&2
  exit 1
fi

"$IMSG" send --to "$RECIPIENT" --text "$MSG" --service imessage 2>/dev/null
SEND_STATUS=$?

if [ $SEND_STATUS -ne 0 ]; then
  echo "imsg send failed (exit $SEND_STATUS)" >&2
  exit 1
fi

# ── Step 3: Confirm delivery to server (with token to bind validate→send) ──

# The single-use send token is a credential: the body travels on a private
# pipe (printf is a builtin), so curl's arguments carry only a /dev/fd path.
CONFIRM_JSON="{\"text\":${JSON_MSG},\"sendToken\":\"${SEND_TOKEN}\"}"
auth_header_stdin | curl -q -s -o /dev/null -w "" -X POST "http://localhost:${PORT}/imessage/reply/${ENCODED_RECIPIENT}" \
  ${AUTH_TOKEN:+--header @-} \
  ${AGENT_HEADER:+-H "$AGENT_HEADER"} \
  -H 'Content-Type: application/json' \
  --data-binary @<(printf '%s' "$CONFIRM_JSON") 2>/dev/null || \
  echo "Warning: server confirmation failed (message was sent)" >&2
CONFIRM_JSON=""
SEND_TOKEN=""

echo "Sent $(echo "$MSG" | wc -c | tr -d ' ') chars to $RECIPIENT"
