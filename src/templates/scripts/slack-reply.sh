#!/usr/bin/env bash
# Never trace this script: a resolved credential must not reach stderr.
{ set +x; } 2>/dev/null
# slack-reply.sh — Send a message to a Slack channel via the instar server.
#
# Usage:
#   slack-reply.sh CHANNEL_ID "message text"
#   slack-reply.sh CHANNEL_ID THREAD_TS "message text"   # reply IN a thread
#   echo "message" | slack-reply.sh CHANNEL_ID
#   echo "message" | slack-reply.sh CHANNEL_ID THREAD_TS  # reply IN a thread
#   cat <<'EOF' | slack-reply.sh CHANNEL_ID
#   Multi-line message here
#   EOF
#   cat <<'EOF' | slack-reply.sh --native-reference U1234567890 --native-reference C1234567890  # in a bound session
#   Thanks <@U1234567890>. See <#C1234567890>.
#   EOF
#
# THREAD_TS (optional, 2nd positional): when this session belongs to a Slack
# thread (threads-as-sessions, §5.3), pass the thread id so the reply lands in
# that thread instead of the channel root. A thread id is a Slack timestamp like
# 1699999999.000100 (digits + a single dot). Omit it for a channel-level reply
# (today's default behavior, unchanged).
# slack-reply-feature: thread-ts-arg
# slack-reply-feature: delivery-id  (pre-POST X-Instar-DeliveryId + 409 non-losing, §2.6/R8-M1 Arm C)
# slack-reply-feature: session-bound-v1

set -euo pipefail

# slack-reply-feature: tone-reaction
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

SESSION_MODE=false
CHANNEL_ID=""
if [ -n "${INSTAR_CONVERSATION_ID:-}" ] && [ "${INSTAR_CONVERSATION_ID#-}" != "${INSTAR_CONVERSATION_ID}" ]; then
  SESSION_MODE=true
  # The session binding picks the destination. A channel id (and thread id) passed out of habit
  # (`slack-reply.sh C0123ABCD`) is dropped, so it is never sent as the message itself.
  # slack-reply-feature: session-drops-channel-arg
  if [ $# -gt 0 ] && [[ "$1" =~ ^[CDG][A-Z0-9]{8,11}$ ]] && [[ "$1" =~ [0-9] ]]; then
    shift
    if [ $# -gt 0 ] && [[ "$1" =~ ^[0-9]+\.[0-9]+$ ]]; then shift; fi
  fi
else
  CHANNEL_ID="${1:-}"
  [ -n "$CHANNEL_ID" ] || { echo "Error: channel id required outside a spawned Slack session" >&2; exit 1; }
  shift
fi

# Optional 2nd positional THREAD_TS — recognized only when it looks like a Slack
# timestamp (digits.digits). This keeps the 1-arg form ("CHANNEL_ID message…")
# backward-compatible: a normal message word is never mistaken for a thread id.
THREAD_TS=""
if [ "$SESSION_MODE" = false ] && [ $# -gt 0 ] && [[ "$1" =~ ^[0-9]+\.[0-9]+$ ]]; then
  THREAD_TS="$1"
  shift
fi

# An explicit author choice is required before raw Slack references become
# active. Inbound text, copied files, and ordinary replies remain literal.
NATIVE_REFERENCES=()
while [ "${1:-}" = '--native-reference' ]; do
  [ $# -ge 2 ] || { echo "Error: --native-reference needs a Slack ID or URL" >&2; exit 1; }
  NATIVE_REFERENCES+=("$2")
  shift 2
done
REFS_JSON='[]'
if [ "${#NATIVE_REFERENCES[@]}" -gt 0 ]; then
  REFS_JSON=$(printf '%s\n' "${NATIVE_REFERENCES[@]}" | python3 -c 'import json,sys; print(json.dumps([s.strip() for s in sys.stdin if s.strip()]))')
fi

# Read message from args or stdin
if [ $# -gt 0 ]; then
  MESSAGE="$*"
else
  MESSAGE="$(cat)"
fi

if [ -z "$MESSAGE" ]; then
  echo "Error: no message text provided" >&2
  exit 1
fi

# Guard against channel flooding — truncate extremely long messages
MAX_CHARS=4000
if [ ${#MESSAGE} -gt $MAX_CHARS ]; then
  ORIGINAL_LEN=${#MESSAGE}
  MESSAGE="${MESSAGE:0:$MAX_CHARS}

_(Message truncated from ${ORIGINAL_LEN} to ${MAX_CHARS} characters)_"
  echo "Warning: message truncated from ${ORIGINAL_LEN} to ${MAX_CHARS} chars" >&2
fi

# Get port from env or config
PORT="${INSTAR_PORT:-}"
# The env token first and outside the config test below: a session in the memory
# sandbox cannot read config.json and must still authenticate.
AUTH="${INSTAR_AUTH_TOKEN:-}"
AGENT_ID="${INSTAR_AGENT_ID:-}"

if [ -f ".instar/config.json" ]; then
  if [ -z "$PORT" ]; then
    CONFIG_PORT=$(python3 -c "import json; print(json.load(open('.instar/config.json')).get('port',''))" 2>/dev/null)
    [ -n "$CONFIG_PORT" ] && PORT="$CONFIG_PORT"
  fi
  # Auth: env first (SessionManager injects it into spawned sessions; survives
  # secret-externalization), legacy plaintext-config fallback with string-type
  # guard so the { "secret": true } placeholder produced by SecretMigrator
  # cannot leak as a bogus Bearer.
  AUTH="${INSTAR_AUTH_TOKEN:-}"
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

# JSON-escape through a pipe: Bash here-strings need a temporary file that
# private-memory sessions cannot create. Keep the same trailing newline.
ESCAPED=$(printf '%s\n' "$MESSAGE" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read()))" 2>/dev/null)
# Fallback to basic bash escaping if python unavailable
if [ -z "$ESCAPED" ]; then
  ESCAPED="\"$(echo "$MESSAGE" | sed 's/\\/\\\\/g; s/"/\\"/g')\""
fi

# Build JSON body — include thread_ts only when threading a reply.
if [ "$SESSION_MODE" = true ]; then
  [ -n "${INSTAR_BIND_TOKEN:-}" ] || { echo "Error: spawned Slack session binding is missing" >&2; exit 1; }
  BODY_JSON="{\"text\": ${ESCAPED}, \"conversationId\": ${INSTAR_CONVERSATION_ID}, \"nativeReferences\": ${REFS_JSON}}"
elif [ -n "$THREAD_TS" ]; then
  BODY_JSON="{\"text\": ${ESCAPED}, \"thread_ts\": \"${THREAD_TS}\"}"
else
  BODY_JSON="{\"text\": ${ESCAPED}}"
fi
[ -z "$TONE_META" ] || BODY_JSON="${BODY_JSON%\}}, \"metadata\": ${TONE_META}}"

# ── delivery-id minted BEFORE the first POST (spec slack-outbound-robustness
# §2.6 / §2.4) ──
# Sent as X-Instar-DeliveryId on the INITIAL send so the server records THIS id
# the moment the send lands; a duplicate POST with the same id is then answered
# idempotent:true instead of re-posting (the double-post window the deployed
# headerless send left open). A mint failure (python3 gone) degrades to today's
# headerless send — fail toward delivery, never a refused send.
DELIVERY_ID="${INSTAR_DELIVERY_ID:-}"
if [ -n "$DELIVERY_ID" ] && [[ ! "$DELIVERY_ID" =~ ^[0-9a-fA-F-]{16,64}$ ]]; then
  echo "Error: INSTAR_DELIVERY_ID is malformed" >&2
  exit 1
fi
[ -n "$DELIVERY_ID" ] || DELIVERY_ID=$(python3 -c 'import uuid; print(uuid.uuid4())' 2>/dev/null)

if [ "$SESSION_MODE" = true ]; then
  REPLY_URL="http://localhost:${PORT}/slack/session-reply"
else
  REPLY_URL="http://localhost:${PORT}/slack/reply/${CHANNEL_ID}"
fi

# Send via Instar server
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

# send_slack_once sets RESPONSE and CURL_STATUS; it may run twice (stale-token
# retry below), always with the same DELIVERY_ID. The Authorization header goes
# to curl on stdin (--header @-, written by the builtin printf), never in argv.
# The bind and origin credentials ride the same stdin header list. A credential
# carrying CR or LF is refused before any request (nothing sent).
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
# A private session on Linux reaches the server only through its sandbox proxy, and `-q` skips the
# curl config that says so. `--noproxy ,` names no host and overrules the sandbox's NO_PROXY.
# (An empty value would be dropped by bash 3.2 here, and curl would take the next option for it.)
send_slack_once() {
set +e
RESPONSE=$(secret_headers_stdin | \
  curl -q ${INSTAR_MEMORY_SCOPE:+${CURL_HOME:+--noproxy ,}} -sS --connect-timeout 3 --max-time 125 -w "\n%{http_code}" -X POST \
  "$REPLY_URL" \
  -H "Content-Type: application/json" \
  --header @- \
  ${AGENT_ID:+-H "X-Instar-AgentId: $AGENT_ID"} \
  ${DELIVERY_ID:+-H "X-Instar-DeliveryId: $DELIVERY_ID"} \
  -d "$BODY_JSON")
CURL_STATUS=$?
set -e
}
send_slack_once

# Stale token (spec reply-vault-fallback): retry ONCE with the vault value, only
# on the auth middleware's exact refusal of an unknown token (HTTP 403, error
# "Invalid auth token"). That refusal comes before any route handler runs, so
# nothing was sent and the retry cannot post twice. Every other outcome is left
# exactly as before. The retry reuses DELIVERY_ID.
if [ "$CURL_STATUS" -eq 0 ] && [ -n "$AUTH" ] && ! is_scoped_token "$AUTH" \
   && [ "$(printf '%s\n' "$RESPONSE" | tail -1)" = "403" ]; then
  FIRST_ERROR=$(printf '%s\n' "$RESPONSE" | sed '$d' | python3 -c 'import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get("error","") if isinstance(d,dict) else "")
except Exception:
  print("")' 2>/dev/null || true)
  if [ "$FIRST_ERROR" = "Invalid auth token" ] && resolve_vault_token && [ "$VAULT_TOKEN" != "$AUTH" ]; then
    AUTH="$VAULT_TOKEN"
    echo "slack-reply: the session's auth token was refused as stale; retrying once with the current token from the vault (value not shown)." >&2
    send_slack_once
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
  echo "  Do NOT auto-retry. Verify Slack first. Delivery id: ${DELIVERY_ID}" >&2
  exit 1
fi

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
  # The message timestamp and its permalink (when buildable), so a later reminder can link this
  # message. The line still starts "Sent N chars to ..." for existing parsers.
  SENT_DETAIL=$(printf '%s' "$BODY" | python3 -c 'import sys,json,re
try:
    d=json.load(sys.stdin)
except Exception:
    d={}
ts=d.get("ts"); link=d.get("messageLink"); out=""
if isinstance(ts,str) and re.match(r"^[0-9]+[.][0-9]+$", ts): out+=" (ts %s)" % ts
if isinstance(link,str) and re.match(r"^https://[!-~]+$", link): out+=" link: "+link
print(out)' 2>/dev/null || echo "")
  if [ "$SESSION_MODE" = true ]; then
    echo "Sent ${#MESSAGE} chars to the bound Slack conversation${SENT_DETAIL}"
  else
    echo "Sent ${#MESSAGE} chars to channel ${CHANNEL_ID}${SENT_DETAIL}"
  fi
elif [ "$HTTP_CODE" = "503" ] && printf '%s' "$BODY" | grep -q 'origin-recording-unavailable'; then
  # message-origin-all-platforms §3: this machine could not record which machine and model wrote
  # the reply, so nothing was sent to Slack. A fixed notice tells the conversation.
  echo "NOT SENT (HTTP 503): the server could not record this reply's origin, so Slack was not contacted." >&2
  echo "  Nothing was delivered. Resend once the server reports origin recording is working (GET /health -> messageOrigin)." >&2
  exit 1
elif [ "$HTTP_CODE" = "408" ]; then
  # Request timeout on the server side — the outbound path (tone gate + Slack API)
  # exceeded the route's budget. The actual send may have completed anyway.
  # Report AMBIGUOUS and fail so no caller mistakes uncertainty for success.
  echo "AMBIGUOUS (HTTP 408): server timed out; the message MAY have been delivered." >&2
  echo "  Do NOT retry blindly — check the channel to verify delivery before resending." >&2
  echo "  If the message is there, proceed; if not, retry with a shorter/simpler version." >&2
  echo "  Delivery id for a verified same-attempt retry: ${DELIVERY_ID}" >&2
  if [ -n "${INSTAR_SESSION_NAME:-}" ]; then
    DIAG_DIR="${TMPDIR:-/tmp}/instar-slack-relay"
    mkdir -p "$DIAG_DIR" && chmod 700 "$DIAG_DIR"
    printf '%s\n' "$DELIVERY_ID" > "$DIAG_DIR/${INSTAR_SESSION_NAME//[^A-Za-z0-9_.-]/_}.delivery-id"
    chmod 600 "$DIAG_DIR/${INSTAR_SESSION_NAME//[^A-Za-z0-9_.-]/_}.delivery-id"
  fi
  echo "AMBIGUOUS (HTTP 408): outcome unknown — verify in conversation before retrying"
  exit 1
elif [ "$HTTP_CODE" = "409" ]; then
  # 409 delivery-in-flight (spec R8-M1 Arm C): the server's §2.4 single-flight
  # reservation saw a concurrent POST for THIS delivery-id still in flight — the
  # message is ALREADY being delivered under this id. This is NON-LOSING:
  # do NOT re-send (that is the double-post the reservation exists to close) and
  # do NOT drop. Exit 0; the in-flight call owns delivery. An UNSTRUCTURED 409
  # is a genuine conflict → terminal (exit 1).
  IN_FLIGHT_CODE=$(echo "$BODY" | python3 -c 'import sys,json
try:
  print(json.load(sys.stdin).get("error",""))
except Exception:
  print("")' 2>/dev/null || echo "")
  if [ "$IN_FLIGHT_CODE" = "delivery-in-flight" ]; then
    echo "IN-FLIGHT (HTTP 409): this message is already being delivered under the same id; not re-sending." >&2
    echo "IN-FLIGHT (HTTP 409): delivery in progress — not re-sent (idempotent)"
    exit 0
  fi
  echo "Failed (HTTP ${HTTP_CODE}): ${BODY}" >&2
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
