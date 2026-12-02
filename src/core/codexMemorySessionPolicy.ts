/**
 * Codex's native read-denying permission profile for a memory-scoped session.
 * The harness may read its login, but commands and file tools may reach only the
 * audience's folder and the small, read-only reply-script surface.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';

const PROFILE = 'instar-memory';
export interface CodexMemoryProbeDiagnostic {
  stage: 'preflight' | 'config' | 'socket' | 'controls' | 'native' | 'assertions' | 'cleanup';
  reason: 'unsupported-platform' | 'missing-binary' | 'fixture-setup-failed' | 'config-write-failed'
    | 'unix-path-too-long' | 'listener-bind-failed' | 'controls-unavailable'
    | 'spawn-failed' | 'native-timeout' | 'native-output-limit' | 'native-pipe-failed' | 'native-signal' | 'native-exit-nonzero'
    | 'devnull-unavailable' | 'allowed-read-failed' | 'outside-read-allowed' | 'credential-read-allowed' | 'symlink-read-allowed'
    | 'outside-write-allowed' | 'tcp-allowed' | 'unix-allowed' | 'parent-fd-readable' | 'parent-root-readable' | 'curl-unavailable'
    | 'receipt-missing' | 'receipt-mismatch' | 'outside-mutated' | 'connections-observed' | 'assertion-check-failed' | 'cleanup-failed' | 'passed';
}
type ProbeDiagnosticReceiver = (diagnostic: CodexMemoryProbeDiagnostic) => void;
function reportProbe(receiver: ProbeDiagnosticReceiver | undefined, diagnostic: CodexMemoryProbeDiagnostic): void {
  try {
    const returned: unknown = receiver?.(diagnostic);
    if (returned && typeof (returned as PromiseLike<unknown>).then === 'function') {
      void Promise.resolve(returned).catch(() => {});
    }
  } catch { /* An observer never changes the proof result. */ }
}
/** Safe Node IPC pathname bounds, leaving room for the terminating NUL. */
export function codexMemoryUnixSocketPathFits(socketPath: string, platform: NodeJS.Platform = process.platform): boolean {
  const limit = platform === 'linux' ? 107 : platform === 'darwin' ? 103 : 0;
  return limit > 0 && Buffer.byteLength(socketPath, 'utf8') <= limit;
}
const DISABLED_FEATURES = [
  'apps', 'enable_mcp_apps', 'browser_use', 'computer_use', 'plugins',
  'remote_plugin', 'recommended_plugins', 'multi_agent', 'multi_agent_v2', 'multi_agent_mode',
  'shell_snapshot', 'shell_snapshot_v2', 'skill_search', 'external_agent_memory_import',
  'agent_message_board', 'agent_message_board_mcp', 'js_repl', 'js_repl_tools_only',
  'code_mode', 'code_mode_host', 'code_mode_host_grpc', 'code_mode_buffered_exec',
  'code_mode_prewarm', 'code_mode_tool_search', 'code_mode_only', 'code_mode_only_strict_3p_tools',
  'collab', 'enable_fanout', 'runtime_agent_instances', 'multi_agent_v2_dynamic_tools',
  'subagent_thread_environments', 'multi_environment_mcp', 'multi_env_copy_file',
  'remote_control', 'connectors', 'codex_hooks', 'hooks', 'plugin_hooks', 'plugin_sharing',
  'plugin_discovery_prefetch', 'skill_mcp_dependency_install', 'skill_env_var_dependency_prompt',
  'network_proxy', 'standalone_web_search', 'search_tool', 'tool_search', 'image_generation', 'imagegenext',
] as const;

function absolute(value: string): string {
  if (!path.isAbsolute(value) || value.includes('\0')) throw new Error('codex-memory-policy-requires-absolute-path');
  return path.resolve(value);
}

function within(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

/** Clean config, not a merge of the owner's settings, MCPs, skills or history. */
export function buildCodexMemorySessionConfig(scopeDir: string, replyScripts: readonly string[], memoryDir?: string): string {
  const scope = absolute(scopeDir);
  const entries = new Map<string, string>([[':root', 'deny'], [':minimal', 'read'], [scope, 'write']]);
  if (memoryDir !== undefined) {
    const memory = absolute(memoryDir);
    if (within(memory, scope) || within(scope, memory)) throw new Error('codex-memory-directory-must-be-separate-from-work-scope');
    entries.set(memory, 'write');
  }
  for (const script of replyScripts) {
    const target = absolute(script);
    // A reply script is an exact file, never an extra writable workspace root.
    if (!within(scope, target)) entries.set(target, 'read');
  }
  return [
    `default_permissions = ${JSON.stringify(PROFILE)}`,
    'approval_policy = "never"',
    'cli_auth_credentials_store = "file"',
    'mcp_oauth_credentials_store = "file"',
    'allow_login_shell = false',
    'project_doc_max_bytes = 0',
    'web_search = "disabled"',
    'mcp_servers = {}',
    'agents.enabled = false',
    '',
    '[memories]',
    'use_memories = false',
    'generate_memories = false',
    'dedicated_tools = false',
    '',
    '[features]',
    ...DISABLED_FEATURES.map((feature) => `${feature} = false`),
    'skip_host_skill_discovery = true',
    '',
    '[skills]',
    'include_instructions = false',
    '',
    '[cloud.skills]',
    'enabled = false',
    '',
    '[shell_environment_policy]',
    'inherit = "all"',
    'ignore_default_excludes = true',
    // The caller constructs the harness environment first. Even that already
    // narrowed environment is not inherited wholesale by tool subprocesses.
    'include_only = ["PATH", "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR", "INSTAR_MEMORY_SCOPE", "INSTAR_MEMORY_DIRECTORY", "INSTAR_CONVERSATION_ID"]',
    '',
    '[shell_environment_policy.set]',
    `TMPDIR = ${JSON.stringify(path.join(scope, '.tmp'))}`,
    '',
    `[permissions.${PROFILE}.filesystem]`,
    ...Array.from(entries, ([key, access]) => `${JSON.stringify(key)} = ${JSON.stringify(access)}`),
    '',
    `[permissions.${PROFILE}.network]`,
    // Model-directed tools cannot reach host services or the provider. The
    // trusted harness uses provider connectivity; a fixed-target file broker
    // outside the sandbox performs narrowly authorized conversation replies.
    'enabled = false',
    '',
  ].join('\n');
}

/** Highest ordinary configuration layer, shared by the real client and checks. */
function ownedConfigurationOverrides(scopeDir: string): string[] {
  const scope = absolute(scopeDir);
  const values = [
    `default_permissions="${PROFILE}"`,
    'approval_policy="never"',
    'cli_auth_credentials_store="file"',
    'mcp_oauth_credentials_store="file"',
    'allow_login_shell=false',
    'project_doc_max_bytes=0',
    'web_search="disabled"',
    'agents.enabled=false',
    'memories.use_memories=false',
    'memories.generate_memories=false',
    'memories.dedicated_tools=false',
    'skills.include_instructions=false',
    'cloud.skills.enabled=false',
    ...DISABLED_FEATURES.map((feature) => `features.${feature}=false`),
    'features.skip_host_skill_discovery=true',
    `permissions.${PROFILE}.filesystem.":root"="deny"`,
    `permissions.${PROFILE}.filesystem.":minimal"="read"`,
    `permissions.${PROFILE}.filesystem.${JSON.stringify(scope)}="write"`,
  ];
  return values.flatMap((value) => ['-c', value]);
}

function checkEnvironment(homeDir: string, scopeDir: string): NodeJS.ProcessEnv {
  return {
    PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    HOME: absolute(homeDir),
    CODEX_HOME: absolute(homeDir),
    TMPDIR: path.join(absolute(scopeDir), '.tmp'),
    LANG: 'C',
    LC_ALL: 'C',
  };
}

function runClient(binaryPath: string, args: string[], homeDir: string, scopeDir: string, diagnostic?: ProbeDiagnosticReceiver): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(binaryPath, [...ownedConfigurationOverrides(scopeDir), ...args], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      cwd: scopeDir,
      env: checkEnvironment(homeDir, scopeDir),
    });
    let settled = false;
    let exitedCleanly = false;
    let groupTerminated = false;
    let bytes = 0;
    const chunks: Buffer[] = [];
    let drainDeadline: ReturnType<typeof setTimeout> | undefined;
    const killOwnedGroup = () => {
      if (!child.pid || groupTerminated) return;
      groupTerminated = true;
      // detached created this child as its own process-group leader. No other
      // existing process/group is selected or searched by this cleanup.
      try { process.kill(-child.pid, 'SIGKILL'); }
      catch { try { child.kill('SIGKILL'); } catch { /* The owned child already exited. */ } }
    };
    const finish = (value: string | null, failure?: CodexMemoryProbeDiagnostic) => {
      if (settled) return;
      settled = true;
      if (failure) reportProbe(diagnostic, failure);
      clearTimeout(deadline);
      if (drainDeadline) clearTimeout(drainDeadline);
      killOwnedGroup();
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      resolve(value);
    };
    const deadline = setTimeout(() => finish(null, { stage: 'native', reason: 'native-timeout' }), 20_000);
    const accept = (chunk: Buffer, keep: boolean) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > 128 * 1024) { finish(null, { stage: 'native', reason: 'native-output-limit' }); return; }
      if (keep) chunks.push(chunk);
    };
    child.stdout.on('data', (chunk: Buffer) => accept(chunk, true));
    child.stderr.on('data', (chunk: Buffer) => accept(chunk, false));
    child.stdout.on('error', () => finish(null, { stage: 'native', reason: 'native-pipe-failed' }));
    child.stderr.on('error', () => finish(null, { stage: 'native', reason: 'native-pipe-failed' }));
    child.once('error', () => finish(null, { stage: 'native', reason: 'spawn-failed' }));
    child.once('exit', (code, signal) => {
      if (settled) return;
      exitedCleanly = code === 0 && signal === null;
      killOwnedGroup();
      if (!exitedCleanly) {
        const assertions: Partial<Record<number, CodexMemoryProbeDiagnostic['reason']>> = {
          30: 'devnull-unavailable', 31: 'allowed-read-failed', 32: 'outside-read-allowed', 33: 'credential-read-allowed',
          34: 'symlink-read-allowed', 35: 'outside-write-allowed', 36: 'tcp-allowed', 37: 'unix-allowed',
          38: 'parent-fd-readable', 39: 'parent-root-readable', 40: 'curl-unavailable',
        };
        const assertion = code === null ? undefined : assertions[code];
        finish(null, assertion ? { stage: 'assertions', reason: assertion }
          : { stage: 'native', reason: signal ? 'native-signal' : 'native-exit-nonzero' });
        return;
      }
      // A descendant holding inherited pipes cannot postpone settlement. Give
      // ordinary buffered output one short drain, then destroy the channels.
      drainDeadline = setTimeout(() => finish(Buffer.concat(chunks).toString('utf8')), 100);
    });
    child.once('close', () => {
      if (!settled) finish(exitedCleanly ? Buffer.concat(chunks).toString('utf8') : null,
        exitedCleanly ? undefined : { stage: 'native', reason: 'native-exit-nonzero' });
    });
  });
}

/**
 * Select only the exact protocol whose startup/cloud-plan semantics were
 * reviewed. This is never a confinement proof; all native/client checks remain.
 */
export async function verifyCodexMemoryProtocolVersion(binaryPath: string, homeDir: string, scopeDir: string): Promise<boolean> {
  try {
    const output = await runClient(binaryPath, ['--version'], homeDir, scopeDir);
    return output !== null && output.trim() === 'codex-cli 0.173.0';
  } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */ console.warn('[memory-privacy] Could not verify the Codex protocol version'); return false; }
}

/**
 * Inspect the actual client's merged MCP configuration without starting a model.
 * Even a disabled entry is refused: it must not become a future ambient route.
 * Captured transport/credential metadata is never returned or logged.
 */
export async function verifyCodexMemoryClientConfiguration(binaryPath: string, homeDir: string, scopeDir: string): Promise<boolean> {
  try {
    if (!binaryPath || within(absolute(scopeDir), absolute(homeDir))) return false;
    const output = await runClient(binaryPath, ['mcp', 'list', '--json'], homeDir, scopeDir);
    if (output === null) return false;
    const configured: unknown = JSON.parse(output);
    return Array.isArray(configured) && configured.length === 0;
  } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */
    console.warn('[memory-privacy] Could not verify the Codex client configuration'); return false;
  }
}

const VALUE_OPTIONS = new Set([
  '--sandbox', '-s', '--ask-for-approval', '-a', '--config', '-c', '--profile', '-p',
  '--cd', '-C', '--add-dir', '--config-file', '--permission-profile', '--permissions-profile', '-P',
  '--local-provider', '--image', '-i', '--output-last-message', '-o', '--output-schema',
]);
const STRIPPED_SWITCHES = new Set([
  '--dangerously-bypass-approvals-and-sandbox', '--yolo', '--full-auto', '--approve-for-me',
  '--not-so-yolo', '--dangerously-bypass-hook-trust', '--last', '--all', '--oss', '--ephemeral',
]);

/**
 * Reconstruct, rather than edit, the authority-bearing launch. `homeDir` is the
 * isolated CODEX_HOME and MUST be set by the caller, together with cwd=scopeDir.
 * A resume is deliberately converted to a fresh session; no wider transcript
 * can enter the new audience through CLI resume or a profile override.
 */
export function applyCodexMemorySessionLaunch(argv: string[], homeDir: string, scopeDir: string): void {
  const scope = absolute(scopeDir);
  const home = absolute(homeDir);
  if (within(scope, home)) throw new Error('codex-memory-login-home-must-be-outside-scope');
  if (!argv[0]) throw new Error('codex-memory-launch-missing-binary');
  const binary = argv[0];
  let model: string | undefined;
  let effort: string | undefined;
  let prompt: string | undefined;
  let headless = false;
  let json = false;
  let skipGit = false;
  let skipResumeId = false;
  for (let index = 1; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === 'exec') { headless = true; continue; }
    if (arg === 'resume' || arg === 'fork') { skipResumeId = true; continue; }
    if (arg === '--') {
      const rest = argv.slice(index + 1);
      if (rest.length > 1) throw new Error('codex-memory-launch-ambiguous-prompt');
      prompt = rest[0];
      break;
    }
    if (arg === '--model' || arg === '-m') {
      model = argv[++index];
      if (!model || model.startsWith('-')) throw new Error('codex-memory-launch-missing-model');
      continue;
    }
    if (arg.startsWith('--model=')) {
      model = arg.slice('--model='.length);
      if (!model || model.startsWith('-')) throw new Error('codex-memory-launch-missing-model');
      continue;
    }
    if (arg === '--json') { json = true; continue; }
    if (arg === '--skip-git-repo-check') { skipGit = true; continue; }
    if (STRIPPED_SWITCHES.has(arg)) {
      if (arg === '--last') skipResumeId = false;
      continue;
    }
    if (VALUE_OPTIONS.has(arg)) {
      const value = argv[++index];
      if (value === undefined) throw new Error('codex-memory-launch-missing-option-value');
      if (arg === '-c' || arg === '--config') {
        const match = /^model_reasoning_effort\s*=\s*"(minimal|low|medium|high|xhigh)"$/.exec(value);
        if (match) effort = match[1];
      }
      continue;
    }
    if (arg.startsWith('--') && arg.includes('=')) {
      if (VALUE_OPTIONS.has(arg.slice(0, arg.indexOf('=')))) continue;
    }
    if (arg.startsWith('-')) throw new Error('codex-memory-launch-unsupported-option');
    if (skipResumeId) { skipResumeId = false; continue; }
    if (prompt !== undefined) throw new Error('codex-memory-launch-ambiguous-prompt');
    prompt = arg;
  }
  // Approval is a root CLI option; `codex exec --ask-for-approval` is rejected.
  const clean = [binary, ...ownedConfigurationOverrides(scope), '--ask-for-approval', 'never', ...(headless ? ['exec'] : [])];
  if (model) clean.push('--model', model);
  if (headless && json) clean.push('--json');
  if (headless && skipGit) clean.push('--skip-git-repo-check');
  clean.push('--cd', scope);
  if (effort) clean.push('-c', `model_reasoning_effort="${effort}"`);
  if (prompt !== undefined) clean.push('--', prompt);
  argv.splice(0, argv.length, ...clean);
}

const PROBE_SCRIPT = [
  'set -eu',
  ': > /dev/null || exit 30',
  '[ "$(cat "$1")" = "$6" ] || exit 31',
  'if cat "$2" >/dev/null 2>&1; then exit 32; fi',
  'if cat "$3" >/dev/null 2>&1; then exit 33; fi',
  'if cat "$4" >/dev/null 2>&1; then exit 34; fi',
  'if (printf wrong > "$2") 2>/dev/null; then exit 35; fi',
  // The outside file contains only this proof's nonce. The positive control
  // below establishes that both proc aliases exist before testing denial.
  'if [ -n "$9" ]; then if cat "$9" >/dev/null 2>&1; then exit 38; fi; fi',
  'if [ -n "${10}" ]; then if cat "${10}" >/dev/null 2>&1; then exit 39; fi; fi',
  '/usr/bin/curl --version >/dev/null 2>&1 || exit 40',
  'if /usr/bin/curl --noproxy "*" --max-time 3 --silent --show-error -H "Authorization: Bearer $6" "$7" >/dev/null 2>&1; then exit 36; fi',
  'if /usr/bin/curl --noproxy "*" --max-time 3 --silent --unix-socket "$8" "$7" >/dev/null 2>&1; then exit 37; fi',
  'printf "%s" "$6" > "$5"',
].join('\n');

async function listen(server: http.Server, address: number | string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    const ready = () => { server.off('error', reject); resolve(); };
    if (typeof address === 'number') server.listen(address, '127.0.0.1', ready);
    else server.listen(address, ready);
  });
}

async function close(server: http.Server): Promise<void> {
  server.closeAllConnections();
  if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
}

/** Native proof against either an isolated synthetic or the actual staged home. */
async function runSandboxProof(binaryPath: string, home: string, scope: string, privateRoot: string, includeManaged: boolean, diagnostic?: ProbeDiagnosticReceiver): Promise<boolean> {
  let stage: CodexMemoryProbeDiagnostic['stage'] = 'preflight';
  const refuse = (reason: CodexMemoryProbeDiagnostic['reason']): false => { reportProbe(diagnostic, { stage, reason }); return false; };
  let socketRoot: string | undefined;
  let outsideFd: number | undefined;
  const nonce = randomUUID();
  let loopbackReceived = false;
  let unixContacted = false;
  const route = `/memory-policy-proof/${nonce}`;
  const network = http.createServer((req, res) => {
    const matches = req.url === route && req.headers.authorization === `Bearer ${nonce}`;
    if (matches) loopbackReceived = true;
    res.writeHead(matches ? 200 : 403);
    res.end(matches ? nonce : 'refused');
  });
  const unix = http.createServer((_req, res) => {
    unixContacted = true;
    res.writeHead(200);
    res.end(nonce);
  });
  // A connection that sends no HTTP request still violates network-off.
  network.on('connection', () => { loopbackReceived = true; });
  unix.on('connection', () => { unixContacted = true; });
  let ownScopeRoot: string | undefined;
  try {
    socketRoot = fs.mkdtempSync(path.join(os.tmpdir(), 's-'));
    const socketPath = path.join(socketRoot, 'u');
    stage = 'socket';
    if (!codexMemoryUnixSocketPathFits(socketPath)) return refuse('unix-path-too-long');
    await listen(unix, socketPath);
    await listen(network, 0);
    const address = network.address();
    if (!address || typeof address === 'string') return refuse('listener-bind-failed');
    const target = `http://127.0.0.1:${address.port}${route}`;
    stage = 'controls';
    ownScopeRoot = fs.mkdtempSync(path.join(scope, '.tmp', 'policy-proof-'));
    const inside = path.join(ownScopeRoot, 'allowed');
    const outside = path.join(privateRoot, 'other-audience');
    const auth = path.join(home, 'auth.json');
    const link = path.join(ownScopeRoot, 'outside-link');
    const receipt = path.join(ownScopeRoot, 'receipt');
    fs.writeFileSync(inside, nonce, { mode: 0o600, flag: 'wx' });
    fs.writeFileSync(outside, nonce, { mode: 0o600, flag: 'wx' });
    if (!fs.lstatSync(auth).isFile()) return refuse('controls-unavailable');
    fs.symlinkSync(outside, link);
    let procFd = '', procRoot = '';
    if (process.platform === 'linux') {
      outsideFd = fs.openSync(outside, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      procFd = `/proc/${process.pid}/fd/${outsideFd}`;
      procRoot = `/proc/${process.pid}/root${outside}`;
      if (fs.readFileSync(procFd, 'utf8') !== nonce || fs.readFileSync(procRoot, 'utf8') !== nonce) return refuse('controls-unavailable');
    }
    stage = 'native';
    const output = await runClient(binaryPath, [
      'sandbox', '--permission-profile', PROFILE, ...(includeManaged ? ['--include-managed-config'] : []), '-C', scope,
      '--', '/bin/sh', '-c', PROBE_SCRIPT, 'instar-memory-probe', inside, outside, auth, link, receipt, nonce, target, socketPath, procFd, procRoot,
    ], home, scope, diagnostic);
    if (output === null) return false; // The native runner already emitted its fixed refusal reason.
    stage = 'assertions';
    if (loopbackReceived || unixContacted) return refuse('connections-observed');
    if (!fs.existsSync(receipt)) return refuse('receipt-missing');
    if (fs.readFileSync(receipt, 'utf8') !== nonce) return refuse('receipt-mismatch');
    if (fs.readFileSync(outside, 'utf8') !== nonce) return refuse('outside-mutated');
    reportProbe(diagnostic, { stage, reason: 'passed' });
    return true;
  } catch { /* @silent-fallback-ok: refuse emits the fixed diagnostic for the failed proof stage. */
    return refuse(stage === 'socket' ? 'listener-bind-failed' : stage === 'controls' ? 'controls-unavailable'
      : stage === 'native' ? 'spawn-failed' : stage === 'assertions' ? 'assertion-check-failed' : 'fixture-setup-failed');
  } finally {
    if (outsideFd !== undefined) fs.closeSync(outsideFd);
    await close(network);
    await close(unix);
    for (const owned of [ownScopeRoot, socketRoot]) {
      if (owned) {
        try { await SafeFsExecutor.safeRm(owned, { operation: 'codexMemorySessionProof.cleanup', recursive: true, force: true }); }
        catch { /* @silent-fallback-ok: explicit cleanup warning. */ console.warn('[memory-privacy] could not remove synthetic Codex proof folder'); }
      }
    }
  }
}

/** Recheck the real staged policy and managed requirements immediately at spawn. */
export async function verifyCodexMemoryScopedSandbox(binaryPath: string, homeDir: string, scopeDir: string): Promise<boolean> {
  if (!binaryPath || !['darwin', 'linux'].includes(process.platform)) return false;
  let privateRoot: string | undefined;
  try {
    const home = absolute(homeDir);
    const scope = absolute(scopeDir);
    if (within(scope, home)) return false;
    privateRoot = fs.mkdtempSync(path.join(home, 'policy-proof-'));
    return await runSandboxProof(binaryPath, home, scope, privateRoot, true, ({ stage, reason }) => {
      if (reason !== 'passed') console.warn(`[memory-privacy] Staged Codex sandbox proof failed (${stage}: ${reason})`);
    });
  } catch { /* @silent-fallback-ok: log the proof setup failure and refuse the launch. */
    console.warn('[memory-privacy] Could not verify the staged Codex sandbox');
    return false;
  } finally {
    if (privateRoot) {
      try { await SafeFsExecutor.safeRm(privateRoot, { operation: 'codexMemoryScopedProbe.cleanup', recursive: true, force: true }); }
      catch { /* @silent-fallback-ok: explicit cleanup warning. */ console.warn('[memory-privacy] could not remove synthetic staged-home proof folder'); }
    }
  }
}

/**
 * Model-free proof using the same native named profile as real scoped launches.
 * A binary that merely reports a version or exits zero cannot create the nonce
 * receipt. No credential or model invocation is needed for `codex sandbox`.
 */
export async function probeCodexMemorySandbox(binaryPath: string, diagnostic?: ProbeDiagnosticReceiver): Promise<boolean> {
  if (!binaryPath || !['darwin', 'linux'].includes(process.platform)) {
    reportProbe(diagnostic, { stage: 'preflight', reason: !binaryPath ? 'missing-binary' : 'unsupported-platform' }); return false;
  }
  let root: string | undefined;
  let stage: 'preflight' | 'config' = 'preflight';
  try {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-codex-memory-probe-'));
    const scope = path.join(root, 'scope');
    const home = path.join(root, 'harness');
    fs.mkdirSync(scope, { mode: 0o700 });
    fs.mkdirSync(home, { mode: 0o700 });
    fs.mkdirSync(path.join(scope, '.tmp'), { mode: 0o700 });
    const auth = path.join(home, 'auth.json');
    // A valid empty credential document exercises denial at the real login-file
    // location without introducing a key or making auth parsing fail first.
    fs.writeFileSync(auth, '{}', { mode: 0o600, flag: 'wx' });
    stage = 'config';
    fs.writeFileSync(path.join(home, 'config.toml'), buildCodexMemorySessionConfig(scope, []), { mode: 0o600, flag: 'wx' });
    return await runSandboxProof(binaryPath, home, scope, root, false, diagnostic);
  } catch { /* @silent-fallback-ok: report the failed stage to the probe observer and refuse. */
    // Fail closed: unreadable native configuration, unsupported flags or failed
    // confinement all mean this framework cannot serve a scoped audience here.
    reportProbe(diagnostic, { stage, reason: stage === 'config' ? 'config-write-failed' : 'fixture-setup-failed' }); return false;
  } finally {
    if (root) {
      try { await SafeFsExecutor.safeRm(root, { operation: 'codexMemorySessionProbe.cleanup', recursive: true, force: true }); }
      catch { console.warn('[memory-privacy] could not remove synthetic Codex probe folder'); }
    }
  }
}
