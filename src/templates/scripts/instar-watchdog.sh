#!/bin/bash
# Instar Fleet Watchdog
# Monitors all registered Instar agents and recovers them when they fail.
# Runs via launchd every 5 minutes.
#
# Recovery capabilities:
#   1. Reloads agents that launchd has unloaded entirely
#   2. Detects agents that are loaded but crash-looping (no PID, non-zero exit)
#   3. Self-heals common crash causes:
#      - Missing shadow install → restores its RECORDED version via the agent's
#        instar-shadow-restore.mjs, or refuses (never "latest")
#      - Missing node symlink → recreates it
#      - Stale lifeline locks → removes them
#   4. Force-reloads services after self-healing
#   5. Escalates to user via healthy peer agent's /attention endpoint when
#      self-heal fails N consecutive cycles for the same agent.
#
# Usage: ./instar-watchdog.sh [--dry-run] [--verbose]
#
# Source of truth: src/templates/scripts/instar-watchdog.sh in the instar repo.
# Installed/migrated by PostUpdateMigrator.migrateFleetWatchdog().

set -euo pipefail

# Paths can be overridden via env vars for testability. Defaults are production.
LAUNCH_AGENTS_DIR="${INSTAR_WATCHDOG_LAUNCH_AGENTS_DIR:-$HOME/Library/LaunchAgents}"
LOG_FILE="${INSTAR_WATCHDOG_LOG_FILE:-$HOME/.instar/watchdog.log}"
HEAL_STATE_DIR="${INSTAR_WATCHDOG_STATE_DIR:-$HOME/.instar/watchdog-state}"
ESCALATE_AFTER_FAILS="${INSTAR_WATCHDOG_ESCALATE_AFTER:-3}"
DRY_RUN=false
VERBOSE=false

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=true ;;
    --verbose) VERBOSE=true ;;
  esac
done

mkdir -p "$(dirname "$LOG_FILE")" "$HEAL_STATE_DIR"

log() {
  local msg="[$(date '+%Y-%m-%d %H:%M:%S')] $1"
  echo "$msg" >> "$LOG_FILE"
  if $VERBOSE; then echo "$msg"; fi
}

# Resolve an executable node binary. PATH is often empty under launchd, so
# we cannot rely on `which` / `command -v` exclusively. Absolute paths first;
# fall back to PATH lookup so the script works on Linux/CI/non-macOS hosts
# where Homebrew paths don't exist. Caches result via global var to avoid
# re-probing.
RESOLVED_NODE=""
resolve_node() {
  [ -n "$RESOLVED_NODE" ] && { echo "$RESOLVED_NODE"; return 0; }
  # Explicit override always wins (used by tests and unusual deployments).
  if [ -n "${INSTAR_WATCHDOG_NODE_BIN:-}" ] && [ -x "${INSTAR_WATCHDOG_NODE_BIN}" ]; then
    RESOLVED_NODE="${INSTAR_WATCHDOG_NODE_BIN}"; echo "$RESOLVED_NODE"; return 0
  fi
  for cand in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
    if [ -x "$cand" ]; then RESOLVED_NODE="$cand"; echo "$cand"; return 0; fi
  done
  # Last resort: ask the shell. May find nvm/asdf/system node.
  local p
  p=$(command -v node 2>/dev/null || true)
  if [ -n "$p" ] && [ -x "$p" ]; then RESOLVED_NODE="$p"; echo "$p"; return 0; fi
  return 1
}

# The node an agent's own server runs: its state_dir/bin/node link when that runs, else the
# node that link last pointed at while it worked (recorded on each healthy pass in the watchdog's
# own state, never in the agent's home), else the
# machine list above. A system node can differ from the server's, and one that differs can
# fail where the server's does not (a folder copy that some Node releases refuse).
record_last_good_node() {
  # On a healthy pass: remember the absolute node the agent's own link points at (no exec, cheap).
  # Kept in the watchdog's own state, keyed by label: nothing is written into the agent's home.
  local link="$1/bin/node" rec="$HEAL_STATE_DIR/$2.last-good-node" last
  last=$(readlink "$link" 2>/dev/null || true)
  # Only an absolute target is recorded: a relative one would resolve against the wrong folder later.
  [ "${last#/}" != "$last" ] && [ -x "$last" ] || return 0
  [ "$(cat "$rec" 2>/dev/null)" = "$last" ] && return 0
  mkdir -p "$HEAL_STATE_DIR" 2>/dev/null || true
  printf '%s\n' "$last" > "$rec.tmp.$$" 2>/dev/null && mv -f "$rec.tmp.$$" "$rec" 2>/dev/null || rm -f "$rec.tmp.$$" 2>/dev/null || true
}
agent_node() {
  local state_dir="$1" label="$2" link="$1/bin/node" last
  # The explicit override still wins, as in resolve_node (tests and unusual deployments).
  if [ -n "${INSTAR_WATCHDOG_NODE_BIN:-}" ] && [ -x "${INSTAR_WATCHDOG_NODE_BIN}" ]; then echo "${INSTAR_WATCHDOG_NODE_BIN}"; return 0; fi
  if [ -x "$link" ] && "$link" --version >/dev/null 2>&1; then echo "$link"; return 0; fi
  last=$(cat "$HEAL_STATE_DIR/$label.last-good-node" 2>/dev/null || true)
  if [ -n "$last" ] && [ -x "$last" ] && "$last" --version >/dev/null 2>&1; then echo "$last"; return 0; fi
  resolve_node
}

# Resolve the npm-cli.js entry point so we can invoke it as `node npm-cli.js`,
# bypassing npm's `#!/usr/bin/env node` shebang (which fails under empty PATH).
# Same fallback order as resolve_node.
RESOLVED_NPM=""
resolve_npm() {
  [ -n "$RESOLVED_NPM" ] && { echo "$RESOLVED_NPM"; return 0; }
  if [ -n "${INSTAR_WATCHDOG_NPM_CLI:-}" ] && [ -r "${INSTAR_WATCHDOG_NPM_CLI}" ]; then
    RESOLVED_NPM="${INSTAR_WATCHDOG_NPM_CLI}"; echo "$RESOLVED_NPM"; return 0
  fi
  for cand in \
      /opt/homebrew/lib/node_modules/npm/bin/npm-cli.js \
      /usr/local/lib/node_modules/npm/bin/npm-cli.js \
      /usr/lib/node_modules/npm/bin/npm-cli.js \
      /usr/share/npm/bin/npm-cli.js; do
    if [ -r "$cand" ]; then RESOLVED_NPM="$cand"; echo "$cand"; return 0; fi
  done
  # Last resort: derive from `which npm` (npm itself is a shell script that
  # exec's its own npm-cli.js — find that path).
  local p npm_real
  p=$(command -v npm 2>/dev/null || true)
  if [ -n "$p" ]; then
    # npm is usually a symlink to ../lib/node_modules/npm/bin/npm-cli.js
    npm_real=$(readlink -f "$p" 2>/dev/null || readlink "$p" 2>/dev/null || echo "$p")
    case "$npm_real" in
      *.js) [ -r "$npm_real" ] && RESOLVED_NPM="$npm_real" && echo "$npm_real" && return 0 ;;
      *)
        # npm wrapper points to a different script — try its sibling lib path.
        local guess="$(dirname "$p")/../lib/node_modules/npm/bin/npm-cli.js"
        if [ -r "$guess" ]; then
          RESOLVED_NPM=$(cd "$(dirname "$guess")" 2>/dev/null && pwd)/$(basename "$guess")
          echo "$RESOLVED_NPM"
          return 0
        fi
        ;;
    esac
  fi
  return 1
}

# Extract the WorkingDirectory (project dir) from a launchd plist.
# macOS: PlistBuddy is fast and authoritative.
# Linux/CI: falls back to python3 XML parsing, then crude grep.
get_project_dir() {
  local plist="$1"
  if [ -x /usr/libexec/PlistBuddy ]; then
    /usr/libexec/PlistBuddy -c "Print :WorkingDirectory" "$plist" 2>/dev/null || true
    return
  fi
  if command -v python3 &>/dev/null; then
    python3 - "$plist" 2>/dev/null <<'PYEOF' || true
import sys, xml.etree.ElementTree as ET
d = ET.parse(sys.argv[1]).getroot().find('dict')
els = list(d)
for i, el in enumerate(els):
    if el.tag == 'key' and el.text == 'WorkingDirectory' and i + 1 < len(els):
        print(els[i + 1].text)
        break
PYEOF
    return
  fi
  grep -A1 '<key>WorkingDirectory</key>' "$plist" 2>/dev/null \
    | grep '<string>' | sed 's|.*<string>\(.*\)</string>.*|\1|' || true
}

# Try to fix common issues that prevent an agent from starting.
# Returns 0 if a fix was applied, 1 if nothing actionable.
try_self_heal() {
  local project_dir="$1"
  local label="$2"
  local healed=1

  if [ -z "$project_dir" ] || [ ! -d "$project_dir" ]; then
    log "HEAL-SKIP: $label — project dir not found or empty"
    return 1
  fi

  local state_dir="$project_dir/.instar"

  # Heal 1: Missing shadow install. Restored at its RECORDED version only, by the
  # agent's own helper (docs/specs/watchdog-heal-keeps-version.md). The watchdog
  # never chooses a version: no "latest", no bare npm install.
  local shadow_dir="$state_dir/shadow-install"
  local shadow_cli="$shadow_dir/node_modules/instar/dist/cli.js"
  local restore_helper="$state_dir/instar-shadow-restore.mjs"
  if [ ! -f "$shadow_cli" ]; then
    log "HEAL: $label — shadow install missing, restoring its recorded version"
    local node_bin restore_out restore_rc
    node_bin=$(agent_node "$state_dir" "$label" || true)
    if [ -z "$node_bin" ]; then
      log "HEAL-FAIL: $label — no node binary found to run the restore helper"
    elif [ ! -f "$restore_helper" ]; then
      log "HEAL-REFUSED: $label — restore helper missing at $restore_helper; not choosing a version"
    else
      local dry_flag="" npm_cli
      if $DRY_RUN; then dry_flag="--dry-run"; fi
      npm_cli=$(resolve_npm || true)
      # set -e: capture the helper's exit code without ending the watchdog run.
      restore_rc=0
      restore_out=$(INSTAR_SHADOW_RESTORE_NPM_CLI="$npm_cli" "$node_bin" "$restore_helper" "$state_dir" $dry_flag 2>>"$LOG_FILE") || restore_rc=$?
      case "$restore_rc" in
        0)
          # Trust the file, not only the exit code: a helper that did nothing must not read as a heal.
          if $DRY_RUN || [ -f "$shadow_cli" ]; then log "HEAL-OK: $label — $restore_out"; healed=0
          else log "HEAL-FAIL: $label — restore helper exited 0 but the entry point is still missing (${restore_out:-no output})"; fi ;;
        3) log "HEAL-REFUSED: $label — $restore_out" ;;
        *) log "HEAL-FAIL: $label — ${restore_out:-restore helper exited $restore_rc}" ;;
      esac
    fi
  fi

  # Heal 2: Missing or broken node symlink
  local node_symlink="$state_dir/bin/node"
  if [ ! -x "$node_symlink" ] || ! "$node_symlink" --version &>/dev/null; then
    log "HEAL: $label — node symlink missing or broken"
    if ! $DRY_RUN; then
      mkdir -p "$state_dir/bin"
      local node_path
      node_path=$(agent_node "$state_dir" "$label" || true)
      if [ -n "$node_path" ]; then
        ln -sf "$node_path" "$node_symlink"
        log "HEAL-OK: $label — node symlink → $node_path"
        healed=0
      else
        log "HEAL-FAIL: $label — no node binary found for symlink"
      fi
    else
      log "DRY-RUN: Would fix node symlink for $label"
      healed=0
    fi
  fi

  # Heal 3: Stale lifeline lock
  local lock_file="$state_dir/lifeline.lock"
  if [ -f "$lock_file" ]; then
    local lock_age
    lock_age=$(( $(date +%s) - $(stat -f %m "$lock_file" 2>/dev/null || echo 0) ))
    if [ "$lock_age" -gt 600 ]; then
      log "HEAL: $label — stale lifeline lock (${lock_age}s old)"
      if ! $DRY_RUN; then
        rm -f "$lock_file"
        log "HEAL-OK: $label — lock removed"
        healed=0
      else
        log "DRY-RUN: Would remove stale lock for $label"
        healed=0
      fi
    fi
  fi

  # Heal 4: Last-error context for diagnostics
  local err_log="$state_dir/logs/lifeline-launchd.err"
  if [ -f "$err_log" ] && [ "$healed" -ne 0 ]; then
    local last_err
    last_err=$(tail -1 "$err_log" 2>/dev/null || true)
    if [ -n "$last_err" ]; then
      log "HEAL-INFO: $label — last error: $last_err"
    fi
  fi

  return $healed
}

# Rate-limit overall heal attempts per agent (in addition to the boot-wrapper's
# own 5-min debounce). Default: one attempt per 30 minutes.
should_attempt_heal() {
  local label="$1"
  local state_file="$HEAL_STATE_DIR/$label.last-heal"
  [ ! -f "$state_file" ] && return 0
  local last_heal
  last_heal=$(cat "$state_file" 2>/dev/null || echo 0)
  local now elapsed
  now=$(date +%s)
  elapsed=$(( now - last_heal ))
  [ "$elapsed" -gt 1800 ] && return 0
  return 1
}

mark_heal_attempt() {
  local label="$1"
  date +%s > "$HEAL_STATE_DIR/$label.last-heal"
}

# Increment consecutive-fail counter; return new value via stdout.
bump_fail_counter() {
  local label="$1"
  local fail_file="$HEAL_STATE_DIR/$label.consecutive-heal-fails"
  local current=0
  [ -r "$fail_file" ] && current=$(cat "$fail_file" 2>/dev/null || echo 0)
  current=$((current + 1))
  echo "$current" > "$fail_file"
  echo "$current"
}

# launchd accepting a reload says nothing about the server. On a later failed
# check give it two minutes to start, but do not wait for the next repair slot.
confirm_previous_heals() {
  local label="$1" project_dir="$2" count last
  if $DRY_RUN || ! launches_server "$label" "$project_dir"; then return 0; fi
  # Describe only the latest failed probe. A later crash is not evidence of a port conflict.
  local port_note="$HEAL_STATE_DIR/$label.bind-fail-conflict"
  if [ -n "${3:-}" ]; then
    echo "$3" > "$port_note"
  elif [ -f "$port_note" ]; then
    rm -f "$port_note" 2>/dev/null || true
  fi
  [ -r "$HEAL_STATE_DIR/$label.consecutive-heal-fails" ] || return 0
  count=$(cat "$HEAL_STATE_DIR/$label.consecutive-heal-fails" 2>/dev/null || echo 0)
  [ "$count" -ge "$ESCALATE_AFTER_FAILS" ] || return 0
  last=$(cat "$HEAL_STATE_DIR/$label.last-heal" 2>/dev/null || echo 0)
  [ "$(( $(date +%s) - last ))" -ge 120 ] || return 0
  escalate_via_peer "$label" "$count" "$project_dir" || true
}

reset_fail_counter() {
  local label="$1"
  rm -f "$HEAL_STATE_DIR/$label.consecutive-heal-fails" 2>/dev/null || true
  rm -f "$HEAL_STATE_DIR/$label.bind-fail-conflict" 2>/dev/null || true
}

# Whether launcher $1 with folder $2 runs an agent's own server. Many launchers are helper jobs: some
# name no agent's folder at all, others the folder of an agent, and then the port looked at is that
# agent's. They are looked after like the rest, but an outage is told for the server only, once.
# An agent's own launcher is always ai.instar.<projectName>. What cannot be told apart counts as a server.
launches_server() {
  local label="$1" dir="$2" name="" node_bin own
  if [ -z "$dir" ] || { [ -d "$dir" ] && [ ! -e "$dir/.instar" ]; }; then return 1; fi
  node_bin=$(resolve_node || true)
  if [ -n "$node_bin" ]; then
    name=$("$node_bin" -e "const c=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));process.stdout.write(typeof c.projectName==='string'?c.projectName:'')" "$dir/.instar/config.json" 2>/dev/null || true)
  fi
  own="$LAUNCH_AGENTS_DIR/ai.instar.$name.plist"
  if [ -z "$name" ] || [ "$label" = "ai.instar.$name" ] || [ ! -f "$own" ]; then return 0; fi
  [ "$(get_project_dir "$own")" != "$dir" ]
}

# ── One outage, one notice; one more when the server is back ─────────────────
# Two small files per agent, fields separated by a space, times in seconds:
#   $label.outage         start known told since neighbour [retry_after]
#       written at the first failed look, removed by the first healthy one. "known" is 0 when the
#       failing began before this file existed. "told" is no, pending, sent or stored.
#   $label.recovery-owed  start known told back neighbour [next]
#       the outage is over and the person who heard of it has not heard that yet. "next" is there
#       after a refusal: not before then is it tried again.
# The daily clearing below leaves both alone: an outage can last longer than a day.
note_outage_start() {
  local file="$HEAL_STATE_DIR/$1.outage" known=1
  if $DRY_RUN || [ -e "$file" ] || ! launches_server "$1" "$2"; then return 0; fi
  if [ -e "$HEAL_STATE_DIR/$1.consecutive-heal-fails" ]; then known=0; fi
  echo "$(date +%s) $known no 0 -" > "$file"
}

# "14:10 PST", and the day where it was not today. Always the recorded time, never a reckoned one.
clock_text() {
  local day=""
  if [ "$(date -r "$1" +%F)" != "$(date +%F)" ]; then day=" on $(LC_ALL=C date -r "$1" '+%-d %B')"; fi
  echo "$(LC_ALL=C date -r "$1" '+%H:%M %Z')$day"
}

# Find a healthy neighbour to speak for $1. Sets PEER_LABEL, PEER_PORT, PEER_AUTH, PEER_ID.
# $2 is the neighbour that already holds the notice, $3 since when. For one hour only that one is
# asked, so nobody hears a thing twice; after that, or when it is uninstalled, any healthy one.
find_healthy_peer() {
  local dead_label="$1" prefer="${2:--}" since="${3:-0}" only=false
  local peer_plist peer_dir peer_meta peer_rest node_bin health_code
  if [ -f "$LAUNCH_AGENTS_DIR/$prefer.plist" ] && [ $(( $(date +%s) - since )) -lt 3600 ]; then only=true; fi
  for peer_plist in "$LAUNCH_AGENTS_DIR/$prefer.plist" "$LAUNCH_AGENTS_DIR"/ai.instar.*.plist; do
    [ -f "$peer_plist" ] || continue
    case "$peer_plist" in *.DISABLED) continue ;; esac
    PEER_LABEL=$(basename "$peer_plist" .plist)
    if $only && [ "$PEER_LABEL" != "$prefer" ]; then return 1; fi
    [ "$PEER_LABEL" = "$dead_label" ] && continue
    [ "$PEER_LABEL" = "ai.instar.watchdog" ] && continue

    peer_dir=$(get_project_dir "$peer_plist")
    [ -z "$peer_dir" ] && continue
    [ ! -r "$peer_dir/.instar/config.json" ] && continue

    # Read peer port + auth via node. Pass config path as argv (process.argv[1])
    # rather than interpolating into the source string — defends against any
    # weird character ever appearing in HOME or project paths.
    node_bin=$(resolve_node || true)
    [ -z "$node_bin" ] && continue
    # The string-type guard on authToken protects against the { secret: true }
    # placeholder that SecretMigrator writes after externalizing the auth token:
    # `c.authToken || ''` would otherwise return the object itself (truthy)
    # which serializes to "[object Object]" — never a valid Bearer.
    peer_meta=$("$node_bin" -e "const c=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));const t=typeof c.authToken==='string'?c.authToken:'';process.stdout.write((c.port||'')+'\t'+t+'\t'+(c.projectName||''))" "$peer_dir/.instar/config.json" 2>/dev/null || true)
    PEER_PORT="${peer_meta%%	*}"
    peer_rest="${peer_meta#*	}"
    PEER_AUTH="${peer_rest%%	*}"
    PEER_ID="${peer_rest#*	}"
    [ -z "$PEER_PORT" ] && continue

    health_code=$(curl -s --max-time 5 -o /dev/null -w "%{http_code}" "http://localhost:${PEER_PORT}/health" 2>/dev/null || echo "000")
    if [ "$health_code" = "200" ]; then return 0; fi
  done
  return 1
}

# One request to the neighbour found above. Sets PEER_CODE and PEER_BODY; 000 = no answer.
peer_request() {
  local out
  out=$(curl -s --max-time 30 -w '\n%{http_code}' \
    -X "$1" "http://localhost:${PEER_PORT}$2" \
    -H "Authorization: Bearer $PEER_AUTH" \
    -H "X-Instar-AgentId: $PEER_ID" \
    -H "Content-Type: application/json" \
    -H "X-Instar-Request: 1" \
    ${3:+-d "$3"} 2>/dev/null) || out=$'\n000'
  PEER_CODE="${out##*$'\n'}"
  PEER_BODY="${out%$'\n'*}"
}

# Whether the neighbour found above has been running since before $1 (seconds since 1970).
peer_up_since() {
  local up
  up=$(curl -s --max-time 5 "http://localhost:${PEER_PORT}/health" 2>/dev/null || true)
  case "$up" in *'"uptime":'[0-9]*) ;; *) return 1 ;; esac
  up="${up#*'"uptime":'}"
  up="${up%%[!0-9]*}"
  [ $(( $(date +%s) - up / 1000 )) -lt "$1" ]
}

# Whether a name can stand in the fixed texts: the form NAME in src/messaging/fixedHealthAlerts.ts.
fits_text() {
  local LC_ALL=C
  [ "${#1}" -le 64 ] || return 1
  case "$1" in ''|*[!A-Za-z0-9._-]*) return 1 ;; esac
}

# Post one notice through the neighbour found above; $1 label, $2 id, $3 title, $4 summary,
# $5 description, $6 and $7 title and summary of the substitute, $8 priority.
# Sets NOTICE: sent, stored, pending (not known to be sent) or refused.
# Every text here stands word for word in src/messaging/fixedHealthAlerts.ts, and the neighbour sends
# only those to the person. A name that does not fit them is left out: the substitute goes. A neighbour that
# has not updated yet knows none of these texts and refuses an alert without a question, so an outage
# is then told once more in the words that version takes.
post_notice() {
  local payload
  payload=$(cat <<JSONEOF
{
  "id": "$2",
  "title": "$3",
  "summary": "$4",
  "description": "$5",
  "category": "degradation",
  "sourceContext": "fleet-watchdog",
  "priority": "$8"
}
JSONEOF
)
  PEER_CODE=422
  if fits_text "${1#ai.instar.}"; then peer_request POST /attention "$payload"; fi
  log "ESCALATE-RESULT: $1 — peer responded $PEER_CODE"
  if [ "$PEER_CODE" = "422" ]; then
    log "ESCALATE-RETRY: $1 — retrying with safe template"
    payload=$(cat <<JSONEOF
{
  "id": "$2-safe",
  "title": "$6",
  "summary": "$7",
  "category": "degradation",
  "sourceContext": "fleet-watchdog",
  "priority": "$8"
}
JSONEOF
)
    peer_request POST /attention "$payload"
    log "ESCALATE-RETRY-RESULT: $1 — peer responded $PEER_CODE"
    if [ "$PEER_CODE" = "422" ] && [ "$8" = HIGH ]; then
      payload=$(cat <<JSONEOF
{
  "id": "$2-safe",
  "title": "Something stopped working",
  "summary": "Something on my end stopped working and I haven't been able to fix it on my own.",
  "description": "Want me to dig in?",
  "category": "degradation",
  "priority": "$8"
}
JSONEOF
)
      peer_request POST /attention "$payload"
      log "ESCALATE-OLDER-WORDS-RESULT: $1 — peer responded $PEER_CODE"
    fi
  fi
  case "$PEER_CODE" in
    201)
      # A neighbour of an older version names no delivery: its 201 counts, as it always did.
      case "$PEER_BODY" in
        *'"delivery":"pending"'*|*'"delivery":"unknown"'*) NOTICE=pending ;;
        *'"delivery":"stored"'*) NOTICE=stored ;;
        *) NOTICE=sent ;;
      esac ;;
    000) NOTICE=pending ;;
    *) NOTICE=refused ;;
  esac
}

# Escalate via a healthy peer agent's /attention endpoint.
# The dead agent has no Telegram bot connection by definition; SOME peer's
# server has to make the actual Telegram call. We discover a peer by scanning
# the LaunchAgents plists for ai.instar.* and probing /health on each agent's port.
#
# $3 is the agent's folder, by default the one its launcher names. The agent is looked at once more right before sending, and nothing is sent
# when its rule was paused on purpose, its server answers after all, or it is a helper job without one.
escalate_via_peer() {
  local dead_label="$1"
  local fail_count="$2"
  local project_dir="${3-$(get_project_dir "$LAUNCH_AGENTS_DIR/$1.plist")}"
  local outage_file="$HEAL_STATE_DIR/$dead_label.outage"
  local start known=0 told=no since=0 neighbour=- retry_after=0
  start=$(date +%s)
  if [ -r "$outage_file" ]; then read -r start known told since neighbour retry_after < "$outage_file" || true; fi

  # A refused notice waits half an hour even if the next probe comes sooner.
  if [ "$(date +%s)" -lt "${retry_after:-0}" ]; then return 0; fi
  # Told already: the repair rounds go on, the message does not come again.
  if [ "$told" = sent ] || [ "$told" = stored ]; then return 0; fi
  if ! launches_server "$dead_label" "$project_dir"; then
    log "ESCALATE-SKIP: $dead_label — a helper job, it runs no agent's server"
    return 0
  fi
  if recovery_rule_held "$project_dir" "$dead_label"; then return 0; fi
  if server_answers "$project_dir" "$dead_label"; then
    log "ESCALATE-SKIP: $dead_label — its server answers again"
    return 0
  fi

  # Strip ai.instar. prefix for the user-facing name
  local dead_name="${dead_label#ai.instar.}"

  # If the BIND-FAIL path stashed a conflicting-project hint, name the agent
  # that is using the port.
  local conflict_file="$HEAL_STATE_DIR/$dead_label.bind-fail-conflict"
  local conflict_name=""
  if [ -r "$conflict_file" ]; then
    conflict_name=$(cat "$conflict_file" 2>/dev/null || true)
  fi
  local summary_text="${dead_name}'s server is down."
  if fits_text "$conflict_name" && [ "$conflict_name" != "$dead_name" ]; then
    summary_text="${summary_text} ${conflict_name} is using its port."
  fi
  if [ "$known" = 1 ]; then
    summary_text="${summary_text} I first detected the outage at $(clock_text "$start")."
  else
    summary_text="${summary_text} I do not know since when."
  fi
  summary_text="${summary_text} It does not answer messages until it is back."

  if ! find_healthy_peer "$dead_label" "$neighbour" "$since"; then
    log "ESCALATE-FAIL: $dead_label — no healthy peer found to relay alert"
    return 1
  fi
  log "ESCALATE: $dead_label — via peer $PEER_LABEL (port $PEER_PORT)"
  if $DRY_RUN; then
    log "DRY-RUN: Would POST attention to $PEER_LABEL for $dead_label"
    return 0
  fi
  post_notice "$dead_label" "fleet-watchdog-heal-fail-${dead_label}-${start}" \
    "${dead_name}'s server is down" "$summary_text" \
    "I looked ${fail_count} times for something I could repair and did not get it running. I keep trying and will tell you when it is back." \
    "An agent's server is down" \
    "The server of one of the agents on this computer stopped working, and I have not been able to repair it." HIGH

  case "$NOTICE" in
    sent|stored)
      echo "$start $known $NOTICE $(date +%s) $PEER_LABEL" > "$outage_file"
      # An older "it is back" still owed would now be wrong.
      rm -f "$HEAL_STATE_DIR/$dead_label.recovery-owed" 2>/dev/null || true
      reset_fail_counter "$dead_label"
      return 0 ;;
    pending)
      # Not known to be sent: the same neighbour is asked again in the next round.
      [ "$PEER_LABEL" = "$neighbour" ] || since=$(date +%s)
      echo "$start $known pending $since $PEER_LABEL" > "$outage_file" ;;
    refused)
      # Preserve any pending receipt and its neighbour for the recovery check.
      echo "$start $known $told $since $neighbour $(( $(date +%s) + 1800 ))" > "$outage_file" ;;
  esac
  # Counter stays until delivery or recovery.
  log "ESCALATE-INCOMPLETE: $dead_label — counter preserved for next cycle"
  return 1
}

# A healthy look ends the outage at once, whatever becomes of the notice about it, so the next
# outage is always a new one. What was told, or may have been, is still owed a word that it is over.
end_outage() {
  local file="$HEAL_STATE_DIR/$1.outage" start known told since neighbour retry_after
  if $DRY_RUN || [ ! -r "$file" ]; then return 0; fi
  read -r start known told since neighbour retry_after < "$file" || true
  if [ "$told" = sent ] || [ "$told" = pending ]; then
    echo "$start $known $told $(date +%s) $neighbour" > "$HEAL_STATE_DIR/$1.recovery-owed"
  fi
  rm -f "$file"
}

# Tell the person that the server is back. Called on healthy looks only.
tell_recovery() {
  local label="$1" owed="$HEAL_STATE_DIR/$1.recovery-owed" name="${1#ai.instar.}"
  local start known told back neighbour next=0 id summary_text item
  if $DRY_RUN || [ ! -r "$owed" ]; then return 0; fi
  read -r start known told back neighbour next < "$owed" || true
  if [ $(( $(date +%s) - back )) -gt 86400 ]; then
    log "RECOVERY-DROPPED: $label — nobody could pass on for a day that it is back"
    rm -f "$owed"
    return 0
  fi
  if [ "$(date +%s)" -lt "${next:-0}" ]; then return 0; fi
  find_healthy_peer "$label" "$neighbour" "$back" || return 0
  id="fleet-watchdog-heal-fail-${label}-${start}"
  if [ "$told" = pending ]; then
    # Did the word of the outage go out after all? If surely not, there is nothing to take back.
    for item in "$id" "$id-safe"; do
      peer_request GET "/attention/$item"
      case "$PEER_BODY" in *'"delivery":"sent"'*|*'"delivery":"unknown"'*) told=sent ;; *'"delivery":"stored"'*) [ "$told" = sent ] || told=stored ;; esac
    done
    # A server forgets at its restart what it has sent. Then nobody knows, and the word that it is back is said.
    if [ "$told" = pending ] && { [ "$PEER_LABEL" != "$neighbour" ] || ! peer_up_since "$start"; }; then told=sent; fi
  fi
  # Close the open item, so it neither stays on the list nor goes out late.
  for item in "$id" "$id-safe"; do
    peer_request POST /attention/clear "{\"id\":\"$item\",\"resolution\":\"the server is running again\"}"
  done
  if [ "$told" != sent ]; then rm -f "$owed"; return 0; fi

  summary_text="${name}'s server is running again. I confirmed the recovery at $(clock_text "$back")."
  if [ "$known" = 1 ]; then summary_text="${summary_text} I first detected the outage at $(clock_text "$start")."; fi
  id="fleet-watchdog-recovered-${label}-${start}"
  post_notice "$label" "$id" "${name}'s server is back" "$summary_text" "" \
    "The agent's server is back" "The agent's server that had stopped is running again." NORMAL
  case "$NOTICE" in
    sent|stored)
      rm -f "$owed"
      for item in "$id" "$id-safe"; do
        peer_request POST /attention/clear "{\"id\":\"$item\",\"resolution\":\"nothing to do\"}"
      done ;;
    pending) echo "$start $known sent $back $PEER_LABEL" > "$owed" ;;
    refused) echo "$start $known sent $back $neighbour $(( $(date +%s) + 1800 ))" > "$owed" ;;
  esac
  return 0
}

# Whether the agent's own server answers. No port, no config or no node is not an answer.
server_answers() {
  local out rc=0
  out=$(probe_server_identity "$1" "$2") || rc=$?
  [ "$rc" -eq 0 ] && [ "$out" = "answers" ]
}

# Probe whether an agent's lifeline-managed server actually owns its configured
# port. Used to catch the failure mode where the lifeline (and launchd) report
# healthy but the server itself is locked out — e.g. by a port collision with
# another agent.
#
# Inputs:
#   $1 = project_dir (e.g. /Users/x/Documents/Projects/ai-guy)
#   $2 = label (e.g. ai.instar.ai-guy)
#
# Returns:
#   0 — server reachable and identifies as the expected project (or no port
#       configured, treat as lifeline-only and skip).
#   2 — BIND-FAIL: port held by a different project.
#   3 — BIND-FAIL: port unreachable while lifeline alive.
#
# Side-effects: writes a log line on BIND-FAIL. Stdout (single line):
#   "<kind>\t<conflicting-project-or-empty>"  on BIND-FAIL.
#   "answers"  when the agent's own server answered. Empty when there was nothing to ask.
probe_server_identity() {
  local project_dir="$1"
  local label="$2"

  [ -z "$project_dir" ] || [ ! -d "$project_dir" ] && return 0
  local config_file="$project_dir/.instar/config.json"
  [ ! -r "$config_file" ] && return 0

  local node_bin port auth_token agent_id
  node_bin=$(resolve_node || true)
  [ -z "$node_bin" ] && return 0

  # Read port + authToken in one node invocation. The authToken is needed
  # because /health gates the `project` field behind authentication; without
  # it the probe can still hit /health for a basic alive check but loses the
  # identity disambiguation. INSTAR_AUTH_TOKEN env is preferred when set
  # (preserves cross-version compatibility). The string-type guard rejects the
  # { secret: true } placeholder SecretMigrator writes after externalizing the
  # auth token — `String(c.authToken || '')` would otherwise yield
  # "[object Object]" and the Bearer would be invalid.
  local meta
  meta=$("$node_bin" -e "const c=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));const t=process.env.INSTAR_AUTH_TOKEN||(typeof c.authToken==='string'?c.authToken:'');process.stdout.write(String(c.port||'')+'\t'+t+'\t'+(c.projectName||''))" "$config_file" 2>/dev/null || true)
  port="${meta%%	*}"
  rest="${meta#*	}"
  auth_token="${rest%%	*}"
  agent_id="${rest#*	}"
  # Lifeline-only agents have no port; treat as healthy from probe POV.
  [ -z "$port" ] && return 0

  # Probe /health with a short timeout. Short is critical — the watchdog runs
  # every 5 minutes and must not stall on an unresponsive server.
  # Authorization header included so the response carries the `project` field
  # (gated server-side; see routes.ts /health handler).
  local resp http_code body project_field auth_args
  auth_args=()
  if [ -n "$auth_token" ]; then
    auth_args=(-H "Authorization: Bearer $auth_token" -H "X-Instar-AgentId: $agent_id")
  fi
  if [ -n "$auth_token" ]; then
    resp=$(curl -sS --max-time 5 -w '\n%{http_code}' "${auth_args[@]}" "http://localhost:${port}/health" 2>/dev/null || echo $'\n000')
  else
    resp=$(curl -sS --max-time 5 -w '\n%{http_code}' "http://localhost:${port}/health" 2>/dev/null || echo $'\n000')
  fi
  http_code=$(echo "$resp" | tail -n1)
  body=$(echo "$resp" | sed '$d')

  if [ "$http_code" != "200" ]; then
    log "BIND-FAIL: $label — port $port unreachable while lifeline alive (http=$http_code)"
    printf 'unreachable\t\n'
    return 3
  fi

  # Extract the project field from the JSON response.
  project_field=$("$node_bin" -e "try{const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.stdout.write(String(j.project||''))}catch(_){}" <<<"$body" 2>/dev/null || true)

  # Derive expected name: strip ai.instar. prefix from label.
  local expected="${label#ai.instar.}"

  if [ -z "$project_field" ]; then
    # Server is responding but doesn't expose its project — can't verify.
    # Treat as healthy (don't false-alarm); old instar versions don't return this field.
    echo answers
    return 0
  fi

  if [ "$project_field" != "$expected" ]; then
    log "BIND-FAIL: $label — port $port owned by $project_field (expected $expected)"
    printf 'wrong-project\t%s\n' "$project_field"
    return 2
  fi

  echo answers
  return 0
}

# Reload an agent's launchd job. Returns 0 only when bootstrap succeeded (it refuses a job
# that is still registered) and launchd then lists the job: registration, not health.
# The legacy "launchctl load" still runs as the fallback it always was, but it never counts:
# load and unload exit 0 even when they do nothing (launchctl(1): zero except on improper
# usage), and no launchctl read can tell a fresh load from an old job that never stopped, so
# callers keep the failure, the fail count and any restart signal; the next cycle checks again.
reload_agent() {
  if launchctl bootstrap "gui/$(id -u)" "$1" 2>/dev/null; then
    launchctl list "$(basename "$1" .plist)" >/dev/null 2>&1
    return
  fi
  launchctl load "$1" 2>/dev/null || true
  return 1
}

# Run the heal + escalate pipeline for a BIND-FAIL detection. Reuses the
# same machinery as crash-loop detection so we have ONE escalation path.
#
# Inputs:
#   $1 = label
#   $2 = project_dir
#   $3 = plist
#   $4 = probe stdout (kind\tconflicting-project)
handle_bind_fail() {
  local label="$1"
  local project_dir="$2"
  local plist="$3"
  local probe_out="$4"
  local kind conflict
  kind="${probe_out%%	*}"
  conflict="${probe_out#*	}"
  conflict="${conflict%$'\n'}"

  if recovery_rule_held "$project_dir" "$label"; then return 0; fi
  note_outage_start "$label" "$project_dir"
  confirm_previous_heals "$label" "$project_dir" "$conflict"
  if ! should_attempt_heal "$label"; then
    $VERBOSE && log "BIND-FAIL: $label — heal attempted recently, waiting"
    return 0
  fi

  if $RECOVERY_RULE_GUARDED || try_self_heal "$project_dir" "$label"; then
    log "RECOVERING: $label — self-heal applied for bind-fail, reloading"
    if ! $DRY_RUN; then
      mark_heal_attempt "$label"
      if recovery_rule_held "$project_dir" "$label"; then return 0; fi
      if ! recovery_stop_rule "$project_dir" "$label" "$plist"; then return 0; fi
      record_recovery_rule_stop "$project_dir" "$label"
      sleep 1
      if reload_agent "$plist"; then
        if launches_server "$label" "$project_dir"; then
          bump_fail_counter "$label" >/dev/null
        fi
        BIND_RELOADED=true
        log "RELOADED: $label (after bind-fail self-heal)"
      else
        log "RELOAD-FAILED: $label — launchd did not confirm the reload after bind-fail self-heal"
      fi
    else
      log "DRY-RUN: Would reload $label after bind-fail self-heal"
    fi
    return 0
  fi

  # Heal can't fix it. Bump counter; escalate at threshold.
  log "BIND-FAIL: $label — no fixable issues found ($kind${conflict:+, conflict=$conflict})"
  mark_heal_attempt "$label"
  local fail_count
  fail_count=$(bump_fail_counter "$label")
  if [ "$fail_count" -eq "$ESCALATE_AFTER_FAILS" ]; then
    escalate_via_peer "$label" "$fail_count" "$project_dir" || true
  else
    $VERBOSE && log "FAIL-COUNT: $label — ${fail_count}/${ESCALATE_AFTER_FAILS}"
  fi
  # A handled bind failure is not a watchdog failure. Without this the function returned the
  # false "$VERBOSE" check above, and under set -e the run ended here, so every agent after
  # this one went unchecked for the cycle.
  return 0
}

# Out-of-process channel for the coordinated lifeline-restart signal.
# When AutoUpdater / server-426 / PostUpdateMigrator writes
# state/lifeline-restart-requested.json, the lifeline's own tick loop is the
# primary consumer. But if that loop is wedged, only an external process can
# break it. This watchdog runs under its own launchd job (separate process),
# so it can force-restart a stuck lifeline that can't read its own signal.
#
# We act ONLY if the signal is >60s old (giving the in-process consumer first
# crack) and not expired. On match: bootout/bootstrap the agent's launchd job
# and delete the signal.
#
# Returns 0 if a restart was performed, 1 otherwise.
check_stale_lifeline_signal() {
  local project_dir="$1"
  local label="$2"
  local plist="$3"

  [ -z "$project_dir" ] || [ ! -d "$project_dir" ] && return 1
  local signal_file="$project_dir/.instar/state/lifeline-restart-requested.json"
  [ ! -r "$signal_file" ] && return 1

  local node_bin
  node_bin=$(resolve_node || true)
  [ -z "$node_bin" ] && return 1

  # Parse: emit "actionable" if expiresAt>now AND requestedAt < now-60s.
  local verdict
  verdict=$("$node_bin" -e '
    try {
      const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
      const now = Date.now();
      const exp = Date.parse(s.expiresAt);
      const req = Date.parse(s.requestedAt);
      if (!Number.isFinite(exp) || exp <= now) { process.stdout.write("expired"); }
      else if (Number.isFinite(req) && req < now - 60000) { process.stdout.write("actionable"); }
      else { process.stdout.write("too-fresh"); }
    } catch (_) { process.stdout.write("unreadable"); }
  ' "$signal_file" 2>/dev/null || echo "unreadable")

  case "$verdict" in
    actionable)
      log "LIFELINE-SIGNAL: $label — stale coordinated-restart signal (>60s, lifeline did not self-restart), forcing"
      if ! $DRY_RUN; then
        if recovery_rule_held "$project_dir" "$label"; then return 0; fi
      if ! recovery_stop_rule "$project_dir" "$label" "$plist"; then return 0; fi
      record_recovery_rule_stop "$project_dir" "$label"
        sleep 1
        if reload_agent "$plist"; then
          # Delete the signal so the next cycle (and the respawned lifeline)
          # doesn't re-fire on it.
          rm -f "$signal_file" 2>/dev/null || true
          STALE_RELOADED=true
          log "RELOADED: $label (forced via stale lifeline-restart signal)"
        else
          # Keep the signal: the next cycle tries again.
          log "RELOAD-FAILED: $label — launchd did not confirm the forced restart (stale lifeline-restart signal)"
        fi
        return 0
      else
        log "DRY-RUN: Would force-restart $label (stale lifeline-restart signal)"
        return 0
      fi
      ;;
    expired)
      # Clean up expired signal so it doesn't accumulate.
      rm -f "$signal_file" 2>/dev/null || true
      ;;
  esac
  return 1
}

# A recovery hold pauses ONE enrolled agent's rule, never this fleet service.
# Both the marker and restart evidence are constrained by the installed config.
recovery_rule_state() {
  local mode="$1" project_dir="$2" agent_label="$3" node_bin
  [ -n "$project_dir" ] && [ -d "$project_dir/.instar/recovery" ] || return 1
  node_bin=$(resolve_node || true)
  [ -n "$node_bin" ] || return 1
  "$node_bin" - "$mode" "$project_dir" "$agent_label" "$0" <<'RECOVERY_RULE_NODE' 2>/dev/null
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
try {
  const [mode,project,label,script]=process.argv.slice(2),directory=path.join(project,'.instar','recovery');
  const protectedFile=(file,max)=>{const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)||s.size>max)throw Error('untrusted');return fs.readFileSync(file,'utf8');};
  const d=fs.lstatSync(directory);if(!d.isDirectory()||d.isSymbolicLink()||d.uid!==process.getuid()||(d.mode&0o077))throw Error('untrusted');
  const c=JSON.parse(protectedFile(path.join(directory,'host.json'),32768)),w=c.watchdog;
  if(['stop','begin','end'].includes(mode)&&(!w||w.kind!=='agent-rule'))process.exit(4);
  if(mode==='end'){
    const e=fs.lstatSync(w.entrypoint);if(!path.isAbsolute(w.entrypoint)||!e.isFile()||e.isSymbolicLink()||![0,process.getuid()].includes(e.uid)||(e.mode&0o022))throw Error('untrusted');
    const result=JSON.parse(cp.execFileSync(process.execPath,[w.entrypoint,'watchdog-rule-end',path.join(directory,'host.json'),String(process.ppid)],{timeout:10000,killSignal:'SIGKILL',encoding:'utf8',maxBuffer:4096}));
    process.exit(result.released===true?0:1);
  }
  const hash=file=>{const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o022)||s.size>262144)throw Error('untrusted');return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');};
  if(!w||w.kind!=='agent-rule'||w.label!=='ai.instar.watchdog'||c.serviceLabel!==label||w.targetLabel!==label||label!==`ai.instar.${c.agentId}`
    ||w.holdFile!==path.join(directory,'watchdog-hold.json')||w.eventsFile!==path.join(directory,'watchdog-events.jsonl')
    ||path.resolve(script)!==w.script||hash(w.script)!==w.scriptDigest||hash(w.plist)!==w.ownershipDigest)throw Error('untrusted');
  if(mode==='stop'||mode==='begin') {
    const e=fs.lstatSync(w.entrypoint);if(!path.isAbsolute(w.entrypoint)||!e.isFile()||e.isSymbolicLink()||![0,process.getuid()].includes(e.uid)||(e.mode&0o022))throw Error('untrusted');
    const result=JSON.parse(cp.execFileSync(process.execPath,[w.entrypoint,mode==='stop'?'watchdog-rule-stop':'watchdog-rule-begin',path.join(directory,'host.json'),String(process.ppid)],{timeout:10000,killSignal:'SIGKILL',encoding:'utf8',maxBuffer:4096}));
    if((mode==='stop'?result.stopped:result.admitted)!==true)process.exitCode=2;
    else if(mode==='begin'&&result.guarded===false)process.exitCode=4;
  } else if(mode==='check') {
    const h=JSON.parse(protectedFile(w.holdFile,4096)),now=Date.now(),uptime=Number(process.hrtime.bigint()/1000000n);
    const boot=process.platform==='darwin'?cp.execFileSync('/usr/sbin/sysctl',['-n','kern.bootsessionuuid'],{timeout:1000,encoding:'utf8'}).trim():fs.readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim();
    if(h.version!==1||h.label!==label||h.scriptDigest!==w.scriptDigest||h.plistDigest!==w.ownershipDigest||h.bootId!==boot
      ||!Number.isSafeInteger(h.deadline)||!Number.isSafeInteger(h.monotonicDeadline)||h.deadline<=now||h.deadline-now>60000
      ||h.monotonicDeadline<=uptime||h.monotonicDeadline-uptime>60000)throw Error('expired');
  } else if(mode==='record') {
    try {protectedFile(w.eventsFile,262144);}catch(e){if(e.code!=='ENOENT')throw e;}
    if(fs.existsSync(w.eventsFile)&&fs.statSync(w.eventsFile).size>131072) {
      const tail=fs.readFileSync(w.eventsFile,'utf8').trim().split('\n').slice(-128).join('\n')+'\n';
      const temporary=w.eventsFile+'.'+process.pid+'.tmp';fs.writeFileSync(temporary,tail,{mode:0o600,flag:'wx'});fs.renameSync(temporary,w.eventsFile);
    }
    fs.appendFileSync(w.eventsFile,JSON.stringify({version:1,event:'owned-rule-stopped',label,at:Date.now(),pid:process.pid,
      scriptDigest:w.scriptDigest,plistDigest:w.ownershipDigest})+'\n',{mode:0o600,flag:fs.constants.O_WRONLY|fs.constants.O_APPEND|fs.constants.O_CREAT|fs.constants.O_NOFOLLOW});
  } else throw Error('mode');
} catch {process.exitCode=1;}
RECOVERY_RULE_NODE
}
RECOVERY_RULE_PROJECT=""
RECOVERY_RULE_LABEL=""
RECOVERY_RULE_GUARDED=false
recovery_begin_rule() {
  RECOVERY_RULE_GUARDED=false
  if $DRY_RUN || [ ! -f "$1/.instar/recovery/host.json" ]; then return 0; fi
  local verdict
  if recovery_rule_state begin "$1" "$2"; then
    RECOVERY_RULE_PROJECT="$1";RECOVERY_RULE_LABEL="$2";RECOVERY_RULE_GUARDED=true;return 0
  else verdict=$?; fi
  [ "$verdict" -eq 4 ]
}
recovery_end_rule() {
  if [ -n "$RECOVERY_RULE_PROJECT" ]; then
    recovery_rule_state end "$RECOVERY_RULE_PROJECT" "$RECOVERY_RULE_LABEL" || true
    RECOVERY_RULE_PROJECT="";RECOVERY_RULE_LABEL=""
  fi
}
# A live rule owner must never wait forever on launchd while blocking repair.
launchctl() {
  if ! ${RECOVERY_RULE_GUARDED:-false}; then command launchctl "$@"; return $?; fi
  local node_bin
  node_bin=$(resolve_node || true)
  [ -n "$node_bin" ] || return 1
  "$node_bin" - "$@" <<'RECOVERY_LAUNCHCTL_NODE'
const cp=require('node:child_process');
const r=cp.spawnSync('/bin/launchctl',process.argv.slice(2),{timeout:5000,killSignal:'SIGKILL',encoding:'utf8',maxBuffer:65536});
if(r.stdout)process.stdout.write(r.stdout);if(r.stderr)process.stderr.write(r.stderr);
process.exit(r.error?1:(r.status??1));
RECOVERY_LAUNCHCTL_NODE
}
trap recovery_end_rule EXIT
recovery_rule_held() { recovery_rule_state check "$1" "$2"; }
record_recovery_rule_stop() { recovery_rule_state record "$1" "$2" || true; }
recovery_stop_rule() {
  if [ -f "$1/.instar/recovery/host.json" ]; then
    local verdict
    if recovery_rule_state stop "$1" "$2"; then return 0; else verdict=$?; fi
    # Preparation alone does not enroll a rule or disable ordinary supervision.
    [ "$verdict" -eq 4 ] || return 1
  fi
  launchctl bootout "gui/$(id -u)" "$3" 2>/dev/null || launchctl unload "$3" 2>/dev/null
}

recovered=0
checked=0
# An agent found failing counts here until a reload that launchd accepted in this run moves
# it to recovered, so the closing line never says "all healthy" about a run that left agents failing.
failing=0
for plist in "$LAUNCH_AGENTS_DIR"/ai.instar.*.plist; do
  recovery_end_rule
  [ -f "$plist" ] || continue
  case "$plist" in *.DISABLED) continue ;; esac

  label=$(basename "$plist" .plist)
  # Don't watchdog the watchdog
  [ "$label" = "ai.instar.watchdog" ] && continue
  # Always available (create-agent-accounts-and-always-on §B.5): a system service runs this agent;
  # reloading its per-user job would start a second copy.
  # Same rule as src/core/alwaysAvailable.ts: only a clearly absent record is off; a record whose
  # daemon is false (FileVault on) is off; anything unclear (unreadable folder or file) is on.
  aa_dir="${INSTAR_ALWAYS_AVAILABLE_DIR:-/Library/Application Support/Instar/always-available}"
  aa_record="$aa_dir/${label#ai.instar.}.json"
  if [ -d "$aa_dir" ] && [ ! -x "$aa_dir" ]; then
    continue
  fi
  if [ -e "$aa_record" ]; then
    aa_off=0
    if grep -q '"daemon"[[:space:]]*:[[:space:]]*false' "$aa_record" 2>/dev/null \
      && grep -q '"version"[[:space:]]*:[[:space:]]*1[^0-9]' "$aa_record" 2>/dev/null \
      && grep -qF "\"${label#ai.instar.}\"" "$aa_record" 2>/dev/null; then
      aa_off=1
    fi
    [ "$aa_off" -eq 1 ] || continue
  fi
  checked=$((checked + 1))
  project_dir=$(get_project_dir "$plist")
  if ! recovery_begin_rule "$project_dir" "$label"; then
    $VERBOSE && log "RECOVERY-GUARD: $label — owned repair or update is in progress"
    continue
  fi
  if recovery_rule_held "$project_dir" "$label"; then
    $VERBOSE && log "RECOVERY-HOLD: $label — this agent rule is temporarily paused"
    continue
  fi

  if launchctl list "$label" &>/dev/null; then
    pid=$(launchctl list "$label" 2>/dev/null | grep '"PID"' | grep -o '[0-9]*' || true)
    exit_status=$(launchctl list "$label" 2>/dev/null | grep '"LastExitStatus"' | grep -o '[0-9]*' || true)

    if [ -n "$pid" ] && [ "$pid" != "0" ]; then
      # Lifeline-level healthy. But the lifeline can be alive while either
      # (a) its server is locked out of its port (port collision), or (b) it
      # has a stale coordinated-restart signal pending that its own tick
      # loop failed to act on. Check both before declaring OK.
      project_dir=$(get_project_dir "$plist")

      # First: stale coordinated-restart signal. If the lifeline didn't read
      # its own signal within 60s, force a restart from out-of-process. This
      # is the third channel (alongside the in-process tick reader and the
      # ServerSupervisor) — runs in a separate launchd job so it can break
      # a wedged event loop the others can't.
      STALE_RELOADED=false
      if check_stale_lifeline_signal "$project_dir" "$label" "$plist"; then
        if $STALE_RELOADED; then recovered=$((recovered + 1)); else failing=$((failing + 1)); fi
        continue
      fi

      # Second: bind-probe (port collision / server-locked-out case).
      # set -e: capture the exit code so one failing launcher never ends the whole run.
      probe_rc=0
      probe_out=$(probe_server_identity "$project_dir" "$label") || probe_rc=$?
      if [ "$probe_rc" -eq 0 ]; then
        # Truly healthy — clear heal state
        record_last_good_node "$project_dir/.instar" "$label"
        rm -f "$HEAL_STATE_DIR/$label.last-heal" 2>/dev/null || true
        rm -f "$HEAL_STATE_DIR/$label.bind-fail-conflict" 2>/dev/null || true
        reset_fail_counter "$label"
        # Back is only what answered. Where nothing could be asked (no readable settings, no port),
        # nobody is told that the server runs again.
        if [ "$probe_out" = answers ]; then
          end_outage "$label"
          tell_recovery "$label"
        fi
        $VERBOSE && log "OK: $label (PID $pid)"
      else
        BIND_RELOADED=false
        handle_bind_fail "$label" "$project_dir" "$plist" "$probe_out"
        if $BIND_RELOADED; then recovered=$((recovered + 1)); else failing=$((failing + 1)); fi
      fi
    elif [ -n "$exit_status" ] && [ "$exit_status" != "0" ]; then
      log "CRASH-LOOP: $label (exit $exit_status, no PID)"
      failing=$((failing + 1))
      note_outage_start "$label" "$project_dir"
      confirm_previous_heals "$label" "$project_dir"

      if should_attempt_heal "$label"; then
        project_dir=$(get_project_dir "$plist")
        if recovery_rule_held "$project_dir" "$label"; then continue; fi
        if $RECOVERY_RULE_GUARDED || try_self_heal "$project_dir" "$label"; then
          log "RECOVERING: $label — self-heal applied, reloading"
          if ! $DRY_RUN; then
            mark_heal_attempt "$label"
            if recovery_rule_held "$project_dir" "$label"; then continue; fi
      if ! recovery_stop_rule "$project_dir" "$label" "$plist"; then continue; fi
      record_recovery_rule_stop "$project_dir" "$label"
            sleep 1
            if reload_agent "$plist"; then
              recovered=$((recovered + 1)); failing=$((failing - 1))
              if launches_server "$label" "$project_dir"; then bump_fail_counter "$label" >/dev/null; fi
              log "RELOADED: $label (after self-heal)"
            else
              log "RELOAD-FAILED: $label — launchd did not confirm the reload after self-heal"
            fi
          else
            log "DRY-RUN: Would reload $label after self-heal"
          fi
        else
          log "CRASH-LOOP: $label — no fixable issues found"
          mark_heal_attempt "$label"
          fail_count=$(bump_fail_counter "$label")
          if [ "$fail_count" -eq "$ESCALATE_AFTER_FAILS" ]; then
            escalate_via_peer "$label" "$fail_count" "$project_dir" || true
          else
            $VERBOSE && log "FAIL-COUNT: $label — ${fail_count}/${ESCALATE_AFTER_FAILS}"
          fi
        fi
      else
        $VERBOSE && log "CRASH-LOOP: $label — heal attempted recently, waiting"
      fi
    else
      $VERBOSE && log "LOADED-IDLE: $label (no PID, exit=$exit_status)"
    fi
  else
    log "RECOVERING: $label (not loaded, reloading)"
    if ! $DRY_RUN; then
      project_dir=$(get_project_dir "$plist")
      if [ -n "$project_dir" ] && ! $RECOVERY_RULE_GUARDED; then
        try_self_heal "$project_dir" "$label" || true
      fi
      if reload_agent "$plist"; then
        recovered=$((recovered + 1))
        log "RELOADED: $label"
      else
        failing=$((failing + 1))
        log "RELOAD-FAILED: $label — launchd did not confirm the reload"
      fi
    else
      # Nothing was reloaded, so the agent is still not loaded: unresolved, not healthy.
      failing=$((failing + 1))
      log "DRY-RUN: Would reload $label"
    fi
  fi
done
recovery_end_rule

if [ "$failing" -gt 0 ]; then
  log "Watchdog complete: $checked checked, $recovered reloaded, $failing still failing"
elif [ "$recovered" -gt 0 ]; then
  log "Watchdog complete: $checked checked, $recovered reloaded"
else
  # Always, so a quiet healthy run is visible in the log (a silent log read as a dead watchdog).
  log "Watchdog complete: $checked checked, all healthy"
fi

# Trim log file
if [ -f "$LOG_FILE" ] && [ "$(wc -l < "$LOG_FILE")" -gt 1000 ]; then
  tail -500 "$LOG_FILE" > "$LOG_FILE.tmp"
  mv "$LOG_FILE.tmp" "$LOG_FILE"
fi

# Trim heal state files older than 24 hours
# Trim heal-state files older than 24 hours. Covers all per-label markers:
# *.last-heal, *.consecutive-heal-fails, *.bind-fail-conflict — so state from
# uninstalled agents doesn't accumulate indefinitely.
find "$HEAL_STATE_DIR" \( -name "*.last-heal" -o -name "*.consecutive-heal-fails" -o -name "*.bind-fail-conflict" \) -mmin +1440 -delete 2>/dev/null || true

# An agent that was switched off or uninstalled is not down: forget its outage, tell nobody.
for mark in "$HEAL_STATE_DIR"/*.outage "$HEAL_STATE_DIR"/*.recovery-owed; do
  [ -e "$mark" ] || continue
  label=$(basename "$mark"); label="${label%.outage}"; label="${label%.recovery-owed}"
  [ -f "$LAUNCH_AGENTS_DIR/$label.plist" ] || rm -f "$mark"
done
