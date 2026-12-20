#!/bin/bash
# Never trace this script: a resolved credential must not reach stderr.
{ set +x; } 2>/dev/null
# whatsapp-reply.sh — Send a message back to a WhatsApp JID via instar server.
#
# Usage:
#   ./whatsapp-reply.sh JID "message text"
#   echo "message text" | ./whatsapp-reply.sh JID
#   cat <<'EOF' | ./whatsapp-reply.sh JID
#   Multi-line message here
#   EOF
#
# JID format: phone@s.whatsapp.net (e.g., 12345678901@s.whatsapp.net)
# Reads INSTAR_PORT from environment (default: 4040).

# whatsapp-reply-feature: tone-reaction
# whatsapp-reply-feature: vault-fallback  (stale/missing session token resolved from the vault in process)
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

JID="$1"
shift

if [ -z "$JID" ]; then
  echo "Usage: whatsapp-reply.sh JID [message]" >&2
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

PORT="${INSTAR_PORT:-4040}"

# Read auth token: env first (SessionManager injects it per spawned session and
# it survives secret-externalization), legacy plaintext-config fallback with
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

# Escape for JSON
JSON_MSG=$(printf '%s' "$MSG" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()))' 2>/dev/null)
if [ -z "$JSON_MSG" ]; then
  # Fallback if python3 not available: basic escape
  JSON_MSG="\"$(printf '%s' "$MSG" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\n/\\n/g')\""
fi

BODY_JSON="{\"text\":${JSON_MSG}}"
[ -z "$TONE_META" ] || BODY_JSON="{\"text\":${JSON_MSG},\"metadata\":${TONE_META}}"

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

# send_whatsapp_once sets RESPONSE and CURL_STATUS. The Authorization header
# goes to curl on stdin (--header @-, written by the builtin printf), never in
# argv.
send_whatsapp_once() {
  if [ -n "$AUTH_TOKEN" ]; then
    RESPONSE=$(printf 'Authorization: Bearer %s\n' "$AUTH_TOKEN" | \
      curl -q -s -w "\n%{http_code}" -X POST "http://localhost:${PORT}/whatsapp/send/${JID}" \
      -H 'Content-Type: application/json' \
      --header @- \
      -H "X-Instar-AgentId: ${AGENT_ID}" \
      -d "$BODY_JSON")
    CURL_STATUS=$?
  else
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "http://localhost:${PORT}/whatsapp/send/${JID}" \
      -H 'Content-Type: application/json' \
      -d "$BODY_JSON")
    CURL_STATUS=$?
  fi
}
send_whatsapp_once

# Stale token (spec reply-vault-fallback): retry ONCE with the vault value, only
# on the auth middleware's exact refusal of an unknown token (HTTP 403, error
# "Invalid auth token"). That refusal comes before any route handler runs, so
# nothing was sent and the retry cannot send twice. Every other outcome is left
# exactly as before.
if [ "$CURL_STATUS" -eq 0 ] && [ -n "$AUTH_TOKEN" ] && ! is_scoped_token "$AUTH_TOKEN" \
   && [ "$(printf '%s\n' "$RESPONSE" | tail -1)" = "403" ]; then
  FIRST_ERROR=$(printf '%s\n' "$RESPONSE" | sed '$d' | python3 -c 'import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get("error","") if isinstance(d,dict) else "")
except Exception:
  print("")' 2>/dev/null)
  if [ "$FIRST_ERROR" = "Invalid auth token" ] && resolve_vault_token && [ "$VAULT_TOKEN" != "$AUTH_TOKEN" ]; then
    AUTH_TOKEN="$VAULT_TOKEN"
    echo "whatsapp-reply: the session's auth token was refused as stale; retrying once with the current token from the vault (value not shown)." >&2
    send_whatsapp_once
  fi
  FIRST_ERROR=""
fi
VAULT_TOKEN=""

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
  echo "Sent $(echo "$MSG" | wc -c | tr -d ' ') chars to $JID"
elif [ "$HTTP_CODE" = "408" ]; then
  # Request timeout on the server side — the outbound path (tone gate + WhatsApp API)
  # exceeded the route's budget. The actual send may have completed anyway.
  # Report AMBIGUOUS and exit 0 so the agent verifies before retrying (a retry
  # would double-send since the first attempt likely went through).
  echo "AMBIGUOUS (HTTP 408): server timed out; the message MAY have been delivered." >&2
  echo "  Do NOT retry blindly — check the conversation to verify delivery before resending." >&2
  echo "  If the message is there, proceed; if not, retry with a shorter/simpler version." >&2
  echo "AMBIGUOUS (HTTP 408): outcome unknown — verify in conversation before retrying"
  exit 0
elif [ "$HTTP_CODE" = "422" ]; then
  # Organization policy refusal (org-never-actions §C): the rule, who to ask, and the allow-once id.
  if echo "$BODY" | grep -q '"error"[[:space:]]*:[[:space:]]*"org-policy"'; then
    ORG_REASON=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("reason") or "")' 2>/dev/null || echo "")
    ORG_CHECK=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("checkId") or "")' 2>/dev/null || echo "")
    echo "BLOCKED by your organization's policy (not sent): ${ORG_REASON}" >&2
    if [ -n "$ORG_CHECK" ]; then echo "If your person allows it once in the Instar app (check ${ORG_CHECK}), send the same message again." >&2; fi
    exit 1
  fi
  TONE_NUDGE=$(printf '%s' "$BODY" | python3 -c '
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
  ISSUE=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("issue","unknown"))' 2>/dev/null || echo "unknown")
  SUGGESTION=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("suggestion",""))' 2>/dev/null || echo "")
  echo "BLOCKED by tone gate — message not sent to user." >&2
  echo "  Issue: $ISSUE" >&2
  if [ -n "$SUGGESTION" ]; then
    echo "  Suggestion: $SUGGESTION" >&2
  fi
  echo "  Revise the message (remove CLI commands, file paths, config syntax, API endpoints) and retry." >&2
  exit 1
else
  echo "Failed (HTTP $HTTP_CODE): $BODY" >&2
  exit 1
fi
