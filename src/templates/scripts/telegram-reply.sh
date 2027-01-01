#!/bin/bash
# This script handles the agent's auth token and the session origin credential,
# so shell tracing is switched off for all of it: `bash -x` would otherwise
# print them where the header lines are built. `set -v` prints only source text.
{ set +x; } 2>/dev/null
# telegram-reply.sh — Send a message back to a Telegram topic via instar server.
#
# Usage:
#   ./telegram-reply.sh TOPIC_ID "message text"
#   ./telegram-reply.sh --format markdown TOPIC_ID "**bold**"
#
#   EVERY FLAG GOES BEFORE THE TOPIC ID. Flag parsing stops at the topic id, so
#   anything after it is message text. A flag in the wrong position used to be
#   sent to the user as literal text with its effect silently dropped; it is now
#   refused. Correct:
#     ./telegram-reply.sh --tone-ack B2_FILE_PATH --tone-reason "why" TOPIC_ID "msg"
#   echo "message text" | ./telegram-reply.sh TOPIC_ID
#   cat <<'EOF' | ./telegram-reply.sh TOPIC_ID
#   Multi-line message here
#   EOF
#   printf '%s' '<base64 text>' | ./telegram-reply.sh --stdin-base64 TOPIC_ID
#
# Flags:
#   --format <mode>   Override server-side format mode for this send.
#                     Valid: plain, code, markdown, legacy-passthrough
#                     ('html' is reserved for trusted internal callers.)
#                     When absent, the server's configured default applies.
#   --stdin-base64    Decode stdin/argument text from base64 before sending.
#                     Use this for content that may contain shell syntax or
#                     heredoc delimiters such as a literal EOF line.
#   --answer <TEXT>   One possible answer to the question this message asks; give it 1 to 4
#                     times. Each becomes a button under the message, and a tap arrives here
#                     as that typed answer. For a step at a device: --answer Done --answer "Not now".
#                     One alone gets a clear no beside it: "no" after a yes, else "Not now".
#                     Not needed when "What I need from you" says: Reply "yes, ..." or "no".
#   --outcome <ID>    Ask what became of an earlier reply of this session, by the delivery id
#                     this script printed when the connection ended without an answer.
#                     Only reads: takes no topic id and no text, and sends nothing.
#   An update nobody asked for does not go out at once. The script answers "WAITS: goes out by
#   itself at HH:MM" (exit 0) with the number of the update; until then it can be changed:
#   --replace <ID>    Send this text in the place of the waiting update (flag before the topic id).
#   --withdraw <ID>   Take the waiting update back. Takes no topic id and no text.
#   --critical "<why>"  This message must not wait. It can only make a message faster.
#   --ack-advisory    Acknowledge a preflight advisory and send the message
#                     unchanged. The preflight still runs (so the override is
#                     audited) but never withholds. FLAG ONLY — there is
#                     deliberately no env form (a standing env export would be
#                     a blanket pre-ack that silently disables the inform
#                     layer; spec outbound-jargon-filepath-gap §2.4(4)).
#
#   Tone-gate advisory reactions (answering a 422 `tone-gate-advisory`). BOTH
#   forms are recorded as evidence that tunes the gate; neither is optional
#   once you have been handed a decisionRef.
#   --tone-complied <RULE>     You agreed with the nudge and revised the text.
#                              Grades the check `right`.
#   --tone-ack <RULE>          You disagree and are sending unchanged. Grades
#                              the check `wrong`. REQUIRES --tone-reason: a
#                              reasonless ack is refused and nothing sends,
#                              because that reason IS the tuning evidence.
#   --tone-reason "<why>"      Why the nudge is wrong in this case.
#   --tone-decision-ref <REF>  The decisionRef from the 422, so the reaction
#                              joins the verdict it answers.
#
#   Example (note the ordering — flags first, topic id last):
#     ./telegram-reply.sh --tone-ack B2_FILE_PATH \
#       --tone-reason "the operator asked for the path explicitly" \
#       --tone-decision-ref DQ-1234 29723 "the message"
#
# Outbound advisory preflight (inform-only — spec outbound-jargon-filepath-gap §2.4):
#   When this send comes from an automated LLM job session (the scheduler
#   stamps INSTAR_MESSAGE_KIND=automated + INSTAR_SENDER_CLASS=llm-session
#   into the session env — the model types nothing), the script first asks
#   the server's deterministic detectors about the text. If they flag
#   something (raw file path, dev jargon, localhost link), the message is
#   NOT sent yet: the advisory prints to stdout (so the agent reads it in
#   its transcript) and the script exits 0. The agent then either fixes the
#   text and re-runs, or re-runs with --ack-advisory to send unchanged.
#   The advisory layer NEVER blocks: the ack path always delivers past it,
#   and every error path (server down, timeout, bad JSON) proceeds straight
#   to the send as if the preflight returned nothing. Script-class senders
#   (INSTAR_SENDER_CLASS=script) skip the preflight — there is no agent to
#   inform.
#
#   Every OTHER sender (including a conversational session with no stamps —
#   typically an interactive session running an autonomous job) also runs the
#   preflight, with its real message kind defaulting to "reply". The server
#   applies ONLY the TIME_CLAIM check to non-automated kinds — an
#   elapsed/remaining claim contradicting the topic's live session clock
#   (operator mandate 2026-06-12: accurate time reporting is structural, not
#   willpower). Jargon/path/link detectors never run for conversational
#   sends, and when the topic has no active time-boxed session the preflight
#   returns nothing — conversational sends remain effectively unaffected.
#   Same fail-open contract end-to-end.
#
# Port resolution (in order):
#   1. INSTAR_PORT environment variable (explicit operator override).
#   2. `port` field in .instar/config.json (the canonical agent-local truth).
#   3. Neither: the send is REFUSED before any request (no default port). A
#      guessed port historically caused cross-tenant misroutes on multi-agent
#      hosts, and would hand the token to whatever listens there.
#
# Auth:
#   Sends `Authorization: Bearer <authToken>` AND `X-Instar-AgentId: <projectName>`
#   (both read from .instar/config.json). The agent-id header lets the server
#   reject auth-bearing requests that hit the wrong agent's port BEFORE token
#   comparison — a token sent to the wrong server is structurally inert.

FORMAT=""
STDIN_BASE64=0
ACK_ADVISORY=0
TONE_ACK=""
TONE_ACK_REASON=""
TONE_COMPLIED=""
TONE_DECISION_REF=""
ANSWERS=()
OUTCOME_ID=""
REPLACE_ID=""
WITHDRAW_ID=""
CRITICAL_REASON=""

# Parse leading flags before positional args.
while [ $# -gt 0 ]; do
  case "$1" in
    --format)
      FORMAT="$2"
      shift 2
      ;;
    --format=*)
      FORMAT="${1#--format=}"
      shift
      ;;
    --stdin-base64|--base64-stdin)
      STDIN_BASE64=1
      shift
      ;;
    --answer)
      ANSWERS+=("${2:-}")
      shift; [ $# -gt 0 ] && shift
      ;;
    --outcome)
      OUTCOME_ID="${2:-none}"
      shift; [ $# -gt 0 ] && shift
      ;;
    --replace)
      REPLACE_ID="${2:-none!}"
      shift; [ $# -gt 0 ] && shift
      ;;
    --withdraw)
      WITHDRAW_ID="${2:-none!}"
      shift; [ $# -gt 0 ] && shift
      ;;
    --critical)
      CRITICAL_REASON="${2:-}"
      shift; [ $# -gt 0 ] && shift
      ;;
    --ack-advisory)
      ACK_ADVISORY=1
      shift
      ;;
    # ── Tone-gate advisory migration (2026-07-19) ────────────────────────────
    # DISTINCT from --ack-advisory above, which acknowledges the deterministic
    # PREFLIGHT. These four answer the SERVER-SIDE tone gate's 422 nudge. The
    # names are deliberately un-abbreviated so the two ack families can never be
    # confused at a callsite.
    --tone-ack)
      TONE_ACK="$2"
      shift 2
      ;;
    --tone-reason)
      TONE_ACK_REASON="$2"
      shift 2
      ;;
    --tone-complied)
      TONE_COMPLIED="$2"
      shift 2
      ;;
    --tone-decision-ref)
      TONE_DECISION_REF="$2"
      shift 2
      ;;
    --)
      shift
      break
      ;;
    -*)
      echo "Unknown flag: $1" >&2
      exit 1
      ;;
    *)
      break
      ;;
  esac
done

# The id goes into the address of the question, so only an id is accepted.
if [ -n "$OUTCOME_ID" ] && ! [[ "$OUTCOME_ID" =~ ^[0-9a-fA-F-]{16,64}$ ]]; then
  echo "--outcome needs the delivery id this script printed. Nothing was sent." >&2
  exit 1
fi

for _id in "$REPLACE_ID" "$WITHDRAW_ID"; do
  if [ -n "$_id" ] && ! [[ "$_id" =~ ^[A-Za-z0-9~:-]{1,128}$ ]]; then
    echo "--replace and --withdraw need the number of the waiting update. Nothing was sent or changed." >&2
    exit 1
  fi
done

if [ -z "$OUTCOME_ID" ] && [ -z "$WITHDRAW_ID" ]; then
TOPIC_ID="$1"
shift

if [ -z "$TOPIC_ID" ]; then
  echo "Usage: telegram-reply.sh [--format MODE] TOPIC_ID [message]" >&2
  exit 1
fi

# A flag placed AFTER the topic id was silently swallowed into the message.
#
# The parse loop above stops at the first non-flag argument (the topic id), so
# everything from there on becomes message text via `MSG="$*"` below. A
# misplaced `--tone-ack` was therefore SENT TO THE USER as visible message body
# while the override it was meant to carry never reached the server — and,
# because the flags never applied, the tone gate re-reviewed the send and its
# verdict was then misread as absurd. That is how a CORRECT check came to be
# graded `wrong` in the decision-quality data on 2026-07-26. The record is
# durable; the cause was two characters of argument order.
#
# The asymmetry is the defect: a flag-shaped token BEFORE the topic id is fatal
# ("Unknown flag", above), but after it the script was maximally permissive.
# Refuse flag-shaped tokens in both positions. This also catches a TYPO'd flag
# (`--tone-akc`), which is the realistic case and was equally silent.
#
# Deliberately strict: any `--*` argument. A message that genuinely needs such a
# token as literal text goes through stdin, which is the documented primary path
# and is unaffected by this check ($# is 0 there).
for _arg in "$@"; do
  case "$_arg" in
    --*)
      echo "Refused: '$_arg' appears AFTER the topic id." >&2
      echo "" >&2
      echo "Flags are only parsed BEFORE the topic id. Placed here it would have been" >&2
      echo "sent to the user as literal message text, and its effect silently dropped." >&2
      echo "" >&2
      echo "  Correct:  telegram-reply.sh --tone-ack RULE --tone-reason \"why\" $TOPIC_ID \"message\"" >&2
      echo "  You ran:  telegram-reply.sh $TOPIC_ID ... $_arg ..." >&2
      echo "" >&2
      echo "If '$_arg' is genuinely part of the message text, pipe the message on stdin:" >&2
      echo "  cat <<'EOF' | telegram-reply.sh $TOPIC_ID" >&2
      exit 1
      ;;
  esac
done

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

if [ "$STDIN_BASE64" = "1" ]; then
  DECODED_MSG=$(printf '%s' "$MSG" | python3 -c '
import base64, sys
raw = "".join(sys.stdin.read().split())
sys.stdout.write(base64.b64decode(raw, validate=True).decode("utf-8"))
' 2>/dev/null)
  if [ $? -ne 0 ]; then
    echo "Invalid base64 message provided to --stdin-base64" >&2
    exit 1
  fi
  MSG="$DECODED_MSG"
fi
fi

# Resolve the owning agent home before reading config or recovery state.
# Explicit launcher context wins. Otherwise, ONLY the structural .worktrees
# marker may move us upward; a general config search could cross tenant roots
# on a multi-agent host. The ordinary agent-home cwd remains unchanged.
if [ -n "${INSTAR_AGENT_HOME:-}" ]; then
  AGENT_HOME="$INSTAR_AGENT_HOME"
else
  case "$PWD" in
    */.worktrees/*) AGENT_HOME="${PWD%%/.worktrees/*}" ;;
    *) AGENT_HOME="$PWD" ;;
  esac
fi
CONFIG_PATH="$AGENT_HOME/.instar/config.json"

# Resolve config-derived values from the owning agent's config (single python3
# invocation). Env > config for port, else refused. Auth: INSTAR_AUTH_TOKEN env
# first (SessionManager injects it per spawned session; survives the
# secret-externalization refactor that moved authToken out of config.json into
# the encrypted store), legacy plaintext-config fallback with a string-type
# guard so the { "secret": true } placeholder produced by SecretMigrator
# cannot leak through as a bogus Bearer.
AUTH_TOKEN="${INSTAR_AUTH_TOKEN:-}"
AGENT_ID=""
CONFIG_PORT=""
if [ -f "$CONFIG_PATH" ]; then
  # The values come back one per line, so a value holding CR or LF would shift
  # a token fragment into a later field (the port, then curl's argv). Such a
  # config is refused: python prints nothing and exits 3, and the send stops.
  # A config that cannot be read (exit 4, or any other failure) yields no port:
  # the send then uses INSTAR_PORT (the session's own server) or is refused.
  # `messaging` is a LIST of adapters on most agents, so every nested read is
  # type-guarded: one wrong shape must never lose the port and agent id.
  CONFIG_VALUES=$(python3 -c "
import json, sys
try:
    c = json.load(open(sys.argv[1]))
except Exception:
    sys.exit(4)
if not isinstance(c, dict):
    sys.exit(4)
v = c.get('authToken', '')
v = v if isinstance(v, str) else ''
name = c.get('projectName', '')
port = c.get('port', '')
m = c.get('messaging')
m = m if isinstance(m, dict) else {}
oa = m.get('outboundAdvisory')
oa = oa if isinstance(oa, dict) else {}
t = oa.get('timeoutMs', '')
t = t if isinstance(t, (int, float)) else ''
fields = [str(x) for x in (v, name, port, t)]
if any(('\\r' in f) or ('\\n' in f) for f in fields):
    sys.exit(3)
for f in fields:
    print(f)
" "$CONFIG_PATH" 2>/dev/null)
  CONFIG_RC=$?
  if [ "$CONFIG_RC" = "3" ]; then
    echo "NOT SENT: the agent config holds a line break inside authToken, projectName, port or the advisory timeout (value not shown). Repair the config before sending." >&2
    exit 1
  fi
  CONFIG_AUTH=$(printf '%s\n' "$CONFIG_VALUES" | sed -n '1p')
  [ -z "$AUTH_TOKEN" ] && AUTH_TOKEN="$CONFIG_AUTH"
  AGENT_ID=$(printf '%s\n' "$CONFIG_VALUES" | sed -n '2p')
  CONFIG_PORT=$(printf '%s\n' "$CONFIG_VALUES" | sed -n '3p')
  CONFIG_ADVISORY_TIMEOUT_MS=$(printf '%s\n' "$CONFIG_VALUES" | sed -n '4p')
fi

# ── Current token from the vault (spec reply-vault-fallback) ──
# The session's INSTAR_AUTH_TOKEN is a copy taken when the session started, and
# config.json now holds only a placeholder. After a token rotation the copy is
# stale; on a machine whose session never got one, there is no token at all.
# The vault always holds the current value. The resolver hands it over on a
# private pipe (fd 3), so it is never in argv, on stdout/stderr or in a log.
# Sets VAULT_TOKEN and returns 0, or returns 1 with nothing printed.
resolve_vault_token() {
  VAULT_TOKEN=""
  # A credential-stripped launch (SEC-107: the feedback executor, job-result
  # triage) carries INSTAR_ORIGIN_OMITTED and a blanked INSTAR_AUTH_TOKEN on
  # purpose. It must never get the agent token back from the vault.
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
  # The vault token is sent only to this agent's own server: the port must be
  # the one in this agent home's config, and an inherited INSTAR_PORT that
  # names another port refuses the vault read.
  [ -n "$CONFIG_PORT" ] || return 1
  [ -z "$INSTAR_PORT" ] || [ "$INSTAR_PORT" = "$CONFIG_PORT" ] || return 1
  [ -n "$AGENT_HOME" ] && [ -f "$AGENT_HOME/.instar/scripts/secret-get.mjs" ] || return 1
  # The agent home must be the one this script is installed in
  # (<home>/.instar/scripts or <home>/.claude/scripts): a caller's working
  # directory or launcher value naming another checkout never picks the resolver.
  local _sd _ah
  _sd=$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd -P) || return 1
  case "$_sd" in */.instar/scripts|*/.claude/scripts) ;; *) return 1 ;; esac
  _ah=$(cd "$AGENT_HOME" 2>/dev/null && pwd -P) || return 1
  [ "${_sd%/*/scripts}" = "$_ah" ] || return 1
  command -v node >/dev/null 2>&1 || return 1
  local _vt
  _vt=$(cd "$AGENT_HOME" 2>/dev/null && node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null) || return 1
  case "$_vt" in
    ''|*$'\r'*|*$'\n'*|*' '*) return 1 ;;
  esac
  VAULT_TOKEN="$_vt"
  return 0
}
# A scoped credential (a dashboard session, a project app's key) is refused on
# its own terms; it is never swapped for the agent's full token.
is_scoped_token() {
  case "$1" in
    dst_*|pak_*|mps_*) return 0 ;;
  esac
  return 1
}
# Missing token (no env copy, config holds only the placeholder): resolve from
# the vault before the first request. No request has been made yet, so nothing
# can be sent twice.
if [ -z "$AUTH_TOKEN" ] && resolve_vault_token; then
  AUTH_TOKEN="$VAULT_TOKEN"
fi
unset VAULT_TOKEN

# Fail closed: no credentialed request ever goes to a default port. A port
# guessed when the config could not be read can belong to another agent's
# server or an unrelated listener, which would receive the message, the token
# and the origin credential.
if [ -n "$INSTAR_PORT" ]; then
  PORT="$INSTAR_PORT"
elif [ -n "$CONFIG_PORT" ]; then
  PORT="$CONFIG_PORT"
else
  echo "NOT SENT: this agent's server port is not known (no INSTAR_PORT, and no port could be read from $CONFIG_PATH). Nothing was sent; repair the config or set INSTAR_PORT." >&2
  exit 1
fi
# The port is interpolated into every credentialed URL below, so only a plain
# decimal 1-65535 is accepted, from either source.
case "$PORT" in
  [1-9]|[1-9][0-9]|[1-9][0-9][0-9]|[1-9][0-9][0-9][0-9]|[1-9][0-9][0-9][0-9][0-9]) ;;
  *) PORT="" ;;
esac
if [ -z "$PORT" ] || [ "$PORT" -gt 65535 ]; then
  echo "NOT SENT: the configured server port is not a number from 1 to 65535 (value not shown). Nothing was sent; repair the config or INSTAR_PORT." >&2
  exit 1
fi
# A config that could not be read still sends when the session's own server
# gave it INSTAR_PORT at spawn: that is the agent's home port, not a guess.
if [ -f "$CONFIG_PATH" ] && [ "${CONFIG_RC:-0}" != "0" ] && [ -n "$INSTAR_PORT" ]; then
  echo "WARN: telegram-reply.sh — config unreadable; using the session port (INSTAR_PORT)" >&2
fi

# ── Secret-safe local HTTP call: no credential and no message text in argv ──
# Every curl call in this script goes through this one function. Before it,
# the auth token, the session origin credential and the message JSON rode on
# curl's command line, where a process listing, shell tracing or a crash
# report could read them. Here:
#   - header lines go to curl on its stdin (`--header @-`), written by the
#     shell's builtin printf, so no process ever has them as an argument;
#   - the body goes on a SEPARATE descriptor (`--data-binary @<(...)`), so the
#     header reader can never consume message text, and the body bytes are
#     sent exactly as built (no newline stripping);
#   - tracing is switched off inside (the function is a subshell, so the
#     caller's own trace setting is untouched);
#   - a header value carrying CR or LF is refused (status 120, outside curl's
#     own exit codes; the value is never
#     printed), because a line break would split one header into two;
#   - the exported secrets are unset in curl's own environment;
#   - `-q` comes first, so no .curlrc can add options;
#   - a private session on Linux reaches the server only through its sandbox
#     proxy, so there `--noproxy ,` (no host) overrules the sandbox's NO_PROXY.
#     An empty value would be dropped by bash 3.2, and curl would take the
#     next option for it.
# Usage: ir_curl BODY HEADER_LINE... -- CURL_ARG...
#   BODY is the request body, or "" for a call with no body.
# Exit status: curl's own, or 120 when a header value carries CR or LF.
ir_curl() (
  { set +x; } 2>/dev/null
  set +v
  _ir_body="$1"
  shift
  _ir_headers=""
  while [ "$#" -gt 0 ] && [ "$1" != "--" ]; do
    case "$1" in
      *$'\r'*|*$'\n'*)
        echo "telegram-reply: refused a request header that contains a line break (value not shown)." >&2
        exit 120
        ;;
    esac
    _ir_headers="${_ir_headers}${1}"$'\n'
    shift
  done
  [ "${1:-}" = "--" ] && shift
  unset INSTAR_AUTH_TOKEN INSTAR_ORIGIN_TOKEN AUTH_TOKEN
  if [ -n "$_ir_body" ]; then
    printf '%s' "$_ir_headers" | curl -q ${INSTAR_MEMORY_SCOPE:+${CURL_HOME:+--noproxy ,}} --header @- --data-binary @<(printf '%s' "$_ir_body") "$@"
  else
    printf '%s' "$_ir_headers" | curl -q ${INSTAR_MEMORY_SCOPE:+${CURL_HOME:+--noproxy ,}} --header @- "$@"
  fi
)

# A surviving session can be re-enrolled after a server update without killing
# its process. Read only its own server-published tmux credential; never send a
# destination topic's credential or print the value in diagnostics.
read_origin_token() {
  [ -n "${INSTAR_SESSION_NAME:-}" ] && command -v tmux >/dev/null 2>&1 || return 0
  ORIGIN_ENV_ROW=$(tmux show-environment -t "=${INSTAR_SESSION_NAME}" INSTAR_ORIGIN_TOKEN 2>/dev/null || true)
  case "$ORIGIN_ENV_ROW" in
    INSTAR_ORIGIN_TOKEN=ior1_*) INSTAR_ORIGIN_TOKEN="${ORIGIN_ENV_ROW#INSTAR_ORIGIN_TOKEN=}" ;;
  esac
  unset ORIGIN_ENV_ROW
}

# ── What became of a reply whose connection ended? ──
# Asks by the delivery id, which the server ties to the session that sent the
# reply. Only reads. curl itself waits up to 40 s for a server that is starting.
# Status: 0 arrived, 1 not sent and safe to send again, 2 anything else.
ask_outcome() {
  read_origin_token
  ASK_HEADERS=("X-Instar-Origin-Session: ${INSTAR_ORIGIN_TOKEN:-}")
  [ -n "$AUTH_TOKEN" ] && ASK_HEADERS+=("Authorization: Bearer ${AUTH_TOKEN}")
  [ -n "$AGENT_ID" ] && ASK_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
  ir_curl "" "${ASK_HEADERS[@]}" -- -s --max-time 10 --retry 8 --retry-delay 5 --retry-max-time 40 --retry-connrefused \
    "http://localhost:${PORT}/telegram/origins/deliveries/${1}/outcome" 2>/dev/null | python3 -c 'import sys,json
raw=sys.stdin.read()
try:
    # Answers of a server that was still starting may stand before the last one.
    d=json.loads(raw[raw.rindex("{\"deliveryId\""):]); outcome=d["outcome"]
    assert d["deliveryId"]==sys.argv[1]
except Exception:
    print("NO ANSWER: the server did not say what became of this reply. Do NOT resend it."); sys.exit(2)
detail=d.get("detail") or ""
ids=", ".join(str(i) for i in d.get("messageIds") or [])
status=2
if outcome == "delivered":
    status=0; print("DELIVERED%s. Do NOT resend it." % (" (message id %s)" % ids if ids else ""))
elif d.get("safeToResend") is True:
    status=1; print("NOT SENT. It is safe to send it again.")
else:
    print("%s. Do NOT resend it." % str(outcome).replace("-", " ").upper())
if detail: print("  "+detail)
sys.exit(status)' "$1"
}
if [ -n "$OUTCOME_ID" ]; then
  ask_outcome "$OUTCOME_ID"
  exit $?
fi

# ── Take a waiting update back ── Status: 0 withdrawn, 1 too late or no such update, 2 no answer.
withdraw_waiting() {
  ASK_HEADERS=("Content-Type: application/json")
  [ -n "$AUTH_TOKEN" ] && ASK_HEADERS+=("Authorization: Bearer ${AUTH_TOKEN}")
  [ -n "$AGENT_ID" ] && ASK_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
  ir_curl "{}" "${ASK_HEADERS[@]}" -- -s --max-time 20 -X POST \
    "http://localhost:${PORT}/telegram/origins/operations/${1}/withdraw" 2>/dev/null | python3 -c 'import sys,json
try:
    d=json.load(sys.stdin); assert d["operationId"]==sys.argv[1]
except Exception:
    print("NO ANSWER: the server did not say whether the update was withdrawn. Ask again."); sys.exit(2)
if d.get("withdrawn") is True:
    print("WITHDRAWN: the update will not be sent."); sys.exit(0)
if d.get("error") == "origin-store-unavailable" or d.get("error") == "origin-runtime-unavailable":
    print("NO ANSWER: the server cannot read its message store now. Nothing was changed; ask again."); sys.exit(2)
o=d.get("outcome") or {}
print("TOO LATE: nothing was changed. "+("The update was sent." if o.get("outcome") == "delivered" else str(d.get("detail") or "")))
if o.get("detail"): print("  "+o["detail"])
sys.exit(1)' "$1"
}
if [ -n "$WITHDRAW_ID" ]; then
  withdraw_waiting "$WITHDRAW_ID"
  exit $?
fi

# ── Outbound advisory preflight (inform-only; spec outbound-jargon-filepath-gap §2.4) ──
# Validate the scheduler-stamped env values against the literal enums BEFORE
# use (an unexpected value forwards nothing — the server additionally coerces
# unknowns server-side).
MESSAGE_KIND=""
case "${INSTAR_MESSAGE_KIND:-}" in
  reply|health-alert|unknown|automated) MESSAGE_KIND="$INSTAR_MESSAGE_KIND" ;;
esac
SENDER_CLASS=""
case "${INSTAR_SENDER_CLASS:-}" in
  script|llm-session) SENDER_CLASS="$INSTAR_SENDER_CLASS" ;;
esac
# Job slug rides the metadata for server-side audit keying; charset-clamped
# here so it can never carry quotes/injection into a JSON or SQL context.
JOB_SLUG=$(printf '%s' "${INSTAR_JOB_SLUG:-}" | tr -c 'A-Za-z0-9._-' '_' | head -c 128)

ADVISORY_CODES_CSV=""
# Preflight gate: every sender EXCEPT script-class (no agent to inform).
# automated+llm-session → full detector set server-side (unchanged);
# anything else (incl. unstamped conversational sessions) → the server
# applies only the TIME_CLAIM clock check, kind defaulting to "reply".
# An older server returns no advisories for non-automated kinds — the new
# gate is a no-op against it (version-skew safe both directions).
if [ "$SENDER_CLASS" != "script" ]; then
  # Timeout: config messaging.outboundAdvisory.timeoutMs (default 2000ms),
  # converted ms→SECONDS for curl --max-time with ceil division, clamped to
  # [1, 10]. A raw `--max-time 2000` would be a ~33-minute fail-HANG and
  # `$((MS/1000))` on values <1000 would yield 0 = no timeout — both invert
  # the fail-open contract.
  ADV_MS="${CONFIG_ADVISORY_TIMEOUT_MS:-2000}"
  case "$ADV_MS" in (*[!0-9]*|'') ADV_MS=2000 ;; esac
  ADV_SECS=$(( (ADV_MS + 999) / 1000 ))
  [ "$ADV_SECS" -lt 1 ] && ADV_SECS=1
  [ "$ADV_SECS" -gt 10 ] && ADV_SECS=10

  # Preflight body via python3 (already a hard dependency of this script). If
  # python3 is unavailable the preflight is skipped entirely — fail-open.
  PREFLIGHT_BODY=$(PF_TOPIC="$TOPIC_ID" PF_SLUG="$JOB_SLUG" PF_KIND="${MESSAGE_KIND:-reply}" python3 -c '
import sys, json, os
print(json.dumps({
  "text": sys.stdin.read(),
  "messageKind": os.environ.get("PF_KIND") or "reply",
  "topicId": int(os.environ.get("PF_TOPIC") or 0),
  "jobSlug": os.environ.get("PF_SLUG", ""),
}))
' <<<"$MSG" 2>/dev/null)

  if [ -n "$PREFLIGHT_BODY" ]; then
    PREFLIGHT_HEADERS=('Content-Type: application/json')
    if [ -n "$AUTH_TOKEN" ]; then
      PREFLIGHT_HEADERS+=("Authorization: Bearer ${AUTH_TOKEN}")
    fi
    if [ -n "$AGENT_ID" ]; then
      PREFLIGHT_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
    fi
    # preflight_once sets PREFLIGHT_RESP (body only, as before), PF_RC (curl's
    # exit status) and PF_CODE (the HTTP status).
    preflight_once() {
      local _raw
      _raw=$(ir_curl "$PREFLIGHT_BODY" "${PREFLIGHT_HEADERS[@]}" -- \
        -s -w "\n%{http_code}" -X POST --max-time "$ADV_SECS" "http://localhost:${PORT}/messaging/preflight" 2>/dev/null)
      PF_RC=$?
      PF_CODE=$(printf '%s\n' "$_raw" | tail -1)
      # Only a three-digit last line is the status curl appended; without one
      # the whole output is the body, so no advisory is ever stripped.
      case "$PF_CODE" in
        [0-9][0-9][0-9]) PREFLIGHT_RESP=$(printf '%s\n' "$_raw" | sed '$d') ;;
        *) PF_CODE=""; PREFLIGHT_RESP="$_raw" ;;
      esac
    }
    preflight_once
    # Stale token on the preflight (spec reply-vault-fallback): the advisory
    # check sends nothing. Only on a completed request answered HTTP 403 with
    # the middleware's exact body "Invalid auth token" is the token refreshed
    # from the vault and the preflight run once more. The reply below then uses
    # the refreshed token, and no advisory is skipped.
    if [ "$PF_RC" -eq 0 ] && [ "$PF_CODE" = "403" ] && [ -n "$AUTH_TOKEN" ] && ! is_scoped_token "$AUTH_TOKEN" \
       && [ "$(printf '%s' "$PREFLIGHT_RESP" | python3 -c 'import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get("error","") if isinstance(d,dict) else "")
except Exception:
  print("")' 2>/dev/null)" = "Invalid auth token" ] \
       && resolve_vault_token && [ "$VAULT_TOKEN" != "$AUTH_TOKEN" ]; then
      AUTH_TOKEN="$VAULT_TOKEN"
      echo "telegram-reply: the session's auth token was refused as stale; using the current token from the vault (value not shown)." >&2
      PREFLIGHT_HEADERS=('Content-Type: application/json' "Authorization: Bearer ${AUTH_TOKEN}")
      [ -n "$AGENT_ID" ] && PREFLIGHT_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
      preflight_once
    fi
    unset PREFLIGHT_HEADERS PF_RC PF_CODE
    VAULT_TOKEN=""

    # Parse advisories — every failure mode (empty/timeout/malformed/disabled)
    # yields an empty result and the send proceeds (fail-OPEN end-to-end).
    ADVISORY_RENDERED=$(printf '%s' "$PREFLIGHT_RESP" | python3 -c '
import sys, json
try:
    resp = json.load(sys.stdin)
    advisories = resp.get("advisories") or []
except Exception:
    advisories = []
codes = ",".join(a.get("code", "") for a in advisories if isinstance(a, dict) and a.get("code"))
print(codes)
for a in advisories:
    if not isinstance(a, dict):
        continue
    print("- " + str(a.get("code", "")))
    m = a.get("match")
    if m:
        # Inert, delimited, quoted token under a fixed label — never spliced
        # into instruction-shaped prose (injection-pinned rendering).
        print("  detected: " + json.dumps(str(m)[:120]))
    g = a.get("guidance")
    if g:
        print("  guidance: " + str(g))
' 2>/dev/null)
    ADVISORY_CODES_CSV=$(printf '%s\n' "$ADVISORY_RENDERED" | sed -n '1p')
    ADVISORY_DETAIL=$(printf '%s\n' "$ADVISORY_RENDERED" | sed '1d')

    if [ -n "$ADVISORY_CODES_CSV" ] && [ "$ACK_ADVISORY" != "1" ]; then
      # Inform the sender BEFORE the user sees anything. The FIRST line is
      # machine-unmissable and literal (the E2E asserts this exact string).
      # Exit 0 is deliberate: non-zero means delivery failure and triggers
      # queue/retry semantics in callers; an advisory is neither — the message
      # was deliberately not yet sent and the next move belongs to the agent.
      echo "NOT SENT — advisory (fix and re-run, or re-run with --ack-advisory to send unchanged)"
      echo ""
      echo "The outbound advisory flagged this outbound message BEFORE delivery:"
      printf '%s\n' "$ADVISORY_DETAIL"
      echo ""
      echo "Next move (yours — the advisory layer never blocks):"
      echo "  1. FIX: revise the message and re-run this script (preferred)."
      echo "  2. SEND AS-IS: re-run with --ack-advisory to deliver unchanged (the override is audited)."
      exit 0
    fi
  fi
fi

# ── Serialized kind metadata — computed ONCE, shared by both body builders
# AND both queue writers (a queued send must carry the metadata whole so the
# sentinel redrive doesn't mis-kind it / drop an ack — spec §2.5). Every
# component is enum-validated or charset-clamped above, so this fragment is
# safe to interpolate into JSON and (parameterized) SQL contexts.
METADATA_JSON=""
if [ -n "$MESSAGE_KIND" ] || [ -n "$SENDER_CLASS" ] || [ -n "$JOB_SLUG" ] \
  || [ -n "$TONE_ACK" ] || [ -n "$TONE_COMPLIED" ] || [ "${#ANSWERS[@]}" -gt 0 ] \
  || [ -n "$REPLACE_ID" ] || [ -n "$CRITICAL_REASON" ] \
  || { [ "$ACK_ADVISORY" = "1" ] && [ "$SENDER_CLASS" != "script" ]; }; then
  META_PARTS=""
  [ -n "$MESSAGE_KIND" ] && META_PARTS="\"messageKind\":\"${MESSAGE_KIND}\""
  if [ -n "$SENDER_CLASS" ]; then
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"senderClass\":\"${SENDER_CLASS}\""
  fi
  if [ -n "$JOB_SLUG" ]; then
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"jobSlug\":\"${JOB_SLUG}\""
  fi
  # Ack annotation rides for EVERY non-script sender (not just automated):
  # an unstamped interactive session's --ack-advisory must record 'acked'
  # server-side, or its advised episodes never resolve and the escalation
  # false-fires on messages that actually delivered (second-pass concern 2).
  if [ "$ACK_ADVISORY" = "1" ] && [ "$SENDER_CLASS" != "script" ]; then
    # REQUIRED annotation (§2.4(4)) — how the server audits "acked" as the
    # single writer. Carries the overridden codes, including [] for a
    # preemptive ack on a clean message (itself a signal).
    ACK_CODES_JSON=$(printf '%s' "$ADVISORY_CODES_CSV" | tr -cd 'A-Z_,' | awk -F',' '{out=""; for(i=1;i<=NF;i++){if($i!=""){out=out (out==""?"":",") "\""$i"\""}} print "["out"]"}')
    [ -z "$ACK_CODES_JSON" ] && ACK_CODES_JSON="[]"
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"advisoryAck\":true,\"advisoryCodes\":${ACK_CODES_JSON}"
  fi
  # ── Tone-gate reaction metadata ─────────────────────────────────────────
  # Without these four the migration is inert through the only sanctioned send
  # path: the agent would be told by the 422 to override and have no way to do
  # it. Rule ids are charset-clamped; decision refs are accepted only in the
  # router correlation-id shape (`d-<uuid>` / `d-<machine>-<uuid>`, same for
  # `b-`) so production machine ids like `m_03b30f` survive byte-for-byte
  # without admitting shell- or JSON-hostile text. The reason is JSON-escaped via
  # python3 (the only field that can contain arbitrary prose).
  if [ -n "$TONE_ACK" ]; then
    TONE_ACK_CLEAN=$(printf '%s' "$TONE_ACK" | tr -cd 'A-Z0-9_' | cut -c1-64)
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"toneAdvisoryAck\":\"${TONE_ACK_CLEAN}\""
    if [ -n "$TONE_ACK_REASON" ]; then
      TONE_REASON_JSON=$(printf '%s' "$TONE_ACK_REASON" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()[:500]))' 2>/dev/null || printf '""')
      META_PARTS="${META_PARTS},\"toneAdvisoryAckReason\":${TONE_REASON_JSON}"
    fi
  fi
  if [ -n "$TONE_COMPLIED" ]; then
    TONE_COMPLIED_CLEAN=$(printf '%s' "$TONE_COMPLIED" | tr -cd 'A-Z0-9_' | cut -c1-64)
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"toneAdvisoryComplied\":\"${TONE_COMPLIED_CLEAN}\""
  fi
  if [ -n "$TONE_DECISION_REF" ]; then
    TONE_REF_CLEAN=$(printf '%s' "$TONE_DECISION_REF" | python3 -c '
import re, sys
ref = sys.stdin.read()[:129]
pat = re.compile(r"^[db]-(?:[A-Za-z0-9_]{1,64}-)?[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$")
if len(ref) <= 128 and pat.fullmatch(ref):
    sys.stdout.write(ref)
' 2>/dev/null || printf '')
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"toneAdvisoryDecisionRef\":\"${TONE_REF_CLEAN}\""
  fi
  if [ "${#ANSWERS[@]}" -gt 0 ]; then
    # The server checks them (1 to 4, short, different). What does not fit never holds the message; it goes out as text.
    ANSWERS_JSON=$(printf '%s\0' "${ANSWERS[@]}" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read().split("\0")[:-1]))' 2>/dev/null)
    if [ -n "$ANSWERS_JSON" ]; then
      [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
      META_PARTS="${META_PARTS}\"answers\":${ANSWERS_JSON}"
    fi
  fi
  if [ -n "$REPLACE_ID" ]; then
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"replaceWaiting\":\"${REPLACE_ID}\""
  fi
  if [ -n "$CRITICAL_REASON" ]; then
    CRITICAL_JSON=$(printf '%s' "$CRITICAL_REASON" | python3 -c 'import sys,json; print(json.dumps(sys.stdin.read()[:500]))' 2>/dev/null || printf '"critical"')
    [ -n "$META_PARTS" ] && META_PARTS="${META_PARTS},"
    META_PARTS="${META_PARTS}\"critical\":${CRITICAL_JSON}"
  fi
  METADATA_JSON="{${META_PARTS}}"
fi

# Build JSON body (text + optional format + optional kind metadata). A
# conversational session (no kind env) produces the identical body it
# always did.
# The message text reaches python on stdin, never as an argument.
JSON_BODY=$(printf '%s' "$MSG" | B_META="$METADATA_JSON" B_FMT="$FORMAT" python3 -c '
import sys, json, os
msg = sys.stdin.read()
fmt = os.environ.get("B_FMT", "")
body = {"text": msg}
if fmt:
    body["format"] = fmt
meta_raw = os.environ.get("B_META", "")
if meta_raw:
    try:
        body["metadata"] = json.loads(meta_raw)
    except Exception:
        pass
print(json.dumps(body))
' 2>/dev/null)

if [ -z "$JSON_BODY" ]; then
  # Fallback if python3 not available: basic escape, no format override.
  # BOTH builders must carry the kind fields, or a python-degraded agent
  # silently drops them and the incident class recurs (spec §2.1).
  ESCAPED=$(printf '%s' "$MSG" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\n/\\n/g')
  META_FIELD=""
  [ -n "$METADATA_JSON" ] && META_FIELD=",\"metadata\":${METADATA_JSON}"
  JSON_BODY="{\"text\":\"${ESCAPED}\"${META_FIELD}}"
fi

# ── delivery-id minted BEFORE the first POST (spec slack-outbound-robustness
# §2.6, round-3 C1) ──
# The id is sent as X-Instar-DeliveryId on the INITIAL send so the server
# records THIS id the moment the send lands. Every later redrive of a
# recoverable failure then reuses this exact id and is answered
# `idempotent:true` — closing the latent double-post window that minting at
# ENQUEUE time left open (the first send was permanently outside the id-ledger
# guarantee, so a redrive past the content-dedup window re-posted the message
# under an id the server had never seen). The enqueue below reuses this same
# DELIVERY_ID and ATTEMPTED_AT. A mint failure (python3 gone) degrades to
# today's headerless send — fail toward delivery, never a refused send.
DELIVERY_ID=$(python3 -c 'import uuid; print(uuid.uuid4())' 2>/dev/null)
ATTEMPTED_AT=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)

# Assemble curl args. Always include X-Instar-AgentId when we can resolve it
# from config — the server uses it to reject wrong-port requests before
# evaluating the token.
# Headers (credentials included) and the body go through ir_curl, never argv.
# send_reply_once sets RESPONSE and CURL_STATUS; it may run twice (stale-token
# retry below), always with the same DELIVERY_ID.
send_reply_once() {
REPLY_HEADERS=('Content-Type: application/json')
if [ -n "$AUTH_TOKEN" ]; then
  REPLY_HEADERS+=("Authorization: Bearer ${AUTH_TOKEN}")
fi
if [ -n "$AGENT_ID" ]; then
  REPLY_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
fi
read_origin_token
# The origin credential rides ONLY this reply call and the --outcome question;
# the preflight, the held-reply lookup and the failure event never carry it.
if [ -n "${INSTAR_ORIGIN_TOKEN:-}" ]; then
  REPLY_HEADERS+=("X-Instar-Origin-Session: ${INSTAR_ORIGIN_TOKEN}")
fi
if [ -n "$DELIVERY_ID" ]; then
  REPLY_HEADERS+=("X-Instar-DeliveryId: ${DELIVERY_ID}")
fi

# Each attempt has its own lower bound, including a retry with a fresh token.
# Use the same clock origin across both Python processes. On macOS before
# Python 3.10, monotonic_ns() has a process-specific origin.
TRY_START=$(python3 -c 'import time; print(time.time_ns(), time.clock_gettime_ns(time.CLOCK_MONOTONIC))' 2>/dev/null)
RESPONSE=$(ir_curl "$JSON_BODY" "${REPLY_HEADERS[@]}" -- \
  -s -w "\n%{http_code}|%{time_connect}|%{time_total}|%{remote_ip}|%{remote_port}" -X POST --connect-timeout 3 --max-time 125 \
  "http://localhost:${PORT}/telegram/reply/${TOPIC_ID}")
CURL_STATUS=$?
# Leave the existing body and HTTP status contract intact, including for older curl wrappers.
TRANSFER=${RESPONSE##*$'\n'}
case "$TRANSFER" in
  ???\|*) RESPONSE=${RESPONSE%"$TRANSFER"}${TRANSFER%%|*} ;;
esac
unset REPLY_HEADERS
}
send_reply_once

# Stale token (spec reply-vault-fallback): retry ONCE with the vault value,
# only on the auth middleware's exact refusal of an unknown token — HTTP 403
# with error "Invalid auth token". That refusal happens before any route
# handler runs, so the first attempt sent nothing and a retry cannot deliver
# twice. Every other outcome (a transport failure, a timeout, any other 401 or
# 403, a 5xx, an unreadable body) is left exactly as before. A scoped
# credential is never widened. The retry reuses the same DELIVERY_ID.
if [ "$CURL_STATUS" -eq 0 ] && [ -n "$AUTH_TOKEN" ] && ! is_scoped_token "$AUTH_TOKEN"; then
  _FIRST_CODE=$(printf '%s\n' "$RESPONSE" | tail -1)
  if [ "$_FIRST_CODE" = "403" ]; then
    _FIRST_ERROR=$(printf '%s\n' "$RESPONSE" | sed '$d' | python3 -c 'import sys,json
try:
  d=json.load(sys.stdin)
  print(d.get("error","") if isinstance(d,dict) else "")
except Exception:
  print("")' 2>/dev/null)
    if [ "$_FIRST_ERROR" = "Invalid auth token" ] && resolve_vault_token && [ "$VAULT_TOKEN" != "$AUTH_TOKEN" ]; then
      AUTH_TOKEN="$VAULT_TOKEN"
      echo "telegram-reply: the session's auth token was refused as stale; retrying once with the current token from the vault (value not shown)." >&2
      send_reply_once
    fi
    unset _FIRST_ERROR
  fi
  unset _FIRST_CODE
fi
unset VAULT_TOKEN

# A transport failure after request start is inherently ambiguous: the server
# may still finish its tone review or Telegram send after our bounded client
# window closes. Always render a terminal outcome so a yielded/reattached tool
# call cannot complete silently, and never auto-enqueue/retry an unknown send.
# Status 120 is ir_curl's own refusal before any request started: a header
# value (a credential or id) carried a line break. Nothing reached the server,
# so this is a definite not-sent, never an ambiguous one.
if [ "$CURL_STATUS" -eq 120 ]; then
  echo "NOT SENT: a request header contained a line break (a malformed credential or id), so nothing reached the server." >&2
  echo "  Repair the credential before sending again; the value is not shown here." >&2
  exit 1
fi
# A cut is safe to queue only if the temporary, non-sending listener held
# the port for the entire connection setup. Never repeat the POST to find out.
cut_during_beacon() (
  [ -n "$DELIVERY_ID" ] && [ -n "$TRY_START" ] && [ "$RESPONSE" = $'\n000' ] || return 1
  unset INSTAR_AUTH_TOKEN INSTAR_ORIGIN_TOKEN AUTH_TOKEN
  python3 - "$TRY_START" "$TRANSFER" "$PORT" 2>/dev/null <<'BOOT_WINDOW'
import time
end, steady = time.time_ns(), time.clock_gettime_ns(time.CLOCK_MONOTONIC)
import datetime, http.client, json, re, sys

def require(ok):
    if not ok:
        sys.exit(1)

def utc_ms(value):
    dt = datetime.datetime.strptime(value, "%Y-%m-%dT%H:%M:%S.%fZ")
    require(dt.isoformat(timespec="milliseconds") + "Z" == value)
    return round(dt.replace(tzinfo=datetime.timezone.utc).timestamp() * 1000)

start, tick = map(int, sys.argv[1].split())
code, connected, total, ip, port = sys.argv[2].split("|")
require(code == "000" and ip in ("127.0.0.1", "::1") and port == sys.argv[3])
require(all(re.fullmatch(r"[0-9]+\.[0-9]{6}", x) for x in (connected, total)))
connect_ns, total_ns = (int(x.replace(".", "")) * 1000 for x in (connected, total))
require(0 < connect_ns <= total_ns <= end - start)
require(abs((end - start) - (steady - tick)) < 1000000)
# The clock was read AFTER curl returned. Subtract only the measured time
# after connect, rounding outwards. Scheduling delays can only narrow proof.
latest = (end - (total_ns - connect_ns) + 1000) // 1000000
first = start // 1000000
deadline = time.monotonic() + 20
seen = None
for pause in (0, 1, 2, 3, 4, 4, 4):
    remaining = deadline - time.monotonic()
    if remaining <= pause:
        break
    time.sleep(pause)
    conn = http.client.HTTPConnection(ip, int(port), timeout=min(2, deadline - time.monotonic()))
    try:
        conn.request("GET", "/health")
        response = conn.getresponse()
        boot = json.loads(response.read(1048576))["bootReadiness"]
    except (OSError, http.client.HTTPException):
        # The temporary listener has gone away. Only this read may be repeated.
        continue
    finally:
        conn.close()
    require(time.monotonic() <= deadline)
    window = boot["earlyListen"]
    require(window["host"] in (ip, "0.0.0.0" if ip == "127.0.0.1" else "::"))
    opened = utc_ms(window["at"])
    require(opened < first and (seen is None or seen == opened))
    seen = opened
    if response.status == 503 and boot["state"] == "starting":
        continue
    require(response.status == 200 and boot["state"] == "ready")
    closed = utc_ms(window["closedAt"])
    ready = utc_ms(boot["readyAt"])
    require(first <= latest < closed <= ready <= time.time_ns() // 1000000)
    sys.exit(0)
sys.exit(1)
BOOT_WINDOW
)
# Status 6 (name not found) and 7 (connection refused) end before a request can
# start: nothing reached the server. The reply takes the queue path below as
# HTTP 000, under its own delivery id, and its row records zero attempts.
SEND_ATTEMPTS=1
case "$CURL_STATUS" in
  52|56)
    if cut_during_beacon; then SEND_ATTEMPTS=0; CURL_STATUS=0; RESPONSE=$'\n000'; fi ;;
  6|7) SEND_ATTEMPTS=0; CURL_STATUS=0; RESPONSE=$'\n000' ;;
esac
if [ "$CURL_STATUS" -ne 0 ]; then
  # Ask at once instead of leaving it to the session; only a definite answer replaces the warning below.
  read_origin_token # without a credential the server refuses the question
  if [ -n "$DELIVERY_ID" ] && [ -n "${INSTAR_ORIGIN_TOKEN:-}" ]; then
    ASKED=$(ask_outcome "$DELIVERY_ID"); ASKED_STATUS=$?
    if [ "$ASKED_STATUS" -lt 2 ]; then echo "$ASKED"; exit "$ASKED_STATUS"; fi
  fi
  echo "AMBIGUOUS: Telegram relay transport ended without an HTTP outcome (curl ${CURL_STATUS})." >&2
  echo "  The message MAY still be delivered. Do NOT retry blindly or create a replacement send." >&2
  echo "  Keep the delivery id and inspect the authoritative receipt/outbox state; hold while the outcome is unknown." >&2
  echo "  Absence from the conversation is not proof of non-delivery." >&2
  [ -n "$DELIVERY_ID" ] && echo "  Delivery id: ${DELIVERY_ID}" >&2
  [ -n "$DELIVERY_ID" ] && echo "  In three minutes, ask what became of it (sends nothing): $0 --outcome ${DELIVERY_ID}" >&2
  echo "AMBIGUOUS: no HTTP outcome — hold pending authoritative receipt/outbox resolution"
  exit 0
fi

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
  if printf '%s' "$BODY" | python3 -c 'import sys,json; raise SystemExit(0 if json.load(sys.stdin).get("suppressedDuplicate") is True else 1)' 2>/dev/null; then
    SUPPRESSED_DELIVERY_ID=$(printf '%s' "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("deliveryId", ""))' 2>/dev/null || echo "")
    DELIVERY_ID_DETAIL=""
    [ -n "$SUPPRESSED_DELIVERY_ID" ] && DELIVERY_ID_DETAIL="; delivery id $SUPPRESSED_DELIVERY_ID"
    echo "NOT SENT — suppressed duplicate for topic $TOPIC_ID${DELIVERY_ID_DETAIL}; an identical message was already delivered to that topic recently"
    exit 1
  fi
  # Quiet by default: the server accepted an automated report, put it in the notification feed
  # and delivered nothing. Exit 0, because sending it again would only file it again.
  if printf '%s' "$BODY" | python3 -c 'import sys,json; raise SystemExit(0 if json.load(sys.stdin).get("recorded") is True else 1)' 2>/dev/null; then
    echo "FILED, NOT DELIVERED — topic $TOPIC_ID did not get this report. Quiet by default keeps automated reports in the notification feed. Report it as filed, and do not resend."
    exit 0
  fi
  # The message id and its link (when this chat has message links), so a later reminder can
  # link this message. The line still starts "Sent N chars to topic T" for existing parsers.
  SENT_DETAIL=$(printf '%s' "$BODY" | python3 -c 'import sys,json,re
try:
    d=json.load(sys.stdin)
except Exception:
    d={}
mid=d.get("messageId"); link=d.get("messageLink"); out=""
if isinstance(mid,(int,str)) and str(mid).isdigit(): out+=" (message %s)" % mid
if isinstance(link,str) and re.match(r"^https://[!-~]+$", link): out+=" link: "+link
ans=d.get("answers"); why=d.get("answersNote")
if ans==[] and isinstance(why,str): ans=None; out+="\nNo answer buttons: "+why+". The message was sent as text; do not send it again."
if isinstance(ans,list): out+="\nAnswer buttons: "+" | ".join(str(a) for a in ans) if ans else "\nNo answer buttons: this message asks something, but its section names no clear answers. It was sent; do not send it again. That is right when the owner needs own words. Otherwise, next time ask one question per message and end it with: Reply \"yes\" or \"no\". Or name the answers: --answer \"Yes\" --answer \"No\"."
print(out)' 2>/dev/null || echo "")
  echo "Sent $(echo "$MSG" | wc -c | tr -d ' ') chars to topic $TOPIC_ID${SENT_DETAIL}"
elif [ "$HTTP_CODE" = "408" ]; then
  # Request timeout on the server side — the outbound path (tone gate + Telegram API)
  # exceeded the route's budget. The actual send may have completed anyway, because
  # the handler's async work continues after the middleware fires 408. Treating this
  # as a hard failure (exit 1) causes the agent to regenerate and retry, which
  # double-sends the message. Instead report the outcome as AMBIGUOUS and exit 0 —
  # the agent must preserve the delivery identity and hold for receipt/outbox
  # resolution. A missing message in the conversation is not non-delivery proof.
  echo "AMBIGUOUS (HTTP 408): server timed out; the message MAY have been delivered." >&2
  echo "  Do NOT retry blindly or create a replacement send." >&2
  echo "  Keep the delivery id and inspect the authoritative receipt/outbox state; hold while the outcome is unknown." >&2
  echo "  Absence from the conversation is not proof of non-delivery." >&2
  [ -n "$DELIVERY_ID" ] && echo "  Delivery id: ${DELIVERY_ID}" >&2
  [ -n "$DELIVERY_ID" ] && echo "  In three minutes, ask what became of it (sends nothing): $0 --outcome ${DELIVERY_ID}" >&2
  echo "AMBIGUOUS (HTTP 408): outcome unknown — hold pending authoritative receipt/outbox resolution"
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
  # The 422 class is no longer one thing. Branch on `error` so a NUDGE reads as
  # a nudge and the unoverridable wall reads as a wall — before the advisory
  # migration this branch printed "BLOCKED" for every 422, which would have made
  # the migration invisible through the only sanctioned send path.
  # `blockedBy` is the machine code for the deterministic guards (whose `error`
  # field carries the human sentence); the tone-gate classes put their code in
  # `error`. Prefer `blockedBy` so both shapes classify correctly.
  ERR_KIND=$(echo "$BODY" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("blockedBy") or d.get("error",""))' 2>/dev/null || echo "")
  ISSUE=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("issue","unknown"))' 2>/dev/null || echo "unknown")
  SUGGESTION=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("suggestion",""))' 2>/dev/null || echo "")
  TONE_RULE=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("rule",""))' 2>/dev/null || echo "")
  TONE_REF=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("decisionRef",""))' 2>/dev/null || echo "")
  HOW_TO=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("howToProceed",""))' 2>/dev/null || echo "")

  if [ "$ERR_KIND" = "credential-exposure-guard" ]; then
    # The one outbound check with NO override. Print the server's own message —
    # it names the credential CLASS and the remedy, and never the value.
    GUARD_MSG=$(echo "$BODY" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("error",""))' 2>/dev/null || echo "")
    echo "BLOCKED — live credential exposure. This one cannot be overridden." >&2
    [ -n "$GUARD_MSG" ] && echo "  $GUARD_MSG" >&2
    echo "  Remove the value, refer to the secret by NAME, and use Secret Drop if the recipient needs it." >&2
    exit 1
  elif [ "$ERR_KIND" = "tone-gate-advisory" ]; then
    echo "ADVISORY — not sent yet, and the decision is YOURS (this is a nudge, not a wall)." >&2
    echo "  Rule: ${TONE_RULE:-unknown}" >&2
    echo "  Issue: $ISSUE" >&2
    [ -n "$SUGGESTION" ] && echo "  Suggestion: $SUGGESTION" >&2
    [ -n "$TONE_REF" ] && echo "  decisionRef: $TONE_REF" >&2
    echo "  AGREE  → revise, then re-run with: --tone-complied ${TONE_RULE:-RULE}${TONE_REF:+ --tone-decision-ref $TONE_REF}" >&2
    echo "  DISAGREE → re-run unchanged with: --tone-ack ${TONE_RULE:-RULE} --tone-reason \"why the nudge is wrong here\"${TONE_REF:+ --tone-decision-ref $TONE_REF}" >&2
    [ -n "$HOW_TO" ] && echo "  $HOW_TO" >&2
    # exit 1 (not 0): the message genuinely did NOT send, and a caller that
    # treats 0 as delivered would drop it silently. The wording above is what
    # tells the agent this is its call — not the exit code.
    exit 1
  elif [ "$ERR_KIND" = "tone-gate-advisory-reason-required" ]; then
    echo "NOT SENT — an override needs a reason (it is the evidence that grades this check)." >&2
    echo "  Re-run with: --tone-ack ${TONE_RULE:-RULE} --tone-reason \"why the nudge is wrong here\"" >&2
    [ -n "$HOW_TO" ] && echo "  $HOW_TO" >&2
    exit 1
  fi

  echo "BLOCKED by tone gate — message not sent to user." >&2
  echo "  Issue: $ISSUE" >&2
  if [ -n "$SUGGESTION" ]; then
    echo "  Suggestion: $SUGGESTION" >&2
  fi
  echo "  Revise the message (remove CLI commands, file paths, config syntax, API endpoints) and retry." >&2
  exit 1
elif [ "$HTTP_CODE" = "409" ] && printf '%s' "$BODY" | python3 -c 'import sys,json; raise SystemExit(0 if json.load(sys.stdin).get("error") == "telegram-origin-held" else 1)' 2>/dev/null; then
  # A held reply is never a plain failure: the server keeps the original
  # message, and an outcome of accepted-unrecorded / outcome-unknown means it
  # may ALREADY be in the chat. Printing "Failed" here made sessions resend and
  # the user got duplicates (Echo Bugs topic 10000000967). Ask the server once,
  # by operation id, and say plainly what is known.
  HELD_FIELDS=$(printf '%s' "$BODY" | python3 -c 'import sys,json
d=json.load(sys.stdin)
print(d.get("operationId") or "")
print(d.get("outcome") or "")
print(d.get("reason") or "")
print(d.get("messageId") or "")
print(d.get("custody") or "")
import datetime
at=d.get("goesOutAt")
print(datetime.datetime.fromisoformat(at.replace("Z","+00:00")).astimezone().strftime("%H:%M") if at else "")' 2>/dev/null)
  HELD_OP=$(printf '%s\n' "$HELD_FIELDS" | sed -n '1p')
  HELD_CUSTODY=$(printf '%s\n' "$HELD_FIELDS" | sed -n '5p')
  HELD_OUTCOME=$(printf '%s\n' "$HELD_FIELDS" | sed -n '2p')
  HELD_REASON=$(printf '%s\n' "$HELD_FIELDS" | sed -n '3p')
  HELD_MSG_ID=$(printf '%s\n' "$HELD_FIELDS" | sed -n '4p')
  HELD_GOES_OUT=$(printf '%s\n' "$HELD_FIELDS" | sed -n '6p')
  if [ -n "$HELD_GOES_OUT" ]; then
    # Nobody asked for this message, so it rests before it goes out. No failure and nothing to repeat.
    echo "WAITS: goes out by itself at ${HELD_GOES_OUT}. Do not send it again. (number ${HELD_OP})"
    echo "  Until then you can put a new text in its place: $0 --replace ${HELD_OP} ${TOPIC_ID}"
    echo "  or take it back: $0 --withdraw ${HELD_OP}"
    exit 0
  fi
  if [ "$HELD_REASON" = "resting-closed" ]; then
    echo "TOO LATE: the update ${HELD_OP} no longer waits, so it was not replaced and this text was NOT sent." >&2
    echo "  If this text still says something new, send it as a message of its own (without --replace)." >&2
    exit 1
  fi
  CHECK_URL=""
  [ -n "$HELD_OP" ] && CHECK_URL="http://localhost:${PORT}/telegram/origins/operations/${HELD_OP}/outcome"
  VERDICT=""
  VERDICT_DETAIL=""
  if [ -n "$CHECK_URL" ] && [ -n "$AUTH_TOKEN" ]; then
    CHECK_HEADERS=("Authorization: Bearer ${AUTH_TOKEN}")
    [ -n "$AGENT_ID" ] && CHECK_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
    CHECK_BODY=$(ir_curl "" "${CHECK_HEADERS[@]}" -- -s --max-time 5 "$CHECK_URL" 2>/dev/null || echo "")
    unset CHECK_HEADERS
    VERDICT_FIELDS=$(printf '%s' "$CHECK_BODY" | python3 -c 'import sys,json
d=json.load(sys.stdin)
print(d.get("outcome") or "")
print(d.get("detail") or "")
ids=d.get("messageIds") or []
print(",".join(str(i) for i in ids))
print("yes" if d.get("safeToResend") is True else "no")' 2>/dev/null)
    VERDICT=$(printf '%s\n' "$VERDICT_FIELDS" | sed -n '1p')
    VERDICT_DETAIL=$(printf '%s\n' "$VERDICT_FIELDS" | sed -n '2p')
    VERDICT_IDS=$(printf '%s\n' "$VERDICT_FIELDS" | sed -n '3p')
    VERDICT_SAFE=$(printf '%s\n' "$VERDICT_FIELDS" | sed -n '4p')
    # Only `safeToResend: true` permits a resend. A not-delivered reply that
    # was ended on purpose (safeToResend false) must never be sent again.
    [ "$VERDICT" = "not-delivered" ] && [ "$VERDICT_SAFE" != "yes" ] && VERDICT="ended-on-purpose"
    [ -z "$HELD_MSG_ID" ] && HELD_MSG_ID="$VERDICT_IDS"
  fi
  [ -z "$VERDICT" ] && [ "$HELD_OUTCOME" = "accepted-unrecorded" ] && VERDICT="delivered"
  # No lookup answer, but Telegram definitely refused this attempt: it did not
  # arrive. The server may still retry it (e.g. after a rate limit), so this is
  # not a licence to resend either.
  [ -z "$VERDICT" ] && [ "$HELD_OUTCOME" = "known-failed" ] && VERDICT="refused-attempt"
  # No copy-paste command here: the old hint put the token variable on a curl
  # command line, which is the exposure this script now avoids.
  CHECK_LINE="  Check again: ask the agent server for ${CHECK_URL:-<no operation id returned>} (an authenticated GET; the token goes in a header read from stdin or a file, never on a command line)."
  case "$VERDICT" in
    delivered|partially-delivered)
      echo "DELIVERED — Telegram accepted this message${HELD_MSG_ID:+ (message id ${HELD_MSG_ID})}. Do NOT resend it." >&2
      [ "$VERDICT" = "partially-delivered" ] && echo "  Only part of it reached Telegram. Check before sending the rest yourself." >&2
      [ "$HELD_REASON" = "receipt-persistence-unavailable" ] && echo "  (The server could not save its delivery receipt; the receipt was kept in a fallback record.)" >&2
      [ -n "$VERDICT_DETAIL" ] && echo "  $VERDICT_DETAIL" >&2
      echo "Delivered to topic $TOPIC_ID${HELD_MSG_ID:+ (message id ${HELD_MSG_ID})}; receipt not fully recorded — do not resend"
      exit 0
      ;;
    not-delivered)
      echo "NOT SENT — this message never reached Telegram and the server will not retry it (operation ${HELD_OP:-unknown})." >&2
      [ -n "$VERDICT_DETAIL" ] && echo "  $VERDICT_DETAIL" >&2
      echo "  It is safe to send it again." >&2
      exit 1
      ;;
    ended-on-purpose)
      echo "NOT SENT — this message was ended on purpose and will not be sent (operation ${HELD_OP:-unknown}). Do NOT resend it." >&2
      [ -n "$VERDICT_DETAIL" ] && echo "  $VERDICT_DETAIL" >&2
      exit 1
      ;;
    refused-attempt)
      echo "NOT DELIVERED — Telegram refused this attempt (${HELD_REASON:-unknown}, operation ${HELD_OP:-unknown})." >&2
      echo "  The server may still retry it, so check before sending it again." >&2
      echo "$CHECK_LINE" >&2
      exit 1
      ;;
    pending)
      echo "HELD — not delivered yet. The server kept the original message and will deliver it itself. Do NOT resend it." >&2
      [ "$HELD_CUSTODY" = "this-machine-only" ] && echo "  Kept on this machine only until the sending machine is reachable; if this machine goes down first, the reply is lost." >&2
      [ -n "$VERDICT_DETAIL" ] && echo "  $VERDICT_DETAIL" >&2
      echo "  Reason: ${HELD_REASON:-unknown} (operation ${HELD_OP:-unknown})" >&2
      echo "$CHECK_LINE" >&2
      exit 1
      ;;
    *)
      echo "MAY ALREADY BE DELIVERED — the server could not confirm whether this message reached the chat. Do NOT resend it." >&2
      echo "  Reason: ${HELD_REASON:-unknown}; outcome: ${HELD_OUTCOME:-unknown} (operation ${HELD_OP:-unknown})" >&2
      [ -n "$VERDICT_DETAIL" ] && echo "  $VERDICT_DETAIL" >&2
      echo "  Absence from the conversation is not proof of non-delivery." >&2
      echo "$CHECK_LINE" >&2
      echo "  Resend only if that check answers \"safeToResend\": true." >&2
      echo "AMBIGUOUS (HTTP 409 held): outcome unknown — do not resend; check the operation outcome"
      exit 0
      ;;
  esac
else
  # Recoverable-class detection (spec § Layer 2b).
  #
  # The classification table below is the entire decision matrix. Codes
  # marked recoverable get enqueued in the per-agent SQLite queue and a
  # best-effort POST /events/delivery-failed is sent so the in-process
  # Layer 3 sentinel can react in <1s. Anything not in the recoverable
  # set is terminal (default-deny on unknown 403s, per spec round-2
  # resolution).
  #
  # Recoverable:
  #   - 5xx, conn-refused (HTTP_CODE=000), DNS failure (also 000)
  #   - 403 with structured `agent_id_mismatch`
  #   - 403 with structured `rate_limited` (sentinel honors Retry-After)
  #   - 409 with structured `delivery-in-flight` (R8-M1 Arm C — the reservation
  #     race; NON-LOSING, redriven under the same pre-minted id)
  # NOT recoverable here (already handled above or terminal):
  #   - 200 (success), 408 (ambiguous), 422 (tone gate)
  #   - 400, 403/revoked, 403 unstructured, 409 unstructured
  RECOVERABLE=0
  if [ "$HTTP_CODE" = "000" ] || \
     ( [ "$HTTP_CODE" -ge 500 ] 2>/dev/null && [ "$HTTP_CODE" -le 599 ] 2>/dev/null ); then
    RECOVERABLE=1
  elif [ "$HTTP_CODE" = "409" ]; then
    # 409 delivery-in-flight (spec R8-M1 Arm C): the server's §2.4 single-flight
    # reservation saw a concurrent POST for THIS delivery-id still in flight.
    # This is NON-LOSING, never terminal — enqueue under the SAME pre-minted id
    # so the sentinel redrives; by then the first call has resolved (recorded →
    # idempotent, or failed → retryable). recovery-policy classifies structured
    # 409 delivery-in-flight as retry (Arm A). An UNSTRUCTURED 409 is terminal
    # (default-deny) exactly like an unstructured 4xx.
    IN_FLIGHT_CODE=$(echo "$BODY" | python3 -c 'import sys,json
try:
  print(json.load(sys.stdin).get("error",""))
except Exception:
  print("")' 2>/dev/null)
    if [ "$IN_FLIGHT_CODE" = "delivery-in-flight" ]; then
      RECOVERABLE=1
    else
      RECOVERABLE=0
    fi
  elif [ "$HTTP_CODE" = "403" ]; then
    # Inspect the structured error code in the body. Unstructured 403 is
    # default-deny per spec § 2b.
    ERROR_CODE=$(echo "$BODY" | python3 -c 'import sys,json
try:
  print(json.load(sys.stdin).get("error",""))
except Exception:
  print("")' 2>/dev/null)
    case "$ERROR_CODE" in
      agent_id_mismatch|rate_limited)
        RECOVERABLE=1
        ;;
      *)
        RECOVERABLE=0
        ;;
    esac
  fi

  if [ "$RECOVERABLE" = "1" ]; then
    # Enqueue (spec § Layer 2b). Path: <stateDir>/state/pending-relay.<agentId>.sqlite
    # Mode 0600 enforced by the Node-side store; the CLI inherits umask, so
    # we explicitly chmod after first create as well.
    # Sanitize agent-id for filename (mirrors src/messaging/pending-relay-store.ts).
    SAFE_AGENT_ID=$(printf '%s' "${AGENT_ID:-unknown}" | tr -c 'A-Za-z0-9._-' '_')
    if [ "$SAFE_AGENT_ID" = "unknown" ]; then
      echo "Failed (HTTP $HTTP_CODE): $BODY" >&2
      echo "  (also: agent id is unknown; refusing to create an undrainable pending-relay.unknown.sqlite store)" >&2
      exit 1
    fi
    QUEUE_DIR="$AGENT_HOME/.instar/state"
    mkdir -p "$QUEUE_DIR" 2>/dev/null
    QUEUE_DB="${QUEUE_DIR}/pending-relay.${SAFE_AGENT_ID}.sqlite"

    # delivery_id — the id was minted BEFORE the initial POST and sent on it
    # (spec §2.6 round-3 C1); the enqueue reuses that exact id so a redrive of
    # THIS row is answered idempotent:true by the server that already recorded
    # it. If the pre-POST mint failed (python3 unavailable), the initial send
    # went out headerless — the server never recorded an id, so there is
    # nothing to make the redrive idempotent; skip the enqueue with the loud
    # note (fail toward loudness, exactly today's degraded behavior).
    if [ -z "$DELIVERY_ID" ]; then
      echo "Failed (HTTP $HTTP_CODE): $BODY" >&2
      echo "  (also: no delivery_id was minted pre-POST; queue write skipped)" >&2
      exit 1
    fi

    # text_hash — SHA-256 of the raw text. Whitespace normalization is the
    # job of higher layers; for dedup-window we just need byte-stable hashing.
    TEXT_HASH=$(printf '%s' "$MSG" | shasum -a 256 2>/dev/null | awk '{print $1}')
    if [ -z "$TEXT_HASH" ]; then
      TEXT_HASH=$(printf '%s' "$MSG" | python3 -c 'import sys,hashlib; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())' 2>/dev/null)
    fi

    # 32KB text cap (spec § 2b step 3).
    MSG_BYTES=$(printf '%s' "$MSG" | wc -c | tr -d ' ')
    TRUNCATED=0
    QUEUE_TEXT="$MSG"
    if [ "$MSG_BYTES" -gt 32768 ] 2>/dev/null; then
      QUEUE_TEXT=$(printf '%s' "$MSG" | head -c 32768)
      TRUNCATED=1
    fi

    # ATTEMPTED_AT was stamped at the PRE-POST mint (spec §2.6 round-5 m3): the
    # 25h-ledger > 24h-row-TTL margin holds only if both clocks anchor at the
    # send, so the enqueue reuses the mint-time stamp rather than re-stamping
    # `now` (which a wedged/slept script would push arbitrarily late).
    NOW_EPOCH=$(date -u +%s)

    # origin_session_digest — SHA-256 of this session's origin credential (never
    # the credential itself). A reply queued while the server boots would
    # otherwise recover as "unknown machine/harness/model"; the server matches
    # this digest to the live session that held the credential and labels the
    # recovered send with it. Empty when no credential is present.
    ORIGIN_DIGEST=""
    if [ -n "${INSTAR_ORIGIN_TOKEN:-}" ]; then
      ORIGIN_DIGEST=$(printf '%s' "$INSTAR_ORIGIN_TOKEN" | shasum -a 256 2>/dev/null | awk '{print $1}')
      [ -n "$ORIGIN_DIGEST" ] || ORIGIN_DIGEST=$(printf '%s' "$INSTAR_ORIGIN_TOKEN" | sha256sum 2>/dev/null | awk '{print $1}')
      [ -n "$ORIGIN_DIGEST" ] || ORIGIN_DIGEST=$(printf '%s' "$INSTAR_ORIGIN_TOKEN" | python3 -c 'import sys,hashlib; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())' 2>/dev/null)
      printf '%s' "$ORIGIN_DIGEST" | grep -Eq '^[0-9a-f]{64}$' || ORIGIN_DIGEST=""
    fi

    # Run the queue write through python3's stdlib sqlite3 module — it
    # owns schema creation, the 5s dedup window, parameterized inserts,
    # and 0600-mode enforcement. python3 is already a hard dependency
    # of this script (see config-parsing block above) and Python's
    # stdlib sqlite3 module is universally available — more so than
    # the `sqlite3` CLI binary or a node module that requires resolution
    # against an installed `instar` package's node_modules. The DB file
    # produced is byte-identical to one produced by `better-sqlite3`
    # (same SQLite engine on disk).
    #
    # We pass values via environment variables; the message text comes
    # via stdin so it's never escaped through a shell layer.
    # Env vars must be set on `python3` (the consumer of stdin), not on
    # `printf` — in `VAR=x cmd1 | cmd2`, VAR is exported only to cmd1.
    printf '%s' "$QUEUE_TEXT" | \
      Q_DELIVERY_ID="$DELIVERY_ID" \
      Q_TOPIC_ID="$TOPIC_ID" \
      Q_TEXT_HASH="$TEXT_HASH" \
      Q_FORMAT="$FORMAT" \
      Q_HTTP_CODE="$HTTP_CODE" \
      Q_ATTEMPTS="$SEND_ATTEMPTS" \
      Q_ERROR_BODY="$BODY" \
      Q_PORT="$PORT" \
      Q_ATTEMPTED_AT="$ATTEMPTED_AT" \
      Q_TRUNCATED="$TRUNCATED" \
      Q_METADATA="$METADATA_JSON" \
      Q_ORIGIN_DIGEST="$ORIGIN_DIGEST" \
      Q_DB_PATH="$QUEUE_DB" \
      python3 -c '
import os, sqlite3, sys, json, datetime
try:
    db_path = os.environ["Q_DB_PATH"]
    text = sys.stdin.buffer.read()
    conn = sqlite3.connect(db_path, timeout=5.0)
    try:
        os.chmod(db_path, 0o600)
    except OSError:
        pass
    # Drain pragma result rows so they do not leak to stdout. Stdout is
    # used to communicate the delivery_id back to the calling shell.
    conn.execute("PRAGMA journal_mode = WAL").fetchall()
    conn.execute("PRAGMA synchronous = NORMAL").fetchall()
    conn.execute("PRAGMA busy_timeout = 5000").fetchall()
    conn.execute("""CREATE TABLE IF NOT EXISTS entries (
      delivery_id TEXT PRIMARY KEY,
      topic_id INTEGER NOT NULL,
      text_hash TEXT NOT NULL,
      text BLOB NOT NULL,
      format TEXT,
      http_code INTEGER,
      error_body TEXT,
      attempted_port INTEGER,
      attempted_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 1,
      next_attempt_at TEXT,
      state TEXT NOT NULL,
      claimed_by TEXT,
      status_history TEXT NOT NULL DEFAULT "[]",
      truncated INTEGER NOT NULL DEFAULT 0,
      message_metadata TEXT
    )""")
    # Idempotent column add for older schemas.
    try:
        conn.execute("ALTER TABLE entries ADD COLUMN truncated INTEGER NOT NULL DEFAULT 0")
    except sqlite3.OperationalError as e:
        if "duplicate column name" not in str(e):
            raise
    # message_metadata (kind/senderClass/advisoryAck) — the redrive must carry
    # the metadata whole (spec outbound-jargon-filepath-gap §2.5). Idempotent.
    try:
        conn.execute("ALTER TABLE entries ADD COLUMN message_metadata TEXT")
    except sqlite3.OperationalError as e:
        if "duplicate column name" not in str(e):
            raise
    # origin_session_digest — lets recovery label the send with its session.
    try:
        conn.execute("ALTER TABLE entries ADD COLUMN origin_session_digest TEXT")
    except sqlite3.OperationalError as e:
        if "duplicate column name" not in str(e):
            raise
    conn.execute("CREATE INDEX IF NOT EXISTS idx_state_next ON entries(state, next_attempt_at)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_text_hash_topic ON entries(text_hash, topic_id)")
    # 5s dedup window (spec § 2b step 2).
    cutoff = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=5)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    cur = conn.execute(
        "SELECT delivery_id FROM entries WHERE topic_id=? AND text_hash=? AND attempted_at>=? ORDER BY attempted_at DESC LIMIT 1",
        (int(os.environ["Q_TOPIC_ID"]), os.environ["Q_TEXT_HASH"], cutoff),
    )
    dup = cur.fetchone()
    if dup:
        # Dedup match — caller already has the delivery_id. We do not
        # write to stdout (caller does not consume our output; bash uses
        # its own DELIVERY_ID variable).
        conn.close()
        sys.exit(0)
    initial_history = json.dumps([
        {"state": "queued", "at": os.environ["Q_ATTEMPTED_AT"], "http_code": int(os.environ["Q_HTTP_CODE"])}
    ])
    conn.execute(
        """INSERT OR IGNORE INTO entries (
          delivery_id, topic_id, text_hash, text, format,
          http_code, error_body, attempted_port,
          attempted_at, attempts, next_attempt_at,
          state, claimed_by, status_history, truncated, message_metadata,
          origin_session_digest
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, "queued", NULL, ?, ?, ?, ?)""",
        (
            os.environ["Q_DELIVERY_ID"],
            int(os.environ["Q_TOPIC_ID"]),
            os.environ["Q_TEXT_HASH"],
            text,
            os.environ.get("Q_FORMAT") or None,
            int(os.environ["Q_HTTP_CODE"]),
            os.environ.get("Q_ERROR_BODY") or None,
            int(os.environ["Q_PORT"]),
            os.environ["Q_ATTEMPTED_AT"],
            int(os.environ["Q_ATTEMPTS"]),
            initial_history,
            int(os.environ.get("Q_TRUNCATED", "0")),
            os.environ.get("Q_METADATA") or None,
            os.environ.get("Q_ORIGIN_DIGEST") or None,
        ),
    )
    conn.commit()
    conn.close()
    # Deliberately silent on success — bash consumed nothing from our stdout.
except Exception as exc:
    sys.stderr.write("queue-write-failed: " + str(exc) + "\n")
    sys.exit(2)
' >/dev/null 2>&1
    QUEUE_RC=$?
    if [ "$QUEUE_RC" != "0" ] && command -v sqlite3 >/dev/null 2>&1; then
      # Fallback: sqlite3 CLI direct write. Used only when python3's
      # stdlib sqlite3 module is somehow unavailable (rare — e.g. a
      # build of CPython compiled --without-sqlite). Schema is created
      # with IF NOT EXISTS so this is safe even if the Python path
      # partially ran.
      printf '%s' "$QUEUE_TEXT" > "${QUEUE_DB}.tmp.text"
      # message_metadata rides via a temp file + readfile (same pattern as the
      # text BLOB) so no shell value is ever interpolated into SQL — the
      # metadata is enum-built, but the no-raw-interpolation rule holds anyway
      # (spec outbound-jargon-filepath-gap §2.5).
      META_SQL_VALUE="NULL"
      if [ -n "$METADATA_JSON" ]; then
        printf '%s' "$METADATA_JSON" > "${QUEUE_DB}.tmp.meta"
        META_SQL_VALUE="CAST(readfile('${QUEUE_DB}.tmp.meta') AS TEXT)"
      fi
      sqlite3 "$QUEUE_DB" >/dev/null 2>&1 <<SQL
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS entries (
  delivery_id TEXT PRIMARY KEY,
  topic_id INTEGER NOT NULL,
  text_hash TEXT NOT NULL,
  text BLOB NOT NULL,
  format TEXT,
  http_code INTEGER,
  error_body TEXT,
  attempted_port INTEGER,
  attempted_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  next_attempt_at TEXT,
  state TEXT NOT NULL,
  claimed_by TEXT,
  status_history TEXT NOT NULL DEFAULT '[]',
  truncated INTEGER NOT NULL DEFAULT 0,
  message_metadata TEXT
);
ALTER TABLE entries ADD COLUMN message_metadata TEXT;
ALTER TABLE entries ADD COLUMN origin_session_digest TEXT;
CREATE INDEX IF NOT EXISTS idx_state_next ON entries(state, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_text_hash_topic ON entries(text_hash, topic_id);
INSERT OR IGNORE INTO entries (
  delivery_id, topic_id, text_hash, text, format,
  http_code, error_body, attempted_port, attempted_at,
  attempts, state, status_history, truncated, message_metadata,
  origin_session_digest
) VALUES (
  '$DELIVERY_ID', $TOPIC_ID, '$TEXT_HASH',
  CAST(readfile('${QUEUE_DB}.tmp.text') AS BLOB), $( [ -n "$FORMAT" ] && printf "'%s'" "$FORMAT" || echo "NULL"),
  $HTTP_CODE, NULL, $PORT, '$ATTEMPTED_AT',
  $SEND_ATTEMPTS, 'queued', '[]', $TRUNCATED, $META_SQL_VALUE,
  $( [ -n "$ORIGIN_DIGEST" ] && printf "'%s'" "$ORIGIN_DIGEST" || echo "NULL")
);
SQL
      rm -f "${QUEUE_DB}.tmp.text" "${QUEUE_DB}.tmp.meta" 2>/dev/null
      chmod 600 "$QUEUE_DB" 2>/dev/null
    fi

    # A zero exit from a writer is not durable evidence. Re-open the canonical
    # DB and prove this exact pre-minted delivery_id exists before claiming the
    # message is queued. This closes the historical false-success path where a
    # failed/partial writer left a zero-byte file and the script still printed
    # "Queued for recovery".
    QUEUE_PERSISTED=$(Q_DB_PATH="$QUEUE_DB" Q_DELIVERY_ID="$DELIVERY_ID" \
      Q_TOPIC_ID="$TOPIC_ID" Q_TEXT_HASH="$TEXT_HASH" python3 -c '
import os, sqlite3
try:
    conn = sqlite3.connect("file:" + os.environ["Q_DB_PATH"] + "?mode=ro", uri=True, timeout=2.0)
    row = conn.execute(
        "SELECT 1 FROM entries WHERE delivery_id=? AND topic_id=? AND text_hash=? AND state=? LIMIT 1",
        (os.environ["Q_DELIVERY_ID"], int(os.environ["Q_TOPIC_ID"]), os.environ["Q_TEXT_HASH"], "queued"),
    ).fetchone()
    conn.close()
    print("1" if row else "0")
except Exception:
    print("0")
' 2>/dev/null)
    if [ "$QUEUE_PERSISTED" != "1" ]; then
      echo "Failed (HTTP $HTTP_CODE): $BODY" >&2
      echo "  (also: recovery queue persistence could not be verified; message was NOT reported as queued)" >&2
      exit 1
    fi

    # Best-effort POST /events/delivery-failed to the SAME port the
    # original send used (NOT the live config port — see spec § Layer 2c
    # cross-tenant safety).
    EVENT_BODY=$(EV_DELIVERY_ID="$DELIVERY_ID" \
      EV_TOPIC_ID="$TOPIC_ID" \
      EV_TEXT_HASH="$TEXT_HASH" \
      EV_HTTP_CODE="$HTTP_CODE" \
      EV_ERROR_BODY="$BODY" \
      EV_PORT="$PORT" \
      python3 -c '
import sys, json, os
print(json.dumps({
  "delivery_id": os.environ["EV_DELIVERY_ID"],
  "topic_id": int(os.environ["EV_TOPIC_ID"]),
  "text_hash": os.environ["EV_TEXT_HASH"],
  "http_code": int(os.environ["EV_HTTP_CODE"]),
  "error_body": (os.environ.get("EV_ERROR_BODY") or "")[:1024],
  "attempted_port": int(os.environ["EV_PORT"]),
  "attempts": 1,
}))
' 2>/dev/null)

    if [ -n "$EVENT_BODY" ] && [ -n "$AUTH_TOKEN" ]; then
      EVENT_HEADERS=('Content-Type: application/json' "Authorization: Bearer ${AUTH_TOKEN}")
      if [ -n "$AGENT_ID" ]; then
        EVENT_HEADERS+=("X-Instar-AgentId: ${AGENT_ID}")
      fi
      ir_curl "$EVENT_BODY" "${EVENT_HEADERS[@]}" -- \
        -s -o /dev/null -w "%{http_code}" -X POST --max-time 2 \
        "http://localhost:${PORT}/events/delivery-failed" >/dev/null 2>&1 || true
      unset EVENT_HEADERS
    fi

    if [ "$SEND_ATTEMPTS$TRUNCATED" = "00" ]; then
      echo "QUEUED, will be sent: the server could not be reached, so nothing was sent yet. This message goes out by itself once the server is back; do not send it a second time." >&2
    fi
    echo "Queued for recovery (HTTP $HTTP_CODE, delivery_id ${DELIVERY_ID%%-*}…): $BODY" >&2
    exit 1
  fi

  echo "Failed (HTTP $HTTP_CODE): $BODY" >&2
  exit 1
fi
