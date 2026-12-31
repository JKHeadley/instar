// Run after local push blocks and before external lookups. Emit a warning only on final success.
export const DEPLOYMENT_COHERENCE_GUARD = String.raw`# Deployment coherence. Defer advisory output until the other rules have finished.
COHERENCE_NOTICE=""
coherence_self_check() {
  # A hook has a single JSON output. Preserve both checks, even with quotes or newlines in the identity.
  node -e '
    const identity = require("node:fs").readFileSync(0, "utf8");
    const message = "=== SELF-VERIFICATION REQUIRED === Check necessity, consequences, alternatives and intent before proceeding with " + process.argv[1] + ". Identity: " + identity;
    console.log(JSON.stringify({decision:"approve", additionalContext:message, ...JSON.parse("{" + process.argv[2] + "}")}));
  ' -- "$1" "$COHERENCE_NOTICE"
}
COHERENCE_PUBLISH_PATTERN='git push|npm publish'
COHERENCE_DEPLOY_PATTERN='vercel deploy|vercel --prod|npx wrangler deploy|fly deploy|railway up'
coherence_matches() {
  printf '%s\n' "$INPUT" | grep -qiE -e "$1" || return 1
  # Only a definite data verdict clears a text match. Failure or an absent
  # classifier retains the check, including on hosts without Python.
  if guard_anchor_verdict "$1" >/dev/null 2>&1; then return 1; fi
  return 0
}
COHERENCE_ACTION=""
if coherence_matches "$COHERENCE_PUBLISH_PATTERN"; then
  COHERENCE_ACTION=git-push
elif coherence_matches "$COHERENCE_DEPLOY_PATTERN"; then
  COHERENCE_ACTION=deploy
fi
if [ -n "$COHERENCE_ACTION" ]; then
  ACTION="$COHERENCE_ACTION"
  # The command may run in a worktree with no agent configuration.
  DEPLOY_STATE="$INSTAR_DIR"
  if [ -n "$INSTAR_AGENT_HOME" ]; then
    DEPLOY_STATE="$INSTAR_AGENT_HOME/.instar"
  else
    case "$0" in
      */.instar/hooks/instar/dangerous-command-guard.sh|.instar/hooks/instar/dangerous-command-guard.sh)
        DEPLOY_STATE=$(CDPATH= cd -P "$(dirname "$0")/../.." && pwd -P) || exit 2 ;;
    esac
  fi
  # Keep the request code in the hook. Plain setup needs no shadow installation.
  check_deployment() {
    node --input-type=module - "$DEPLOY_STATE" "$ACTION" 2>/dev/null <<'INSTAR_COHERENCE'
// Governed by: Verify the State, Not Its Symbol. Only the local server can clear a deployment.
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';


// Codex gives the entire shell hook five seconds. Leave room for the remaining
// command rules and share one budget across the vault, transport and retry.
const deadline = performance.now() + 3200;
function remaining() {
  const ms = Math.floor(deadline - performance.now());
  if (ms < 1) throw new Error('Deployment check deadline reached');
  return ms;
}

function currentToken(dir) {
  // lint-allow-sync-spawn: This short-lived hook CLI reads a credential before requesting a decision. Its bounded wait runs outside the server event loop.
  const result = spawnSync(process.execPath, [resolve(dir, 'scripts/secret-get.mjs'), 'authToken', '--pipe-fd3'], {
    cwd: resolve(dir, '..'), timeout: Math.min(3000, remaining()), killSignal: 'SIGKILL', maxBuffer: 8192, stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
  });
  return result.status === 0 ? result.output[3]?.toString().trim() ?? '' : '';
}

function readVerdict(body) {
  try {
    const reply = JSON.parse(body);
    if (reply?.recommendation === 'proceed' && reply.passed === true) return 'proceed';
    if (reply?.recommendation === 'warn' && reply.passed === false) return 'warn';
    if (reply?.recommendation === 'block') return 'block';
  } catch {
    return 'unavailable';
  }
  return 'unavailable';
}

function check(port, token, body) {
  return new Promise(resolveVerdict => {
    const limit = AbortSignal.timeout(remaining());
    // Direct loopback only. Never follow redirects, consult proxy settings, or echo the response.
    const req = request({
      hostname: '127.0.0.1', port, path: '/coherence/check', method: 'POST', agent: false,
      signal: limit,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    }, res => {
      if (res.statusCode !== 200) {
        resolveVerdict(res.statusCode === 401 || res.statusCode === 403 ? 'refused' : 'unavailable');
        res.destroy();
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        data += chunk;
        if (data.length > 65536) {
          resolveVerdict('unavailable');
          res.destroy();
        }
      });
      res.on('error', () => resolveVerdict('unavailable'));
      res.on('end', () => resolveVerdict(res.complete ? readVerdict(data) : 'unavailable'));
    });
    req.on('error', (err) => {
      // No answer at all: nobody listens there, or the whole time passed. An answer that began, even with half a head,
      // is no silence. That and everything else stays a failed check.
      resolveVerdict(req.socket?.bytesRead > 0 ? 'unavailable' : limit.aborted ? 'timeout' : err.code === 'ECONNREFUSED' ? 'offline' : err.code === 'ECONNRESET' ? 'reset' : 'unavailable');
    });
    req.end(body);
  });
}

async function run() {
  const [, , dir, action] = process.argv;
  const file = resolve(dir, 'config.json');
  // A clone can track the guard while ignoring local configuration. A broken link
  // or unreadable file is a configured installation with a problem.
  try {
    lstatSync(file);
  } catch (error) {
    return error.code === 'ENOENT' && !process.env.INSTAR_AGENT_HOME ? 'unconfigured' : 'unavailable';
  }
  const config = JSON.parse(readFileSync(file, 'utf8'));
  if (!config || typeof config !== 'object' || Array.isArray(config)) return 'unavailable';
  const port = config.port === undefined ? 4040 : config.port;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return 'unavailable';
  const topic = process.env.INSTAR_TELEGRAM_TOPIC;
  if (topic && (!/^\d+$/.test(topic) || !Number.isSafeInteger(Number(topic)))) return 'unavailable';
  const body = JSON.stringify({ action, context: topic ? { topicId: Number(topic) } : {} });
  // A deliberately blank or memory-scoped session must not acquire the agent's authority.
  const session = process.env.INSTAR_AUTH_TOKEN;
  if (session === '' || session?.startsWith('mps_')) return 'unavailable';
  const held = session || (typeof config.authToken === 'string' ? config.authToken : '');
  const token = held || currentToken(dir);
  if (!token.trim()) return 'unavailable';
  const first = await check(port, token, body);
  if (first === 'refused' && held) {
    const fresh = currentToken(dir);
    const second = fresh && fresh !== token ? await check(port, fresh, body) : 'refused';
    // The server did refuse this session: its silence afterwards does not take that back.
    return ['offline', 'reset', 'timeout'].includes(second) ? 'refused' : second;
  }
  if (first === 'offline' || first === 'reset') {
    await delay(Math.min(150, remaining()));
    return check(port, token, body);
  }
  return first;
}

// An early exit or interrupted read must never look like approval.
run().then(result => process.stdout.write(result)).catch(() => { process.exitCode = 2; });
INSTAR_COHERENCE
  }
  VERDICT=$(check_deployment) || VERDICT=unavailable
  case "$VERDICT" in
    proceed) ;;
    unconfigured) COHERENCE_NOTICE='"hookSpecificOutput":{"hookEventName":"PreToolUse","additionalContext":"No agent is set up here, so the deployment check did not run. Verify the project and destination."}' ;;
    warn) COHERENCE_NOTICE='"hookSpecificOutput":{"hookEventName":"PreToolUse","additionalContext":"The deployment check returned a warning. Verify the project name and destination before proceeding."}' ;;
    offline|timeout)
      # Only our own server is silent. That says nothing against this command, so it goes on, with a notice and a record.
      guard_log_pass "deployment check: server $VERDICT"
      COHERENCE_NOTICE='"hookSpecificOutput":{"hookEventName":"PreToolUse","additionalContext":"The deployment check did not run, because the local server did not answer. Verify the project and destination before proceeding."}' ;;
    block) echo "BLOCKED: The project check refused this command. Verify the project and destination." >&2; exit 2 ;;
    *) echo "BLOCKED: The deployment check could not run. Check the agent configuration and try again when the server answers." >&2; exit 2 ;;
  esac
fi
`;
