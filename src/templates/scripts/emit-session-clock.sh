#!/bin/bash
# This script handles the agent's auth token, so shell tracing is switched off:
# `bash -x` would otherwise print it where the request headers are built.
{ set +x; } 2>/dev/null
# emit-session-clock.sh — render the SESSION CLOCK line for an active time-boxed
# session, so an agent always sees how much of a timed run remains and never
# winds down early. Signal-only: pure stdout, never blocks.
#
# Spec: docs/specs/ROBUST-SESSION-TIME-AWARENESS-SPEC.md (Component 2). The math
# of record (clock-skew clamping, status) lives in SessionClock.compute() (TS);
# this script only FORMATS values it is given (render) or queries the route.
#
# Modes:
#   render <startedISO> <durationSec> <elapsedSec> <remainingSec> <label>
#     Prints ONE SESSION CLOCK line from the given (already-sanitized, already-
#     computed) values. The caller (autonomous-stop-hook) has already resolved
#     the record + computed elapsed/remaining, so there is NO re-resolution —
#     the injected clock can never disagree with the hook's expiry verdict.
#   query <topic> <port> <auth|-> [agent-id]
#     Pass "-" as <auth> and the token in SESSION_CLOCK_AUTH to keep it off argv.
#     Curls GET /session/clock?topic=<topic> and prints the SESSION CLOCK line
#     for the first active session (or nothing if none / server unreachable).

humanize() { # seconds -> "Xh Ym" / "Ym" / "Xs"
  local s="${1:-0}"
  case "$s" in (*[!0-9-]*) s=0 ;; esac
  [ "$s" -lt 0 ] 2>/dev/null && s=0
  local h=$((s / 3600)) m=$(((s % 3600) / 60))
  if [ "$h" -gt 0 ]; then echo "${h}h ${m}m"; elif [ "$m" -gt 0 ]; then echo "${m}m"; else echo "${s}s"; fi
}

render_line() { # startedISO durationSec elapsedSec remainingSec label
  local dur="$2" el="${3:-0}" rem="$4" label="$5"
  local pct="" remstr="" lbl=""
  if [ -n "$dur" ] && [ "$dur" -gt 0 ] 2>/dev/null; then pct=" ($((el * 100 / dur))% elapsed)"; fi
  if [ -n "$rem" ]; then remstr=" · $(humanize "$rem") remaining"; fi
  if [ -n "$label" ]; then lbl=" [$label]"; fi
  echo "⏱ SESSION CLOCK${lbl}: $(humanize "$el") elapsed${remstr}${pct}. Do NOT conclude the session is over while remaining is large."
}

# ir_curl: one HTTP call with the header lines (the auth token included) and
# the body kept off curl's command line, where a process listing or shell
# tracing could read them. Header lines go to curl on stdin (`--header @-`,
# written by the builtin printf); the body goes on a separate descriptor;
# tracing is off inside; a header carrying CR or LF is refused (status 120,
# value not printed); the exported secrets are unset in curl's environment;
# `-q` first, so no .curlrc can add options.
# Usage: ir_curl BODY HEADER_LINE... -- CURL_ARG...   (BODY "" = no body)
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
        echo "emit-session-clock: refused a request header that contains a line break (value not shown)." >&2
        exit 120
        ;;
    esac
    _ir_headers="${_ir_headers}${1}"$'\n'
    shift
  done
  [ "${1:-}" = "--" ] && shift
  unset INSTAR_AUTH_TOKEN INSTAR_ORIGIN_TOKEN AUTH_TOKEN
  if [ -n "$_ir_body" ]; then
    printf '%s' "$_ir_headers" | curl -q --header @- --data-binary @<(printf '%s' "$_ir_body") "$@"
  else
    printf '%s' "$_ir_headers" | curl -q --header @- "$@"
  fi
)

MODE="${1:-}"
shift 2>/dev/null || true

case "$MODE" in
  render)
    render_line "${1:-}" "${2:-}" "${3:-0}" "${4:-}" "${5:-}"
    ;;
  query)
    TOPIC="${1:-}"; PORT="${2:-}"; AUTH="${3:-}"; AGENT_ID="${4:-${INSTAR_AGENT_ID:-}}"
    # The token comes from the environment when the caller passes "-" in its place, so it is
    # never on this script's command line. A literal third argument still works for an older
    # caller (it is that caller's argv, already visible).
    if [ "$AUTH" = "-" ]; then AUTH="${SESSION_CLOCK_AUTH:-}"; fi
    unset SESSION_CLOCK_AUTH
    [ -z "$PORT" ] && exit 0
    URL="http://localhost:${PORT}/session/clock"
    [ -n "$TOPIC" ] && URL="${URL}?topic=${TOPIC}"
    RESP=$(ir_curl "" "Authorization: Bearer ${AUTH}" "X-Instar-AgentId: ${AGENT_ID}" -- -s --max-time 3 "$URL" 2>/dev/null)
    [ -z "$RESP" ] && exit 0
    printf '%s' "$RESP" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
sessions = d.get('sessions') or []
if not sessions:
    sys.exit(0)
c = sessions[0]
label = c.get('label') or ''
el = c.get('elapsedHuman') or '?'
rem = c.get('remainingHuman')
pct = c.get('percentElapsed')
line = '⏱ SESSION CLOCK' + ((' [' + label + ']') if label else '') + ': ' + el + ' elapsed'
if rem is not None:
    line += ' · ' + rem + ' remaining'
if pct is not None:
    line += ' (' + str(pct) + '% elapsed)'
line += '. Do NOT conclude the session is over while remaining is large.'
print(line)
" 2>/dev/null
    ;;
  *)
    exit 0
    ;;
esac
exit 0
