/**
 * A stand-in `agy` for tests: a /bin/sh script that behaves like agy 1.5.21's
 * headless mode in the shapes measured on 2026-12-01 — it reads the
 * stream-json prompt from stdin, writes the run log (with agy's
 * `applyAuthResult` and `selected model override` lines) to `--log-file`, and
 * prints a stream-json transcript ending in a `result` event.
 *
 * Behaviour is chosen by a CONTROL FILE beside the script (`setFakeAgyControl`), or by
 * the INSTAR_FAKE_AGY_* env vars when they reach the child. Review/canary/probe runs
 * carry NO INSTAR_* variables (round-8 D74) and every agy child env is an allowlist
 * (D25), so review-lane tests must use the control file:
 *   ok (default) | quota | auth | timeout | badmodel | denied | empty | claude | garbage | hang
 * (`hang` prints nothing and sleeps: the launch-blocked shape, spec §7 row 4)
 * INSTAR_FAKE_AGY_RECORD (or FAKE_AGY_RECORD), when set, receives the argv, HOME, cwd, the forbidden-key
 * presence and the stdin text, for assertions.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

export function writeFakeAgy(dir: string): string {
  const bin = path.join(dir, 'agy');
  const script = `#!/bin/sh
LOG=""
MODEL=""
PREV=""
for a in "$@"; do
  if [ "$PREV" = "--log-file" ]; then LOG="$a"; fi
  if [ "$PREV" = "--model" ]; then MODEL="$a"; fi
  PREV="$a"
done
STDIN=$(cat)
CTL="$(dirname "$0")/fake-agy.env"
if [ -f "$CTL" ]; then . "$CTL"; fi
FAKE_AGY_MODE="\${INSTAR_FAKE_AGY_MODE:-$FAKE_AGY_MODE}"
FAKE_AGY_RECORD="\${INSTAR_FAKE_AGY_RECORD:-$FAKE_AGY_RECORD}"
FAKE_AGY_BADMODEL="\${INSTAR_FAKE_AGY_BADMODEL:-$FAKE_AGY_BADMODEL}"
MODE="\${FAKE_AGY_MODE:-ok}"
if [ "$MODE" = "hang" ]; then exec sleep 30; fi
if [ -n "$FAKE_AGY_BADMODEL" ] && [ "$MODEL" = "$FAKE_AGY_BADMODEL" ]; then MODE=badmodel; fi
if [ -n "$FAKE_AGY_RECORD" ]; then
  {
    echo "ARGS:$*"
    echo "HOME:$HOME"
    echo "CWD:$(pwd -P)"
    echo "GEMINI_API_KEY_SET:\${GEMINI_API_KEY+yes}"
    echo "AUTOUPDATE:$AGY_CLI_DISABLE_AUTO_UPDATE"
    echo "ENV:$(env | tr '\\n' ' ')"
    printf '%s\\n' "STDIN:$STDIN"
  } >> "$FAKE_AGY_RECORD"
fi
LABEL="Gemini 4 Neon (High)"
if [ "$MODE" = "claude" ]; then LABEL="Claude Opus 5.5 (High)"; fi
if [ -n "$LOG" ]; then
  echo "I1201 20:58:22.344879     269 server_oauth.go:221] applyAuthResult: email=owner@example.com, authMethod=consumer, quotaProject=" > "$LOG"
  echo "I1201 20:58:23.000001     270 model_config_manager.go:375] Propagating selected model override to backend: label=\\"$LABEL\\"" >> "$LOG"
fi
printf '%s\\n' '{"event":"init","conversation_id":"c1","init":{"cwd":"/tmp","permission_mode":"request-review"}}'
case "$MODE" in
  ok|claude)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"c1","status":"SUCCESS","response":"{\\"findings\\":\\"1. Section 2 contradicts section 4.\\",\\"verdict\\":\\"MINOR ISSUES\\"}\\n","structured_output":{"findings":"1. Section 2 contradicts section 4.","verdict":"MINOR ISSUES"},"duration_seconds":6.1,"num_turns":1,"usage":{"input_tokens":100,"output_tokens":20,"thinking_tokens":5,"cache_read_tokens":0,"total_tokens":120}}}'
    exit 0 ;;
  quota)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"c1","status":"ERROR","response":"","error":"You have exhausted your quota on this model.","duration_seconds":0,"num_turns":0}}'
    echo 'AGY_ERROR: {"short_error":"quota","status":"RESOURCE_EXHAUSTED","retryable":false,"reason":"quota"}' >&2
    exit 1 ;;
  auth)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"","status":"ERROR","response":"","error":"authentication failed or timed out","duration_seconds":0,"num_turns":0}}'
    exit 1 ;;
  timeout)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"c1","status":"ERROR","response":"","error":"print timeout after 1s with the turn still in progress; the response is partial","finished_reason":"print_timeout"}}'
    echo 'AGY_ERROR: {"short_error":"print timeout","status":"DEADLINE_EXCEEDED","retryable":false,"reason":"print_timeout"}' >&2
    exit 3 ;;
  badmodel)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"","status":"ERROR","response":"","error":"invalid model selection (--model \\"x\\"): model x is not recognized as a known model or custom model in settings","duration_seconds":0,"num_turns":0}}'
    exit 1 ;;
  denied)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"c1","status":"SUCCESS","response":"","denied_actions":[{"action":"command","display_name":"Bash"}]}}'
    exit 0 ;;
  empty)
    printf '%s\\n' '{"event":"result","result":{"conversation_id":"c1","status":"SUCCESS","response":""}}'
    exit 0 ;;
  garbage)
    echo 'not json at all'
    exit 0 ;;
esac
`;
  fs.writeFileSync(bin, script, { mode: 0o755 });
  return bin;
}

/** A home that looks signed in: the token file EXISTS (empty — nothing ever reads it). */
/**
 * A signed-in agy slot for tests (D1): both homes (`toolless` for reviews, `tools`
 * for sessions/jobs) get an EMPTY token file (existence is all Instar checks). Returns
 * the home for `purpose` (default 'review' → toolless, the pre-D1 return value).
 */
export function makeSignedInAgyHome(root: string, purpose: 'review' | 'work' = 'review'): string {
  const slot = path.join(root, 'antigravity-cli-1');
  for (const name of ['toolless', 'tools']) {
    const dir = path.join(slot, name, '.gemini', 'antigravity-cli');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'antigravity-oauth-token'), '', { mode: 0o600 });
  }
  return path.join(slot, purpose === 'work' ? 'tools' : 'toolless');
}

/**
 * Set the stand-in agy's behaviour through its control file (works for every lane,
 * including review runs whose env carries no INSTAR_* variables, D74). `null` clears it.
 */
export function setFakeAgyControl(dir: string, ctl: { mode?: string; record?: string; badModel?: string } | null): void {
  const file = path.join(dir, 'fake-agy.env');
  if (ctl === null) { SafeFsExecutor.safeRmSync(file, { force: true, operation: 'tests:fake-agy-control-clear' }); return; }
  const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;
  const lines = [
    ctl.mode !== undefined ? `FAKE_AGY_MODE=${q(ctl.mode)}` : '',
    ctl.record !== undefined ? `FAKE_AGY_RECORD=${q(ctl.record)}` : '',
    ctl.badModel !== undefined ? `FAKE_AGY_BADMODEL=${q(ctl.badModel)}` : '',
  ].filter(Boolean);
  fs.writeFileSync(file, `${lines.join('\n')}\n`);
}
