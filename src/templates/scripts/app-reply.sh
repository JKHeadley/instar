#!/usr/bin/env bash
# Never trace this script: a resolved credential must not reach stderr.
{ set +x; } 2>/dev/null
# app-reply.sh — Reply into a native Instar app conversation via the instar server.
#
# Usage (inside a session spawned for an app conversation — INSTAR_CONVERSATION_ID is negative
# and INSTAR_BIND_TOKEN is set by the server):
#   cat <<'EOF' | .instar/scripts/app-reply.sh
#   Your reply text here
#   EOF
#   .instar/scripts/app-reply.sh "short reply"
#   .instar/scripts/app-reply.sh --file /path/to/report.pdf "Here it is"    (up to 10 --file, before the text;
#   a piped caption also works: it is read with a bounded wait, 2 s per line and 10 s in all)
#
# The session's bind token is the only destination authority: the script never names a
# conversation itself. Spec: docs/specs/mobile-native-conversations.md §4.3.
# app-reply-feature: session-bound-v1
# app-reply-feature: delivery-id
# app-reply-feature: file-attachments
# app-reply-feature: vault-fallback  (stale/missing session token resolved from the vault in process)

set -euo pipefail

# Every send decision (binding, ownership, tone) is the SERVER's: outside an app-conversation
# session the request simply lacks the binding and the server refuses it with a reason.
CONVERSATION_ID="${INSTAR_CONVERSATION_ID:-0}"
[[ "$CONVERSATION_ID" =~ ^-?[0-9]+$ ]] || CONVERSATION_ID=0

# app-reply-feature: tone-reaction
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

# Flags go before the text: parsing stops at the first argument that is not a flag.
FILES=()
while [ $# -gt 0 ] && [ "$1" = "--file" ]; do
  if [ -z "${2:-}" ]; then
    echo "Error: --file needs a path" >&2
    exit 1
  fi
  FILES+=("$2")
  shift 2
done

if [ $# -gt 0 ]; then
  MESSAGE="$*"
elif [ ${#FILES[@]} -gt 0 ]; then
  # Files with no text argument: a piped caption (a heredoc) is read with a bounded wait, so a
  # stdin that never closes cannot block the send: 2 s for each line, 10 s in all. A terminal is
  # never read.
  MESSAGE=""
  if [ ! -t 0 ]; then
    START=$SECONDS
    LINES_READ=0
    STATUS=0
    while :; do
      LINE=""
      T0=$SECONDS
      if IFS= read -r -t 2 LINE; then STATUS=0; else STATUS=$?; fi
      # A timeout returns above 128 on bash 4+ but 1 on macOS's bash 3.2; a failed read that
      # took the full 2 s is a timeout either way (end of input returns at once).
      if [ "$STATUS" -gt 128 ] || { [ "$STATUS" -ne 0 ] && [ $((SECONDS - T0)) -ge 2 ]; }; then
        # Timed out: whatever arrived so far is the caption.
        [ "$LINES_READ" -gt 0 ] && echo "Warning: stopped waiting for more piped caption text after 2 s; sending what arrived." >&2
        break
      fi
      if [ "$STATUS" -ne 0 ]; then
        # End of input; a last line with no newline still counts.
        [ -n "$LINE" ] && MESSAGE="${MESSAGE}${LINE}"
        break
      fi
      if [ "$LINES_READ" -gt 0 ]; then MESSAGE="${MESSAGE}"$'\n'"${LINE}"; else MESSAGE="${LINE}"; fi
      LINES_READ=$((LINES_READ + 1))
      if [ $((SECONDS - START)) -ge 10 ]; then
        echo "Warning: piped caption text took over 10 s; sending what arrived, the rest was ignored." >&2
        break
      fi
    done
  fi
else
  MESSAGE="$(cat)"
fi
if [ -z "$MESSAGE" ] && [ ${#FILES[@]} -eq 0 ]; then
  echo "Error: no message text provided" >&2
  exit 1
fi

MAX_CHARS=4000
if [ ${#MESSAGE} -gt $MAX_CHARS ]; then
  ORIGINAL_LEN=${#MESSAGE}
  MESSAGE="${MESSAGE:0:$MAX_CHARS}

(Message truncated from ${ORIGINAL_LEN} to ${MAX_CHARS} characters)"
  echo "Warning: message truncated from ${ORIGINAL_LEN} to ${MAX_CHARS} chars" >&2
fi

PORT="${INSTAR_PORT:-}"
AUTH="${INSTAR_AUTH_TOKEN:-}"
AGENT_ID="${INSTAR_AGENT_ID:-}"
if [ -f ".instar/config.json" ]; then
  if [ -z "$PORT" ]; then
    CONFIG_PORT=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('port',''))" 2>/dev/null)
    [ -n "$CONFIG_PORT" ] && PORT="$CONFIG_PORT"
  fi
  if [ -z "$AUTH" ]; then
    AUTH=$(python3 -c "import json; v=json.load(open('.instar/config.json')).get('authToken',''); print(v if isinstance(v, str) else '')" 2>/dev/null)
  fi
  if [ -z "$AGENT_ID" ]; then
    AGENT_ID=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('projectName',''))" 2>/dev/null)
  fi
fi
PORT="${PORT:-4042}"

# ── Current token from the vault (spec reply-vault-fallback) ──
# The session's INSTAR_AUTH_TOKEN is a copy taken at session start and
# config.json holds only a placeholder, so after a token rotation the copy is
# stale. The resolver hands the current value over a private pipe (fd 3): it is
# never in argv, on stdout/stderr or in a log. Sets VAULT_TOKEN, or returns 1.
VAULT_TOKEN=""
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
if [ -z "$AUTH" ] && resolve_vault_token; then
  AUTH="$VAULT_TOKEN"
fi
VAULT_TOKEN=""

ESCAPED=$(python3 -c "import json,sys; print(json.dumps(sys.stdin.read()))" <<< "$MESSAGE" 2>/dev/null)
if [ -z "$ESCAPED" ]; then
  ESCAPED="\"$(echo "$MESSAGE" | sed 's/\\/\\\\/g; s/"/\\"/g')\""
fi
FILES_JSON=""
MAX_TIME=35
if [ ${#FILES[@]} -gt 0 ]; then
  # The server checks each file (and scans it), so a large reply takes longer than text.
  MAX_TIME=180
  FILES_JSON=$(python3 -c 'import json,os,sys; print(json.dumps([{"path": os.path.abspath(p)} for p in sys.argv[1:]]))' "${FILES[@]}")
  if [ -z "$FILES_JSON" ]; then
    echo "Error: could not read the --file paths" >&2
    exit 1
  fi
fi
BODY_JSON="{\"text\": ${ESCAPED}, \"conversationId\": ${CONVERSATION_ID}${FILES_JSON:+, \"files\": ${FILES_JSON}}}"
[ -z "$TONE_META" ] || BODY_JSON="${BODY_JSON%\}}, \"metadata\": ${TONE_META}}"

# A delivery id minted BEFORE the POST: the server derives the reply's event id from it, so a
# resend of the same attempt is answered idempotent instead of appending a second copy.
DELIVERY_ID="${INSTAR_DELIVERY_ID:-}"
[[ "$DELIVERY_ID" =~ ^[0-9a-fA-F-]{16,64}$ ]] || DELIVERY_ID=""
[ -n "$DELIVERY_ID" ] || DELIVERY_ID=$(python3 -c 'import uuid; print(uuid.uuid4())' 2>/dev/null)

# message-origin-all-platforms §2: pass this session's origin credential so the server can record
# which harness and model wrote the reply. A surviving session can be re-enrolled after a server
# update without killing its process: read only its own server-published tmux credential, never
# print it. Absent or unverifiable, the server records what it can and the reply still sends.
if [ -n "${INSTAR_SESSION_NAME:-}" ] && command -v tmux >/dev/null 2>&1; then
  ORIGIN_ENV_ROW=$(tmux show-environment -t "=${INSTAR_SESSION_NAME}" INSTAR_ORIGIN_TOKEN 2>/dev/null || true)
  case "$ORIGIN_ENV_ROW" in
    INSTAR_ORIGIN_TOKEN=ior1_*) INSTAR_ORIGIN_TOKEN="${ORIGIN_ENV_ROW#INSTAR_ORIGIN_TOKEN=}" ;;
  esac
  unset ORIGIN_ENV_ROW
fi
case "${INSTAR_ORIGIN_TOKEN:-}" in
  ior1_*) ;;
  *) INSTAR_ORIGIN_TOKEN="" ;;
esac

# Credential headers (auth, bind, origin) go to curl on stdin (--header @-),
# written by the builtin printf, never in argv. A value carrying CR or LF is
# refused before any request (nothing sent).
for _hv in "$AUTH" "${INSTAR_BIND_TOKEN:-}" "${INSTAR_ORIGIN_TOKEN:-}"; do
  case "$_hv" in *$'\r'*|*$'\n'*)
    echo "NOT SENT: a credential contained a line break, so nothing reached the server (value not shown)." >&2
    exit 1 ;;
  esac
done
unset _hv
secret_headers_stdin() {
  [ -z "$AUTH" ] || printf 'Authorization: Bearer %s\n' "$AUTH"
  # X-Instar-AgentId and X-Instar-DeliveryId are not secret: they stay as -H
  # arguments on the curl call that reads these lines.
  [ -z "${INSTAR_BIND_TOKEN:-}" ] || printf 'X-Instar-Bind-Token: %s\n' "$INSTAR_BIND_TOKEN"
  [ -z "${INSTAR_ORIGIN_TOKEN:-}" ] || printf 'X-Instar-Origin-Session: %s\n' "$INSTAR_ORIGIN_TOKEN"
  return 0
}
# send_once sets RESPONSE and CURL_STATUS; it may run twice (stale-token retry
# below), always with the same DELIVERY_ID.
# A private session on Linux reaches the server only through its sandbox proxy, and `-q` skips the
# curl config that says so. `--noproxy ,` names no host and overrules the sandbox's NO_PROXY.
# (An empty value would be dropped by bash 3.2 here, and curl would take the next option for it.)
send_once() {
  set +e
  RESPONSE=$(secret_headers_stdin | curl -q ${INSTAR_MEMORY_SCOPE:+${CURL_HOME:+--noproxy ,}} -sS --connect-timeout 3 --max-time "$MAX_TIME" -w "\n%{http_code}" -X POST \
    "http://localhost:${PORT}/app/session-reply" \
    --header @- \
    -H "Content-Type: application/json" \
    ${AGENT_ID:+-H "X-Instar-AgentId: $AGENT_ID"} \
    ${DELIVERY_ID:+-H "X-Instar-DeliveryId: $DELIVERY_ID"} \
    -d "$BODY_JSON")
  CURL_STATUS=$?
  set -e
}
send_once
# Stale token (spec reply-vault-fallback): retry ONCE with the vault value,
# only on the auth middleware's exact refusal of an unknown token (HTTP 403,
# error "Invalid auth token"), which comes before any route handler runs, so
# nothing was sent. Any other outcome is left as before; a scoped credential is
# never widened. The retry reuses the same DELIVERY_ID.
if [ "$CURL_STATUS" -eq 0 ] && [ -n "$AUTH" ] && ! is_scoped_token "$AUTH" \
   && [ "$(printf '%s\n' "$RESPONSE" | tail -n 1)" = "403" ]; then
  FIRST_ERROR=$(printf '%s\n' "$RESPONSE" | sed '$d' | python3 -c 'import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get("error","") if isinstance(d,dict) else "")
except Exception:
  print("")' 2>/dev/null || true)
  if [ "$FIRST_ERROR" = "Invalid auth token" ] && resolve_vault_token && [ "$VAULT_TOKEN" != "$AUTH" ]; then
    AUTH="$VAULT_TOKEN"
    echo "app-reply: the session's auth token was refused as stale; retrying once with the current token from the vault (value not shown)." >&2
    send_once
  fi
  FIRST_ERROR=""
fi
VAULT_TOKEN=""

# 6 (name not found) and 7 (connection refused) end before a request can start.
case "$CURL_STATUS" in
  6|7) echo "NOT SENT: the server could not be reached, so nothing was sent. The same message may be sent again." >&2; exit 1 ;;
esac
if [ "$CURL_STATUS" -ne 0 ]; then
  echo "AMBIGUOUS: relay transport failed after request start; outcome unknown." >&2
  echo "  Do NOT auto-retry blindly. Delivery id: ${DELIVERY_ID}" >&2
  exit 1
fi

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
  echo "Sent ${#MESSAGE} chars and ${#FILES[@]} file(s) to the app conversation"
elif [ "$HTTP_CODE" = "409" ]; then
  echo "NOT SENT (HTTP 409): this machine does not run this app conversation right now: ${BODY}" >&2
  exit 1
elif [ "$HTTP_CODE" = "403" ] || [ "$HTTP_CODE" = "404" ] || [ "$HTTP_CODE" = "413" ] || [ "$HTTP_CODE" = "503" ] || [ "$HTTP_CODE" = "507" ]; then
  echo "NOT SENT (HTTP ${HTTP_CODE}): ${BODY}" >&2
  exit 1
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
  echo "Failed (HTTP ${HTTP_CODE}): ${BODY}" >&2
  exit 1
fi
