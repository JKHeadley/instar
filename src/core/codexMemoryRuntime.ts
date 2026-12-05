/**
 * Trusted stdio bridge for one Codex memory-scoped thread. Only this process
 * constructs app-server RPC. Model output and terminal input are never RPC.
 * Wire fields are pinned to openai/codex rust-v0.173.0 protocol/v2.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StringDecoder } from 'node:string_decoder';
import { MessagePort } from 'node:worker_threads';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { guardChildStdin } from './pipeErrorGuard.js';
import { CODEX_MEMORY_INSTRUCTIONS, prepareCodexMemoryHome } from './codexMemorySessionHome.js';
import { startCodexMemoryReplyBroker } from './codexMemoryReplyBroker.js';
import { verifyCodexMemoryAccountPolicy } from './codexMemoryAccountPolicy.js';
import { verifyCodexMemoryScopedSandbox, verifyCodexMemoryProtocolVersion } from './codexMemorySessionPolicy.js';

const PROFILE = 'instar-memory';
// A full-limit user item can expand sixfold when JSON-escaped by the native server.
const MAX_FRAME_BYTES = 2 * 1024 * 1024;
const MAX_INPUT_BYTES = 256 * 1024;
const MAX_QUEUE = 4;
const MAX_PAGES = 16;
const RPC_TIMEOUT_MS = 20_000;
const DISABLED_FEATURES = ['apps', 'enable_mcp_apps', 'browser_use', 'computer_use', 'plugins',
  'remote_plugin', 'recommended_plugins', 'multi_agent', 'multi_agent_v2', 'multi_agent_mode',
  'shell_snapshot', 'shell_snapshot_v2', 'skill_search', 'external_agent_memory_import',
  'agent_message_board', 'agent_message_board_mcp', 'js_repl', 'js_repl_tools_only',
  'code_mode', 'code_mode_host', 'code_mode_host_grpc', 'code_mode_buffered_exec', 'code_mode_prewarm',
  'code_mode_tool_search', 'code_mode_only', 'code_mode_only_strict_3p_tools', 'collab', 'enable_fanout',
  'runtime_agent_instances', 'multi_agent_v2_dynamic_tools', 'subagent_thread_environments',
  'multi_environment_mcp', 'multi_env_copy_file', 'remote_control', 'connectors', 'codex_hooks', 'hooks',
  'plugin_hooks', 'plugin_sharing', 'plugin_discovery_prefetch', 'skill_mcp_dependency_install',
  'skill_env_var_dependency_prompt', 'network_proxy', 'standalone_web_search', 'search_tool',
  'tool_search', 'image_generation', 'imagegenext'];

// Pinned rust-v0.173.0 common.rs notifications and item.rs payloads. Only
// capabilities admitted by this runtime are observable; extensions fail closed.
const ALLOWED_NOTIFICATIONS = new Set([
  'thread/started', 'thread/status/changed', 'thread/tokenUsage/updated',
  'turn/started', 'turn/completed', 'turn/diff/updated', 'turn/plan/updated',
  'item/started', 'item/completed', 'item/agentMessage/delta', 'item/plan/delta',
  'item/commandExecution/outputDelta', 'item/commandExecution/terminalInteraction',
  'item/fileChange/outputDelta', 'item/fileChange/patchUpdated',
  'item/reasoning/summaryTextDelta', 'item/reasoning/summaryPartAdded', 'item/reasoning/textDelta',
  'thread/compacted', 'account/rateLimits/updated', 'model/rerouted', 'model/verification',
  'turn/moderationMetadata', 'model/safetyBuffering/updated', 'warning', 'deprecationNotice',
]);
const ALLOWED_ITEM_TYPES = new Set([
  'userMessage', 'agentMessage', 'plan', 'reasoning', 'commandExecution',
  'fileChange', 'imageView', 'sleep', 'contextCompaction',
]);
export function assertCodexMemoryNotification(method: string, params: Record<string, unknown>): void {
  if (!ALLOWED_NOTIFICATIONS.has(method)) throw new RuntimeFailure('unreviewed-native-notification');
  if (method === 'item/started' || method === 'item/completed') {
    const item = record(params.item, 'missing-item');
    if (typeof item.type !== 'string' || !ALLOWED_ITEM_TYPES.has(item.type)) throw new RuntimeFailure('unexpected-capability');
    if (item.type === 'commandExecution' && (item.pluginId != null || item.scriptPath != null)) throw new RuntimeFailure('unexpected-plugin-command');
  }
}

type RecordValue = Record<string, unknown>;
export interface CodexMemoryRuntimeOptions { binaryPath: string; homeDir: string; scopeDir: string; memoryDir?: string; model?: string; audit?: CodexMemoryRuntimeAuditOptions }
/** Trusted fixture-only observation; never serialized into CLI or child environment. */
export interface CodexMemoryRuntimeAuditOptions {
  port: MessagePort;
  expectedCommandPresentation: string;
  expectedCwd: string;
  expectedFixtureOutput: string;
  expectedFinalText: string;
}
export type CodexMemoryRuntimeAuditContext = Pick<Partial<CodexMemoryNativeReply>,
  'inputId' | 'sessionId' | 'runtimeId' | 'threadId' | 'turnId' | 'itemId'>;
export type CodexMemoryRuntimeAuditEvent = Readonly<Record<string, string | number | boolean | null>>;
/**
 * The concrete MessagePort goes to a separate worker. This runtime never invokes
 * receiver code, awaits an acknowledgement, or treats port input as authority.
 */
export function createCodexMemoryRuntimeAudit(options?: CodexMemoryRuntimeAuditOptions): {
  event(kind: string, context?: CodexMemoryRuntimeAuditContext, details?: Record<string, string | number | boolean | null>): void;
  notification(method: string, params: Record<string, unknown>, context: CodexMemoryRuntimeAuditContext): void;
  close(): void;
} | undefined {
  if (!options) return undefined;
  try {
    if (!(options.port instanceof MessagePort)
      || typeof options.expectedCommandPresentation !== 'string' || options.expectedCommandPresentation.length > 4096
      || typeof options.expectedCwd !== 'string' || options.expectedCwd.length > 4096
      || typeof options.expectedFixtureOutput !== 'string' || options.expectedFixtureOutput.length > 4096
      || typeof options.expectedFinalText !== 'string' || options.expectedFinalText.length > 16_000) return undefined;
    // Copy primitive pins once; receiver mutations cannot change future matching.
    const port = options.port, command = options.expectedCommandPresentation, cwd = options.expectedCwd;
    const output = options.expectedFixtureOutput, final = options.expectedFinalText;
    let closed = false, count = 0, sequence = 0;
    const kinds = new Set(['child', 'ready', 'turn-response', 'command-completed', 'final-completed',
      'turn-completed', 'reply-prepared', 'input-completed', 'reply-outcome', 'audit-truncated']);
    const fields = new Set(['childPid', 'commandPresentationMatch', 'cwdMatch', 'outputMatch', 'fixtureOutput',
      'finalTextMatch', 'source', 'status', 'exitCode', 'successful', 'retired', 'policyVerified', 'mcpEmpty']);
    const event = (kind: string, context: CodexMemoryRuntimeAuditContext = {}, details: Record<string, string | number | boolean | null> = {}) => {
      if (closed || !kinds.has(kind)) return;
      // Bound this optional single-run diagnostic only; serving never stops when it fills.
      if (count >= 127) { kind = 'audit-truncated'; context = {}; details = {}; closed = true; }
      const captured: Record<string, string | number | boolean | null> = { kind, sequence: ++sequence };
      for (const key of ['inputId', 'sessionId', 'runtimeId', 'threadId', 'turnId', 'itemId'] as const) {
        if (safeIdentifier(context[key])) captured[key] = context[key]!;
      }
      for (const [key, value] of Object.entries(details)) {
        if (!fields.has(key)) continue;
        if (typeof value === 'boolean' || value === null || typeof value === 'number' && Number.isSafeInteger(value)) captured[key] = value;
        else if (typeof value === 'string' && value.length <= 4096) {
          // Arbitrary command/final/account bodies are never accepted, even by this emitter.
          if (key === 'fixtureOutput') { if (value === output && details.outputMatch === true) captured[key] = output; }
          else if (key === 'status' && ['sent', 'refused', 'unknown', 'completed', 'failed', 'interrupted', 'cancelled', 'declined', 'unrecognized'].includes(value)) captured[key] = value;
          else if (key === 'source' && ['agent', 'userShell', 'unifiedExecStartup', 'unifiedExecInteraction', 'unrecognized'].includes(value)) captured[key] = value;
        }
      }
      count++;
      try { MessagePort.prototype.postMessage.call(port, Object.freeze(captured)); }
      catch { closed = true; }
    };
    return Object.freeze({
      event,
      notification(method: string, params: Record<string, unknown>, context: CodexMemoryRuntimeAuditContext) {
        try {
          if (method === 'turn/completed') {
            const turn = record(params.turn, 'audit-turn');
            event('turn-completed', context, { successful: turn.status === 'completed' && turn.error == null,
              status: typeof turn.status === 'string' ? turn.status : 'unrecognized' });
          } else if (method === 'item/completed') {
            const item = record(params.item, 'audit-item');
            const itemContext = { ...context, ...(safeIdentifier(item.id) ? { itemId: item.id } : {}) };
            if (item.type === 'commandExecution') {
              const outputMatch = typeof item.aggregatedOutput === 'string' && item.aggregatedOutput === output;
              event('command-completed', itemContext, {
                commandPresentationMatch: item.command === command, cwdMatch: item.cwd === cwd, outputMatch,
                ...(outputMatch ? { fixtureOutput: output } : {}),
                source: typeof item.source === 'string' ? item.source : 'unrecognized',
                status: typeof item.status === 'string' ? item.status : 'unrecognized',
                exitCode: typeof item.exitCode === 'number' && Number.isSafeInteger(item.exitCode) ? item.exitCode : null,
              });
            } else if (item.type === 'agentMessage' && item.phase === 'final_answer') {
              event('final-completed', itemContext, { finalTextMatch: typeof item.text === 'string' && item.text === final });
            }
          }
        } catch { /* Observation never participates in custody, send authority or failures. */ }
      },
      close() {
        closed = true;
        try { MessagePort.prototype.close.call(port); } catch { /* A closed observer is unavailable, never authority. */ }
      },
    });
  } catch { return undefined; }
}

export interface CodexMemoryRuntimeRpc {
  request(method: string, params?: RecordValue | null): Promise<unknown>;
  notify(method: string, params: RecordValue): void;
  close(): Promise<void>;
}
class RuntimeFailure extends Error { constructor(reason: string) { super(`codex-memory-runtime:${reason}`); } }
function record(value: unknown, reason: string): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new RuntimeFailure(reason);
  return value as RecordValue;
}
function absolute(value: string): string {
  if (!path.isAbsolute(value) || value.includes('\0')) throw new RuntimeFailure('absolute-path-required');
  return path.resolve(value);
}
function within(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}
function emptyObject(value: unknown): boolean { return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0; }
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
function fingerprint(value: unknown): string { return createHash('sha256').update(stable(value)).digest('hex'); }

/** Fail closed on any policy shape that the bridge cannot verify. */
export function assertCodexMemoryRuntimeConfig(response: unknown, scopeDir: string, memoryDir?: string): string {
  const scope = absolute(scopeDir);
  const envelope = record(response, 'missing-config-envelope');
  const config = record(envelope.config, 'missing-effective-config');
  if (config.default_permissions !== PROFILE || config.approval_policy !== 'never'
    || config.cli_auth_credentials_store !== 'file' || config.mcp_oauth_credentials_store !== 'file'
    || config.allow_login_shell !== false || config.project_doc_max_bytes !== 0 || config.web_search !== 'disabled') {
    throw new RuntimeFailure('unsafe-effective-config');
  }
  // These schema fields can redirect authenticated harness I/O or preload files
  // before filesystem tool confinement applies. No ambient value is admitted.
  for (const field of ['model_instructions_file', 'experimental_compact_prompt_file', 'model_catalog_json',
    'notify', 'openai_base_url', 'chatgpt_base_url', 'sqlite_home', 'log_dir', 'experimental_thread_store',
    'experimental_realtime_start_instructions', 'experimental_realtime_webrtc_call_base_url',
    'experimental_realtime_ws_backend_prompt', 'experimental_realtime_ws_base_url',
    'experimental_realtime_ws_model', 'experimental_realtime_ws_startup_context', 'mcp_oauth_callback_url',
    'mcp_oauth_callback_port', 'responses_api_metadata', 'otel', 'rollout_trace', 'marketplaces',
    'code_mode', 'orchestrator', 'realtime', 'audio', 'daybreak', 'tools', 'tool_suggest']) {
    const value = config[field];
    if (value != null && value !== false && value !== '' && !(Array.isArray(value) && value.length === 0) && !emptyObject(value)) throw new RuntimeFailure('ambient-harness-side-effect');
  }
  const agents = record(config.agents, 'missing-agent-policy');
  if (agents.enabled !== false || Object.keys(agents).some((key) => key !== 'enabled')) throw new RuntimeFailure('ambient-agent-policy');
  if (config.instructions != null || config.compact_prompt != null) throw new RuntimeFailure('ambient-instructions');
  if (config.developer_instructions !== CODEX_MEMORY_INSTRUCTIONS) throw new RuntimeFailure('ambient-developer-instructions');
  if (config.model_provider != null && config.model_provider !== 'openai') throw new RuntimeFailure('unreviewed-model-provider');
  if (config.model_providers != null && !emptyObject(config.model_providers)) throw new RuntimeFailure('ambient-model-providers');
  if (!emptyObject(config.mcp_servers)) throw new RuntimeFailure('ambient-mcp-config');
  if (config.hooks != null && !emptyObject(config.hooks)) throw new RuntimeFailure('ambient-hooks');
  const features = record(config.features, 'missing-effective-features');
  for (const feature of DISABLED_FEATURES) if (features[feature] !== false) throw new RuntimeFailure('unproved-tool-feature');
  if (Object.keys(features).some((key) => !DISABLED_FEATURES.includes(key) && key !== 'skip_host_skill_discovery')) throw new RuntimeFailure('unreviewed-tool-feature');
  if (features.skip_host_skill_discovery !== true) throw new RuntimeFailure('host-skills-not-disabled');
  const memories = record(config.memories, 'missing-memory-policy');
  if (memories.use_memories !== false || memories.generate_memories !== false || memories.dedicated_tools !== false) throw new RuntimeFailure('ambient-memory');
  if (record(config.skills, 'missing-skill-policy').include_instructions !== false
    || record(record(config.cloud, 'missing-cloud-policy').skills, 'missing-cloud-skills').enabled !== false) throw new RuntimeFailure('ambient-skills');
  const selected = record(record(config.permissions, 'missing-permission-profiles')[PROFILE], 'missing-memory-profile');
  if (selected.extends != null || selected.credentials != null || selected.workspace_roots != null) throw new RuntimeFailure('unproved-profile-inheritance');
  const filesystem = record(selected.filesystem, 'missing-filesystem-policy');
  const memory = memoryDir === undefined ? undefined : absolute(memoryDir);
  if (memory && (within(memory, scope) || within(scope, memory))) throw new RuntimeFailure('nonseparate-memory-directory');
  if (Object.keys(filesystem).length !== (memory ? 4 : 3) || (memory !== undefined && filesystem[memory] !== 'write') || filesystem[':root'] !== 'deny'
    || filesystem[':minimal'] !== 'read' || filesystem[scope] !== 'write') throw new RuntimeFailure('unsafe-filesystem-policy');
  const network = record(selected.network, 'missing-network-policy');
  if (network.enabled !== false || Object.keys(network).some((key) => key !== 'enabled')) throw new RuntimeFailure('tool-network-enabled');
  const shell = record(config.shell_environment_policy, 'missing-shell-environment-policy');
  const allowed = new Set(['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'INSTAR_MEMORY_SCOPE', 'INSTAR_MEMORY_DIRECTORY', 'INSTAR_CONVERSATION_ID']);
  if (!Array.isArray(shell.include_only) || shell.include_only.some((key) => typeof key !== 'string' || !allowed.has(key))) throw new RuntimeFailure('credential-environment-inheritance');
  if (shell.inherit !== 'all' || shell.ignore_default_excludes !== true) throw new RuntimeFailure('unknown-shell-environment-policy');
  const set = record(shell.set, 'missing-fixed-temp-policy');
  if (Object.keys(set).length !== 1 || set.TMPDIR !== path.join(scope, '.tmp')) throw new RuntimeFailure('unsafe-tool-temp');
  return fingerprint(config);
}

/** Requirements may narrow this exact policy; unknown non-null requirements refuse. */
export function assertCodexMemoryRequirements(response: unknown): string {
  const envelope = record(response, 'missing-requirements-envelope');
  if (!Object.hasOwn(envelope, 'requirements')) throw new RuntimeFailure('unknown-requirements');
  if (envelope.requirements === null) return fingerprint(null);
  const requirements = record(envelope.requirements, 'unknown-requirements');
  for (const [key, value] of Object.entries(requirements)) {
    if (value == null) continue;
    if (key === 'defaultPermissions' && value === PROFILE) continue;
    if (key === 'cliAuthCredentialsStore' && value === 'file') continue;
    if (key === 'allowLoginShell' && value === false) continue;
    if (key === 'allowedApprovalPolicies' && Array.isArray(value) && value.includes('never')) continue;
    if (key === 'allowedPermissionProfiles' && record(value, 'unknown-profile-requirements')[PROFILE] === true) continue;
    if (key === 'featureRequirements' && Object.entries(record(value, 'unknown-feature-requirements')).every(([name, enabled]) => DISABLED_FEATURES.includes(name) && enabled === false)) continue;
    throw new RuntimeFailure('unreviewed-managed-requirements');
  }
  return fingerprint(requirements);
}

export function assertCodexMemoryThreadStart(response: unknown, scopeDir: string, homeDir: string, memoryDir?: string): string {
  const scope = absolute(scopeDir), home = absolute(homeDir);
  const value = record(response, 'missing-thread-start');
  const thread = record(value.thread, 'missing-thread');
  if (typeof thread.id !== 'string' || !/^[a-zA-Z0-9-]{1,128}$/.test(thread.id)) throw new RuntimeFailure('invalid-thread-id');
  if (value.cwd !== scope || thread.cwd !== scope || value.approvalPolicy !== 'never') throw new RuntimeFailure('unsafe-thread-start');
  const profile = record(value.activePermissionProfile, 'missing-active-profile');
  if (profile.id !== PROFILE || profile.extends != null) throw new RuntimeFailure('wrong-active-profile');
  const roots = new Set([scope, ...(memoryDir ? [absolute(memoryDir)] : [])]);
  if (!Array.isArray(value.runtimeWorkspaceRoots) || value.runtimeWorkspaceRoots.some((root) => !roots.has(String(root)))) throw new RuntimeFailure('wider-runtime-roots');
  if (!Array.isArray(value.instructionSources) || value.instructionSources.some((source) => typeof source !== 'string'
    || !path.isAbsolute(source) || !(within(scope, path.resolve(source)) || within(home, path.resolve(source))))) throw new RuntimeFailure('ambient-instruction-source');
  const sandbox = record(value.sandbox, 'missing-thread-sandbox');
  // A scoped cwd is implicit in the legacy workspace-write projection. Read
  // denial is verified from the actual named profile above, not this projection.
  if (sandbox.type !== 'workspaceWrite' || sandbox.networkAccess !== false || sandbox.excludeSlashTmp !== true
    || sandbox.excludeTmpdirEnvVar !== true || !Array.isArray(sandbox.writableRoots)
    || sandbox.writableRoots.some((root) => !roots.has(String(root)))) throw new RuntimeFailure('unsafe-thread-sandbox');
  return thread.id;
}

export function assertCodexMemoryMcpPage(response: unknown): string | null {
  const value = record(response, 'missing-mcp-inventory');
  if (!Array.isArray(value.data) || value.data.length !== 0) throw new RuntimeFailure('mcp-catalog-not-empty');
  // Pinned 0.173.0 serializes this Option without skip_serializing_if: the
  // terminal page explicitly carries null. Missing is an incomplete catalog.
  if (!Object.hasOwn(value, 'nextCursor')) throw new RuntimeFailure('missing-mcp-cursor');
  if (value.nextCursor === null) return null;
  if (typeof value.nextCursor !== 'string' || !value.nextCursor) throw new RuntimeFailure('invalid-mcp-cursor');
  return value.nextCursor;
}

export function codexMemoryChildEnvironment(options: Pick<CodexMemoryRuntimeOptions, 'homeDir' | 'scopeDir' | 'memoryDir'>): NodeJS.ProcessEnv {
  return {
    PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', HOME: absolute(options.homeDir), CODEX_HOME: absolute(options.homeDir),
    TMPDIR: path.join(absolute(options.scopeDir), '.tmp'),
    INSTAR_MEMORY_SCOPE: absolute(options.scopeDir),
    ...(options.memoryDir ? { INSTAR_MEMORY_DIRECTORY: absolute(options.memoryDir) } : {}), LANG: 'C', LC_ALL: 'C', TERM: 'xterm-256color',
  };
}

/** One verified process and one fresh thread, never a separate preflight CLI. */
export class CodexMemoryRuntimeController {
  threadId: string | null = null;
  private policy: string | null = null;
  constructor(private readonly rpc: CodexMemoryRuntimeRpc, private readonly options: CodexMemoryRuntimeOptions) {}
  private async readPolicy(): Promise<string> {
    const config = await this.rpc.request('config/read', { cwd: this.options.scopeDir, includeLayers: true });
    const requirements = await this.rpc.request('configRequirements/read', null);
    return `${assertCodexMemoryRuntimeConfig(config, this.options.scopeDir, this.options.memoryDir)}:${assertCodexMemoryRequirements(requirements)}`;
  }
  private async emptyCatalog(): Promise<void> {
    const cursors = new Set<string>(); let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      cursor = assertCodexMemoryMcpPage(await this.rpc.request('mcpServerStatus/list', { threadId: this.threadId, detail: 'full', cursor, limit: 100 }));
      if (cursor === null) return;
      if (cursors.has(cursor)) throw new RuntimeFailure('repeated-mcp-cursor');
      cursors.add(cursor);
    }
    throw new RuntimeFailure('mcp-inventory-incomplete');
  }
  async initialize(): Promise<string> {
    await this.rpc.request('initialize', { clientInfo: { name: 'instar_memory_runtime', version: '1.0.0' }, capabilities: { experimentalApi: true } });
    this.rpc.notify('initialized', {});
    const before = await this.readPolicy();
    const started = await this.rpc.request('thread/start', { cwd: this.options.scopeDir, approvalPolicy: 'never', ephemeral: true, ...(this.options.model ? { model: this.options.model } : {}) });
    this.threadId = assertCodexMemoryThreadStart(started, this.options.scopeDir, this.options.homeDir, this.options.memoryDir);
    const after = await this.readPolicy();
    if (before !== after) throw new RuntimeFailure('policy-changed-during-start');
    await this.emptyCatalog();
    this.policy = after;
    return this.threadId;
  }
  async verifyReplyBoundary(): Promise<void> {
    if (!this.threadId || !this.policy || await this.readPolicy() !== this.policy) throw new RuntimeFailure('policy-drift');
    await this.emptyCatalog();
  }
  async startTurn(text: string): Promise<string> {
    if (!this.threadId || !this.policy) throw new RuntimeFailure('thread-not-ready');
    if (!text || Buffer.byteLength(text) > MAX_INPUT_BYTES) throw new RuntimeFailure('input-out-of-bounds');
    if (await this.readPolicy() !== this.policy) throw new RuntimeFailure('policy-drift');
    await this.emptyCatalog();
    const value = record(await this.rpc.request('turn/start', { threadId: this.threadId, input: [{ type: 'text', text }] }), 'missing-turn-start');
    const turn = record(value.turn, 'missing-turn');
    if (typeof turn.id !== 'string' || !/^[a-zA-Z0-9-]{1,128}$/.test(turn.id)) throw new RuntimeFailure('invalid-turn-id');
    return turn.id;
  }
}

/** Initial production support is an unmanaged Linux host only. Checks precede auth loading. */
export function assertCodexMemoryUnmanagedHost(options: Pick<CodexMemoryRuntimeOptions, 'scopeDir' | 'homeDir' | 'memoryDir'>, platform: NodeJS.Platform = process.platform): void {
  if (platform !== 'linux') throw new RuntimeFailure('unproved-platform-managed-policy');
  const forbidden = ['/etc/codex/config.toml', '/etc/codex/requirements.toml', '/etc/codex/managed_config.toml'];
  for (const base of [absolute(options.scopeDir), absolute(options.homeDir)]) {
    let current = base;
    for (;;) {
      // The owned private home's own config is deliberately allowed.
      forbidden.push(path.join(current, '.codex', 'config.toml'));
      const parent = path.dirname(current); if (parent === current) break; current = parent;
    }
  }
  for (const file of new Set(forbidden)) {
    try { fs.lstatSync(file); throw new RuntimeFailure('ambient-host-policy'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  if (options.memoryDir) {
    const memory = absolute(options.memoryDir), scope = absolute(options.scopeDir), home = absolute(options.homeDir);
    if (within(memory, scope) || within(scope, memory) || within(memory, home) || within(home, memory)) throw new RuntimeFailure('nonseparate-memory-directory');
    const stat = fs.lstatSync(memory);
    if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(memory) !== memory || (stat.mode & 0o077) !== 0
      || (process.getuid && stat.uid !== process.getuid())) throw new RuntimeFailure('untrusted-memory-directory');
  }
}

class StdioRpc implements CodexMemoryRuntimeRpc {
  readonly child: ChildProcessWithoutNullStreams;
  readonly exited: Promise<void>;
  private sequence = 0; private buffer = ''; private closed = false;
  private readonly pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout }>();
  onNotification: (method: string, params: RecordValue) => void = (method, params) => {
    assertCodexMemoryNotification(method, params);
  };
  onFailure: (error: Error) => void = () => {};
  constructor(options: CodexMemoryRuntimeOptions) {
    assertCodexMemoryUnmanagedHost(options);
    this.child = spawn(absolute(options.binaryPath), ['app-server', '--stdio'], { cwd: absolute(options.scopeDir), env: codexMemoryChildEnvironment(options), stdio: ['pipe', 'pipe', 'pipe'] });
    this.exited = new Promise<void>((resolve) => { this.child.once('exit', resolve); this.child.once('error', () => resolve()); });
    guardChildStdin(this.child.stdin, 'codex-memory-runtime');
    const decoder = new StringDecoder('utf8');
    this.child.stdout.on('data', (chunk: Buffer) => {
      this.buffer += decoder.write(chunk);
      if (Buffer.byteLength(this.buffer) > MAX_FRAME_BYTES) { this.fail('protocol-frame-too-large'); return; }
      let end: number;
      while ((end = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, end); this.buffer = this.buffer.slice(end + 1);
        try {
          const frame = record(JSON.parse(line), 'malformed-protocol-frame');
          if (typeof frame.id === 'number' && this.pending.has(frame.id)) {
            const pending = this.pending.get(frame.id)!; this.pending.delete(frame.id); clearTimeout(pending.timer);
            if (frame.error) pending.reject(new RuntimeFailure('native-request-refused')); else pending.resolve(frame.result);
          } else if (frame.id !== undefined) { this.fail('unexpected-server-request'); return; }
          else if (typeof frame.method === 'string') this.onNotification(frame.method, record(frame.params ?? {}, 'invalid-notification'));
          else { this.fail('unknown-protocol-frame'); return; }
        } catch { this.fail('unverified-protocol-event'); return; }
      }
    });
    // Drain diagnostic bytes without retaining or relaying them: diagnostics
    // may contain credentials. A cumulative counter would impose an unrelated
    // lifetime limit on an otherwise healthy long-running conversation.
    this.child.stderr.resume();
    this.child.once('error', () => this.fail('native-process-unavailable'));
    this.child.once('exit', () => { if (!this.closed) this.fail('native-process-exited'); });
  }
  private fail(reason: string): void {
    if (this.closed) return;
    const error = new RuntimeFailure(reason);
    for (const item of this.pending.values()) { clearTimeout(item.timer); item.reject(error); }
    this.pending.clear(); this.onFailure(error); void this.close();
  }
  request(method: string, params: RecordValue | null = {}): Promise<unknown> {
    if (this.closed || this.pending.size >= 4) return Promise.reject(new RuntimeFailure('rpc-unavailable'));
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new RuntimeFailure('native-request-timeout')); this.fail('native-request-timeout'); }, RPC_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      this.child.stdin.write(JSON.stringify({ id, method, ...(params === null ? {} : { params }) }) + '\n', (error) => { if (error) this.fail('native-pipe-failed'); });
    });
  }
  notify(method: string, params: RecordValue): void { if (!this.closed) this.child.stdin.write(JSON.stringify({ method, params }) + '\n'); }
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    for (const item of this.pending.values()) { clearTimeout(item.timer); item.reject(new RuntimeFailure('runtime-closed')); }
    this.pending.clear(); this.child.stdin.end();
    if (this.child.exitCode === null && this.child.signalCode === null) this.child.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      if (this.child.exitCode !== null || this.child.signalCode !== null) { resolve(); return; }
      const timer = setTimeout(() => { this.child.kill('SIGKILL'); resolve(); }, 2000);
      this.child.once('exit', () => { clearTimeout(timer); resolve(); });
    });
  }
}

/** Model-free readiness of the real app-server policy/catalog protocol. */
export async function probeCodexMemoryRuntime(binaryPath: string, sourceHome?: string): Promise<boolean> {
  let root: string | undefined; let rpc: StdioRpc | undefined;
  try {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-codex-runtime-probe-'));
    fs.chmodSync(root, 0o700);
    const scopeDir = path.join(root, 'scope'); fs.mkdirSync(scopeDir, { mode: 0o700 });
    const memoryDir = path.join(root, 'memory'); fs.mkdirSync(memoryDir, { mode: 0o700 });
    const { homeDir } = prepareCodexMemoryHome({ scopeDir, memoryDir, sourceHome: sourceHome ?? process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex'), replyScripts: [] });
    let executable: string | undefined;
    const candidates = path.isAbsolute(binaryPath) || binaryPath.includes(path.sep) ? [path.resolve(binaryPath)]
      : (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((dir) => path.resolve(dir, binaryPath));
    for (const candidate of candidates) {
      try { fs.accessSync(candidate, fs.constants.X_OK); if (fs.statSync(candidate).isFile()) { executable = fs.realpathSync(candidate); break; } }
      catch { /* @silent-fallback-ok: executable lookup skips unusable candidates and refuses if none qualify. */ }
    }
    if (!executable) return false;
    const options = { binaryPath: executable, homeDir, scopeDir, memoryDir };
    assertCodexMemoryUnmanagedHost(options);
    if (!(await verifyCodexMemoryProtocolVersion(executable, homeDir, scopeDir))) return false;
    if (!(await verifyCodexMemoryAccountPolicy(homeDir))) return false;
    if (!(await verifyCodexMemoryScopedSandbox(executable, homeDir, scopeDir))) return false;
    rpc = new StdioRpc(options);
    await new CodexMemoryRuntimeController(rpc, options).initialize();
    return true;
  } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */ console.warn('[memory-privacy] Codex runtime proof failed'); return false; }
  finally {
    await rpc?.close();
    if (root) { try { await SafeFsExecutor.safeRm(root, { operation: 'codexMemoryRuntimeProbe.cleanup', recursive: true, force: true }); } catch { /* Owned synthetic cleanup is separately observable through SafeFsExecutor. */ } }
  }
}

export interface CodexMemoryInputCustody {
  sessionKey: string; messageId: string; sequence: number; audienceKey: string;
}
export interface EnqueueCodexMemoryInputOptions {
  homeDir: string; sessionId: string; text: string;
  /** Canonical server-owned input identity. Omit only for isolated synthetic callers. */
  inputId?: string;
  custody?: CodexMemoryInputCustody;
}
export interface CodexMemoryRuntimeReadyOptions { homeDir: string; sessionId: string }
interface PrivateInput { id: string; sessionId: string; runtimeId: string; sequence: number; text: string; queuedAt: number; custody?: CodexMemoryInputCustody }
interface RuntimeState { sessionId: string; runtimeId: string; threadId: string; state: 'ready' | 'failed' | 'stopped'; heartbeatAt: number }
const MAX_PRIVATE_FILE_BYTES = 6 * MAX_INPUT_BYTES + 8192;
const INPUT_POLL_MS = 200;
const HEARTBEAT_MS = 1000;
const READY_MAX_AGE_MS = 5000;

/** Serving liveness is independent of an in-flight bounded policy RPC. */
export function startCodexMemoryHeartbeat(options: {
  live(): boolean; publish(): void; onFailure(): void;
}): () => void {
  const timer = setInterval(() => {
    try {
      if (!options.live()) { options.onFailure(); return; }
      options.publish();
    } catch { options.onFailure(); }
  }, HEARTBEAT_MS);
  return () => clearInterval(timer);
}

function ownedHome(homeDir: string): string {
  const home = absolute(homeDir);
  const stat = fs.lstatSync(home);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(home) !== home
    || stat.mode & 0o077 || typeof process.getuid === 'function' && stat.uid !== process.getuid()) throw new RuntimeFailure('private-home-unavailable');
  return home;
}
function privateDirectory(home: string, name: string): string {
  const dir = path.join(home, name);
  let created = false;
  try { fs.mkdirSync(dir, { mode: 0o700 }); created = true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new RuntimeFailure('private-directory-unavailable'); }
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(dir) !== dir
    || stat.mode & 0o077 || typeof process.getuid === 'function' && stat.uid !== process.getuid()) throw new RuntimeFailure('private-directory-unavailable');
  if (created) {
    for (const directory of [dir, home]) {
      const fd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY);
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    }
  }
  return dir;
}
export function readCodexMemoryPrivateJson(file: string, limit = MAX_PRIVATE_FILE_BYTES): unknown {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PRIVATE_FILE_BYTES) throw new RuntimeFailure('private-file-limit-invalid');
  const named = fs.lstatSync(file);
  if (!named.isFile() || named.isSymbolicLink() || named.nlink !== 1 || named.size > limit || named.mode & 0o077
    || typeof process.getuid === 'function' && named.uid !== process.getuid()) throw new RuntimeFailure('private-file-unavailable');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const actual = fs.fstatSync(fd);
    if (!actual.isFile() || actual.dev !== named.dev || actual.ino !== named.ino || actual.nlink !== 1 || actual.size > limit
      || actual.mode & 0o077 || typeof process.getuid === 'function' && actual.uid !== process.getuid()) throw new RuntimeFailure('private-file-changed');
    const bytes = Buffer.alloc(limit + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = fs.readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    const after = fs.fstatSync(fd), current = fs.lstatSync(file);
    if (length > limit || after.size !== actual.size || after.mtimeMs !== actual.mtimeMs || after.nlink !== 1
      || current.dev !== actual.dev || current.ino !== actual.ino || current.isSymbolicLink()) throw new RuntimeFailure('private-file-changed');
    return JSON.parse(bytes.subarray(0, length).toString('utf8')) as unknown;
  } finally { fs.closeSync(fd); }
}
export function writeCodexMemoryPrivateJson(file: string, value: unknown, replace: boolean): void {
  // Input is fully written and synced outside the visible queue before publish.
  const temporary = replace ? `${file}.${randomUUID()}.new`
    : path.join(path.dirname(path.dirname(file)), `.input-${randomUUID()}.new`);
  const bytes = JSON.stringify(value);
  const fd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (replace) {
    try {
      const prior = fs.lstatSync(file);
      if (!prior.isFile() || prior.isSymbolicLink() || prior.nlink !== 1) throw new RuntimeFailure('private-state-not-replaceable');
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    fs.renameSync(temporary, file);
  } else {
    try { fs.lstatSync(file); throw new RuntimeFailure('input-id-already-exists'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    fs.renameSync(temporary, file);
  }
  // The queue/receipt is custody only after its directory entry is durable.
  for (const directory of new Set([path.dirname(file), path.dirname(temporary)])) {
    const directoryFd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY);
    try { fs.fsyncSync(directoryFd); } finally { fs.closeSync(directoryFd); }
  }
}
/** Native completion and filesystem cleanup are separate durable events. */
export function recordCodexMemoryCompletion(options: {
  inputId: string; inputDir: string; receiptDir: string; sessionId: string;
  runtimeId: string; threadId: string | null; turnId: string; custody?: CodexMemoryInputCustody; retireInput?: boolean;
}): void {
  const { inputId, inputDir, receiptDir, retireInput = true, ...binding } = options;
  const event = { id: inputId, ...binding, recordedAt: Date.now() };
  writeCodexMemoryPrivateJson(path.join(receiptDir, `${inputId}.completed.json`), { ...event, status: 'completed' }, false);
  if (!retireInput) return;
  try {
    SafeFsExecutor.safeRmSync(path.join(inputDir, `${inputId}.json`), { operation: 'codexMemoryRuntime.completedInput', force: true });
  } catch {
    writeCodexMemoryPrivateJson(path.join(receiptDir, `${inputId}.cleanupFailed.json`), { ...event, status: 'cleanupFailed' }, false);
    throw new RuntimeFailure('completed-input-cleanup-failed');
  }
}
function safeIdentifier(value: unknown): value is string { return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value); }
function readyState(options: CodexMemoryRuntimeReadyOptions): { home: string; runtimeId: string } {
  const home = ownedHome(options.homeDir);
  if (!safeIdentifier(options.sessionId)) throw new RuntimeFailure('runtime-not-ready');
  const value = record(readCodexMemoryPrivateJson(path.join(home, 'runtime-state.json'), 8192), 'runtime-not-ready');
  const age = Date.now() - Number(value.heartbeatAt);
  if (value.state !== 'ready' || value.sessionId !== options.sessionId || !safeIdentifier(value.runtimeId)
    || !safeIdentifier(value.threadId) || !Number.isFinite(age) || age < 0 || age > READY_MAX_AGE_MS) throw new RuntimeFailure('runtime-not-ready');
  return { home, runtimeId: value.runtimeId };
}

/** Actual RPC readiness, never a prompt glyph or terminal-text observation. */
export function codexMemoryRuntimeReady(options: CodexMemoryRuntimeReadyOptions): boolean {
  try { readyState(options); return true; } catch { return false; }
}

/**
 * Called only after the server's current-audience and input guards. A return is
 * durable queue custody, not evidence that Codex has accepted or answered a turn.
 */
function inputCustody(value: unknown): CodexMemoryInputCustody | undefined {
  if (value === undefined) return undefined;
  const v = record(value, 'invalid-input-custody');
  if (Object.keys(v).some(k => !['sessionKey', 'messageId', 'sequence', 'audienceKey'].includes(k))
    || !Number.isSafeInteger(v.sequence) || Number(v.sequence) < 1
    || ['sessionKey', 'messageId', 'audienceKey'].some(k => typeof v[k] !== 'string' || !v[k]
      || String(v[k]).length > 1024 || /[\0\r\n]/.test(String(v[k])))) throw new RuntimeFailure('invalid-input-custody');
  return { sessionKey: v.sessionKey as string, messageId: v.messageId as string,
    sequence: Number(v.sequence), audienceKey: v.audienceKey as string };
}
function syncDirectory(directory: string): void {
  const fd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
/** Cross-process admission only. A stale lock requires explicit custody recovery. */
export function withCodexMemoryEnqueueLock<T>(homeDir: string, operation: () => T): T {
  const home = ownedHome(homeDir), lock = path.join(home, 'enqueue.lock');
  let fd: number;
  try { fd = fs.openSync(lock, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600); }
  catch { throw new RuntimeFailure('private-input-enqueue-busy'); }
  const held = fs.fstatSync(fd);
  try { fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, token: randomUUID(), createdAt: Date.now() })); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  // Failure before this sync deliberately leaves the marker for explicit recovery.
  syncDirectory(home);
  try { return operation(); }
  finally {
    const named = fs.lstatSync(lock);
    if (!named.isFile() || named.isSymbolicLink() || named.nlink !== 1 || named.dev !== held.dev || named.ino !== held.ino) {
      throw new RuntimeFailure('private-input-enqueue-lock-changed');
    }
    SafeFsExecutor.safeRmSync(lock, { operation: 'codexMemoryRuntime.releaseEnqueueLock' });
    syncDirectory(home);
  }
}
export function enqueueCodexMemoryInput(options: EnqueueCodexMemoryInputOptions): { id: string } {
  if (!safeIdentifier(options.sessionId) || !options.text || Buffer.byteLength(options.text) > MAX_INPUT_BYTES
    || options.inputId !== undefined && !safeIdentifier(options.inputId)) throw new RuntimeFailure('invalid-private-input');
  const custody = inputCustody(options.custody), id = options.inputId ?? randomUUID();
  return withCodexMemoryEnqueueLock(options.homeDir, () => {
    const { home, runtimeId } = readyState(options);
    const queue = privateDirectory(home, 'inbound');
    const entries = fs.readdirSync(queue);
    // Same canonical input cannot acquire a second queue position after a lost ACK.
    if (entries.includes(`${id}.json`)) {
      const existing = record(readCodexMemoryPrivateJson(path.join(queue, `${id}.json`)), 'invalid-private-input');
      if (existing.id !== id || existing.sessionId !== options.sessionId || existing.runtimeId !== runtimeId
        || existing.text !== options.text || JSON.stringify(inputCustody(existing.custody)) !== JSON.stringify(custody)) {
        throw new RuntimeFailure('private-input-id-binding-mismatch');
      }
      return { id };
    }
    // Any earlier native event forbids silently re-enqueuing the original input.
    const events = readCodexMemoryInputEvents({ homeDir: home, sessionId: options.sessionId, inputId: id });
    if (events.state !== 'missing') throw new RuntimeFailure('private-input-needs-custody-reconciliation');
    if (entries.length >= MAX_QUEUE) throw new RuntimeFailure('private-input-queue-full');
    const sequenceFile = path.join(home, 'input-sequence.json');
    let previous = 0;
    try {
      const sequence = record(readCodexMemoryPrivateJson(sequenceFile, 8192), 'invalid-input-sequence');
      if (sequence.runtimeId !== runtimeId || !Number.isSafeInteger(sequence.lastSequence) || Number(sequence.lastSequence) < 0) throw new RuntimeFailure('invalid-input-sequence');
      previous = Number(sequence.lastSequence);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || entries.length !== 0) throw error;
    }
    if (previous >= Number.MAX_SAFE_INTEGER) throw new RuntimeFailure('input-sequence-exhausted');
    const sequence = previous + 1;
    writeCodexMemoryPrivateJson(sequenceFile, { runtimeId, lastSequence: sequence }, true);
    writeCodexMemoryPrivateJson(path.join(queue, `${id}.json`), { id, sessionId: options.sessionId, runtimeId, sequence,
      text: options.text, queuedAt: Date.now(), ...(custody ? { custody } : {}) }, false);
    return { id };
  });
}

export type CodexMemoryInputEventStatus = 'submitted' | 'accepted' | 'completed' | 'failed' | 'cleanupFailed';
export interface CodexMemoryInputEvent {
  id: string; sessionId: string; runtimeId: string; threadId: string | null; turnId: string | null;
  status: CodexMemoryInputEventStatus; recordedAt: number; custody?: CodexMemoryInputCustody;
}
export type CodexMemoryInputEvents =
  | { state: 'missing' }
  | { state: 'unknown'; reason: 'unavailable-or-corrupt' }
  | { state: 'observed'; events: Partial<Record<CodexMemoryInputEventStatus, CodexMemoryInputEvent>> };
/** Missing acceptance is never evidence of an unprocessed turn. No input text is returned. */
export function readCodexMemoryInputEvents(options: {
  homeDir: string; sessionId: string; inputId: string; custody?: CodexMemoryInputCustody;
}): CodexMemoryInputEvents {
  try {
    const home = ownedHome(options.homeDir);
    if (!safeIdentifier(options.sessionId) || !safeIdentifier(options.inputId)) throw new RuntimeFailure('invalid-event-binding');
    const expected = inputCustody(options.custody), directory = path.join(home, 'receipts');
    try {
      const stat = fs.lstatSync(directory);
      if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(directory) !== directory || stat.mode & 0o077
        || typeof process.getuid === 'function' && stat.uid !== process.getuid()) throw new RuntimeFailure('private-receipts-unavailable');
    } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'missing' }; throw error; }
    const events: Partial<Record<CodexMemoryInputEventStatus, CodexMemoryInputEvent>> = {};
    let binding: string | undefined, turnBinding: string | undefined;
    for (const status of ['submitted', 'accepted', 'completed', 'failed', 'cleanupFailed'] as const) {
      let raw: RecordValue;
      try { raw = record(readCodexMemoryPrivateJson(path.join(directory, `${options.inputId}.${status}.json`), 16_384), 'invalid-private-event'); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue; throw error; }
      const custody = inputCustody(raw.custody);
      if (raw.id !== options.inputId || raw.sessionId !== options.sessionId || raw.status !== status || !safeIdentifier(raw.runtimeId)
        || !safeIdentifier(raw.threadId) || raw.turnId !== null && !safeIdentifier(raw.turnId)
        || typeof raw.recordedAt !== 'number' || !Number.isFinite(raw.recordedAt) || raw.recordedAt < 0
        || expected !== undefined && JSON.stringify(custody) !== JSON.stringify(expected)) throw new RuntimeFailure('private-event-binding-mismatch');
      if (status === 'submitted' && raw.turnId !== null
        || ['accepted', 'completed', 'cleanupFailed'].includes(status) && !safeIdentifier(raw.turnId)) throw new RuntimeFailure('private-event-turn-mismatch');
      if (typeof raw.turnId === 'string') {
        if (turnBinding !== undefined && turnBinding !== raw.turnId) throw new RuntimeFailure('private-event-turn-mismatch');
        turnBinding = raw.turnId;
      }
      const nextBinding = JSON.stringify([raw.runtimeId, raw.threadId, custody]);
      if (binding !== undefined && binding !== nextBinding) throw new RuntimeFailure('private-event-binding-mismatch');
      binding = nextBinding;
      events[status] = { id: raw.id as string, sessionId: raw.sessionId as string, runtimeId: raw.runtimeId as string,
        threadId: raw.threadId as string, turnId: raw.turnId as string | null, status, recordedAt: raw.recordedAt,
        ...(custody ? { custody } : {}) };
    }
    return Object.keys(events).length ? { state: 'observed', events } : { state: 'missing' };
  } catch { return { state: 'unknown', reason: 'unavailable-or-corrupt' }; }
}

/** Trusted native turn association; a pre-RPC null turn cannot authorize a reply. */
export function recordCodexMemoryActiveInput(options: {
  homeDir: string; input: Pick<PrivateInput, 'id' | 'sessionId' | 'runtimeId' | 'custody'>; turnId: string | null;
}): void {
  const home = ownedHome(options.homeDir), input = options.input, custody = inputCustody(input.custody);
  if (!safeIdentifier(input.id) || !safeIdentifier(input.sessionId) || !safeIdentifier(input.runtimeId)
    || options.turnId !== null && !safeIdentifier(options.turnId)) throw new RuntimeFailure('invalid-active-input-binding');
  const target = path.join(home, 'active-input.json');
  let activatedAt = Date.now();
  try {
    const prior = record(readCodexMemoryPrivateJson(target, 16_384), 'invalid-active-input');
    if (prior.state === 'active') {
      if (prior.id !== input.id || prior.sessionId !== input.sessionId || prior.runtimeId !== input.runtimeId
        || JSON.stringify(inputCustody(prior.custody)) !== JSON.stringify(custody)
        || prior.turnId !== null && prior.turnId !== options.turnId
        || typeof prior.activatedAt !== 'number' || !Number.isFinite(prior.activatedAt)) throw new RuntimeFailure('active-input-binding-changed');
      activatedAt = prior.activatedAt;
    } else if (prior.state !== 'idle' || options.turnId !== null) throw new RuntimeFailure('active-input-not-started');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || options.turnId !== null) throw error;
  }
  writeCodexMemoryPrivateJson(target, { state: 'active', id: input.id, sessionId: input.sessionId,
    runtimeId: input.runtimeId, activatedAt, turnId: options.turnId, ...(custody ? { custody } : {}) }, true);
}

/** Durable uncertainty precedes every RPC that might submit the original input. */
export async function submitCodexMemoryTurn(options: {
  controller: Pick<CodexMemoryRuntimeController, 'threadId' | 'startTurn'>;
  input: Pick<PrivateInput, 'id' | 'sessionId' | 'runtimeId' | 'text' | 'custody'>; receiptDir: string;
}): Promise<string> {
  const { input, controller } = options;
  if (!safeIdentifier(input.id) || !safeIdentifier(input.sessionId) || !safeIdentifier(input.runtimeId)
    || !safeIdentifier(controller.threadId)) throw new RuntimeFailure('invalid-submission-binding');
  const custody = inputCustody(input.custody);
  recordCodexMemoryActiveInput({ homeDir: path.dirname(options.receiptDir), input, turnId: null });
  writeCodexMemoryPrivateJson(path.join(options.receiptDir, `${input.id}.submitted.json`), {
    id: input.id, sessionId: input.sessionId, runtimeId: input.runtimeId, threadId: controller.threadId,
    turnId: null, status: 'submitted', recordedAt: Date.now(), ...(custody ? { custody } : {}),
  }, false);
  return controller.startTurn(input.text);
}

export interface CodexMemoryNativeReply {
  inputId: string; sessionId: string; runtimeId: string; threadId: string; turnId: string; itemId: string;
  custody?: CodexMemoryInputCustody; text: string;
}
function nativeFinalMessage(item: RecordValue): { itemId: string; text: string } | null {
  if (!['commentary', 'partial_answer', 'final_answer'].includes(String(item.phase))) throw new RuntimeFailure('unknown-native-message-phase');
  if (Object.keys(item).some(key => !['type', 'id', 'text', 'phase', 'moderation', 'memoryCitation', 'delivery', 'questions'].includes(key))
    || ['moderation', 'memoryCitation', 'delivery', 'questions'].some(key => item[key] !== null && item[key] !== undefined)) {
    throw new RuntimeFailure('unsupported-native-message-metadata');
  }
  if (item.phase !== 'final_answer') return null;
  if (!safeIdentifier(item.id) || typeof item.text !== 'string' || !item.text.trim()
    || item.text.length > 16_000) throw new RuntimeFailure('invalid-native-final-answer');
  return { itemId: item.id as string, text: item.text as string };
}
export interface CodexMemoryNativeReplyFence {
  version: 1; inputId: string; sessionId: string; runtimeId: string; threadId: string; turnId: string;
  itemId: string; textSha256: string; completedItems: Record<string, string>; custody?: CodexMemoryInputCustody;
}
/** A compact durable completed-turn fence admits duplicates without retaining text. */
export function assertCodexMemoryNativeReplyDuplicate(fence: CodexMemoryNativeReplyFence, method: string, params: RecordValue): void {
  if (fence.version !== 1 || ![fence.inputId, fence.sessionId, fence.runtimeId, fence.threadId, fence.turnId, fence.itemId].every(safeIdentifier)
    || !/^[a-f0-9]{64}$/.test(fence.textSha256) || params.threadId !== fence.threadId) throw new RuntimeFailure('invalid-native-reply-fence');
  inputCustody(fence.custody);
  const items = record(fence.completedItems, 'invalid-native-item-fences');
  if (Object.keys(items).length > 4096 || Object.entries(items).some(([id, hash]) => !safeIdentifier(id)
    || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash))) throw new RuntimeFailure('invalid-native-item-fences');
  if (method === 'turn/started' || method === 'turn/completed') {
    const turn = record(params.turn, 'invalid-retired-native-turn');
    if (turn.id !== fence.turnId || method === 'turn/completed' && (turn.status !== 'completed' || turn.error != null)) throw new RuntimeFailure('conflicting-retired-native-turn');
    return;
  }
  if (method !== 'item/completed' || params.turnId !== fence.turnId) throw new RuntimeFailure('unknown-retired-native-event');
  const item = record(params.item, 'invalid-retired-native-item');
  assertCodexMemoryNotification('item/completed', params);
  if (!safeIdentifier(item.id) || items[item.id] !== fingerprint(item)) throw new RuntimeFailure('conflicting-retired-native-item');

}

/**
 * Exact v0.173 item.rs AgentMessage + models.rs MessagePhase adapter.
 * A model-writable file, command output or delta can never become a reply.
 */
export class CodexMemoryNativeReplyGate {
  private nativeTurn: string | null = null;
  private responseTurn: string | null = null;
  private completed = false;
  private cancelled = false;
  private claimed = false;
  private final: { itemId: string; text: string } | null = null;
  private readonly completedItems: Record<string, string> = Object.create(null) as Record<string, string>;
  private readonly binding: Omit<CodexMemoryNativeReply, 'turnId' | 'itemId' | 'text'>;
  constructor(binding: Omit<CodexMemoryNativeReply, 'turnId' | 'itemId' | 'text'>) {
    if (![binding.inputId, binding.sessionId, binding.runtimeId, binding.threadId].every(safeIdentifier)) this.refuse('invalid-native-reply-binding');
    const custody = inputCustody(binding.custody);
    this.binding = Object.freeze({ inputId: binding.inputId, sessionId: binding.sessionId,
      runtimeId: binding.runtimeId, threadId: binding.threadId, ...(custody ? { custody: Object.freeze(custody) } : {}) });
  }
  private refuse(reason: string): never { this.cancelled = true; throw new RuntimeFailure(reason); }
  get turnId(): string | null { return this.nativeTurn; }
  abort(): void { this.cancelled = true; }
  private bindTurn(turnId: unknown): void {
    if (this.cancelled || !safeIdentifier(turnId) || this.nativeTurn !== null && this.nativeTurn !== turnId
      || this.responseTurn !== null && this.responseTurn !== turnId) this.refuse('native-reply-turn-mismatch');
    this.nativeTurn = turnId;
  }
  acceptResponse(turnId: string): void { this.bindTurn(turnId); this.responseTurn = turnId; }
  observe(method: string, params: Record<string, unknown>): void {
    if (!['turn/started', 'turn/completed', 'item/completed'].includes(method)) return;
    if (this.cancelled || params.threadId !== this.binding.threadId) this.refuse('native-reply-thread-mismatch');
    if (method === 'turn/started' || method === 'turn/completed') {
      const turn = record(params.turn, 'missing-native-reply-turn'); this.bindTurn(turn.id);
      if (method === 'turn/completed') {
        if (turn.status !== 'completed' || turn.error != null) { this.abort(); this.refuse('native-reply-unsuccessful-turn'); }
        this.completed = true;
      }
      return;
    }
    this.bindTurn(params.turnId);
    const item = record(params.item, 'missing-native-reply-item');
    try { assertCodexMemoryNotification(method, params); } catch (error) { this.abort(); throw error; }
    if (!safeIdentifier(item.id)) this.refuse('invalid-native-item-identity');
    const itemHash = fingerprint(item), prior = this.completedItems[item.id];
    if (prior !== undefined && prior !== itemHash) this.refuse('conflicting-native-item');
    if (prior === undefined && Object.keys(this.completedItems).length >= 4096) this.refuse('native-item-inventory-limit');
    this.completedItems[item.id] = itemHash;
    if (item.type !== 'agentMessage') return;
    let final: { itemId: string; text: string } | null;
    try { final = nativeFinalMessage(item); } catch (error) { this.abort(); throw error; }
    if (!final) return;
    if (this.completed && !this.final) this.refuse('late-native-final-answer');
    if (this.final && (this.final.itemId !== final.itemId || this.final.text !== final.text)) this.refuse('conflicting-native-final-answer');
    this.final = final;
  }
  fence(): CodexMemoryNativeReplyFence {
    if (this.cancelled || !this.claimed || !this.completed || !this.final || !this.nativeTurn
      || this.responseTurn !== this.nativeTurn) this.refuse('native-reply-fence-not-complete');
    return { version: 1, ...this.binding, turnId: this.nativeTurn, itemId: this.final.itemId,
      textSha256: createHash('sha256').update(this.final.text).digest('hex'), completedItems: { ...this.completedItems } };
  }
  claim(): CodexMemoryNativeReply | null {
    if (this.cancelled) this.refuse('native-reply-aborted');
    if (this.claimed) return null;
    if (!this.completed || !this.nativeTurn || this.responseTurn !== this.nativeTurn) return null;
    if (!this.final) this.refuse('native-final-answer-not-confirmed');
    this.claimed = true;
    return { ...this.binding, turnId: this.nativeTurn, itemId: this.final.itemId, text: this.final.text };
  }
}

export interface CodexMemoryNativeTurnCompletionPorts {
  claim(): CodexMemoryNativeReply | null;
  prepare(reply: CodexMemoryNativeReply): void | Promise<void>;
  recordCompletion(retireInput: boolean): void;
  verify(): Promise<void>;
  publish(reply: CodexMemoryNativeReply): Promise<{ status: 'sent' | 'refused' | 'unknown'; operationId?: string }>;
}
/**
 * Final text and its fixed destination enter durable custody before the original
 * input retires. Native completion is a fact even when preparation/publication
 * fails, and a missing final never turns into permission to rerun the input.
 */
export async function completeCodexMemoryNativeTurn(ports: CodexMemoryNativeTurnCompletionPorts): Promise<{
  status: 'sent' | 'refused' | 'unknown'; operationId?: string;
}> {
  let reply: CodexMemoryNativeReply;
  try {
    const claimed = ports.claim();
    if (!claimed) throw new RuntimeFailure('native-final-answer-not-confirmed');
    reply = claimed;
    await ports.prepare(reply);
  } catch (error) {
    // Keep the original body if final text never acquired durable custody.
    ports.recordCompletion(false);
    throw error;
  }
  ports.recordCompletion(true);
  await ports.verify();
  return ports.publish(reply);
}

/** Terminal bytes never become RPC. All ingress is the server-owned private queue. */
export async function runCodexMemoryRuntime(options: CodexMemoryRuntimeOptions): Promise<void> {
  if (!options.memoryDir) throw new RuntimeFailure('persistent-memory-directory-required');
  // This must precede even the sandbox CLI, which can consume account policy.
  assertCodexMemoryUnmanagedHost(options);
  if (!(await verifyCodexMemoryProtocolVersion(options.binaryPath, options.homeDir, options.scopeDir))) throw new RuntimeFailure('unsupported-codex-protocol-version');
  if (!(await verifyCodexMemoryAccountPolicy(options.homeDir))) throw new RuntimeFailure('unproved-account-cloud-policy');
  if (!(await verifyCodexMemoryScopedSandbox(options.binaryPath, options.homeDir, options.scopeDir))) throw new RuntimeFailure('staged-sandbox-proof-failed');
  const home = ownedHome(options.homeDir), sessionId = process.env.INSTAR_SESSION_ID;
  if (!safeIdentifier(sessionId)) throw new RuntimeFailure('missing-runtime-session-id');
  const inputDir = privateDirectory(home, 'inbound'), receiptDir = privateDirectory(home, 'receipts');
  const fenceDir = privateDirectory(home, 'native-reply-fences');
  const runtimeId = randomUUID(), stateFile = path.join(home, 'runtime-state.json');
  const rpc = new StdioRpc(options), controller = new CodexMemoryRuntimeController(rpc, options);
  const audit = createCodexMemoryRuntimeAudit(options.audit);
  audit?.event('child', { sessionId, runtimeId }, { childPid: rpc.child.pid ?? null });
  let broker: Awaited<ReturnType<typeof startCodexMemoryReplyBroker>> | undefined;
  let failed = false, ready = false, starting = false, pollBusy = false;
  let activeTurn: string | null = null, currentInput: PrivateInput | null = null;
  let replyGate: CodexMemoryNativeReplyGate | null = null;
  let finishing = false, nativeCompletionObserved = false;
  let latestCompleted: { id: string; status: string } | null = null;
  let poller: NodeJS.Timeout | undefined;
  let stopHeartbeat: (() => void) | undefined;
  const observedThreads = new Set<string>();
  const state = (status: RuntimeState['state']) => {
    writeCodexMemoryPrivateJson(stateFile, { sessionId, runtimeId, threadId: controller.threadId ?? '', state: status, heartbeatAt: Date.now() } satisfies RuntimeState, true);
  };
  const receipt = (input: PrivateInput, turnId: string | null, status: 'submitted' | 'accepted' | 'completed' | 'failed') => {
    writeCodexMemoryPrivateJson(path.join(receiptDir, `${input.id}.${status}.json`), { id: input.id, sessionId, runtimeId, threadId: controller.threadId, turnId, status, recordedAt: Date.now(), ...(input.custody ? { custody: input.custody } : {}) }, false);
  };
  const idleInput = () => writeCodexMemoryPrivateJson(path.join(home, 'active-input.json'), {
    state: 'idle', sessionId, runtimeId, recordedAt: Date.now(),
  }, true);
  const stop = async () => {
    stopHeartbeat?.(); if (poller) clearInterval(poller);
    await broker?.close();
    try { idleInput(); } catch { process.exitCode = 1; }
    finally { await rpc.close(); audit?.close(); }
  };
  const fail = () => {
    if (failed) return;
    failed = true; ready = false; replyGate?.abort(); process.exitCode = 1;
    try { if (currentInput && !nativeCompletionObserved) receipt(currentInput, activeTurn, 'failed'); } catch { /* Preserve earlier immutable receipts. */ }
    try { state('failed'); } catch { /* Pending input remains available for explicit recovery. */ }
    process.stderr.write('This private conversation stopped because its Codex boundary could not be verified. Pending input is retained for recovery.\n');
    void stop();
  };
  const finish = async (turnId: string, status: string) => {
    if (finishing) return;
    if (!currentInput || !safeIdentifier(turnId)) throw new RuntimeFailure('missing-input-custody');
    if (status !== 'completed') { fail(); return; }
    finishing = true; nativeCompletionObserved = true;
    const completedInput = currentInput;
    const gate = replyGate;
    const delivery = await completeCodexMemoryNativeTurn({
      claim: () => gate?.claim() ?? null,
      prepare: reply => {
        if (!broker) throw new RuntimeFailure('missing-native-reply-broker');
        const prepared = broker.prepareNativeReply(reply);
        audit?.event('reply-prepared', reply);
        return prepared;
      },
      recordCompletion: retireInput => { recordCodexMemoryCompletion({ inputId: completedInput.id, inputDir, receiptDir,
        sessionId, runtimeId, threadId: controller.threadId, turnId, retireInput,
        ...(completedInput.custody ? { custody: completedInput.custody } : {}) });
        audit?.event('input-completed', { inputId: completedInput.id, sessionId, runtimeId, threadId: controller.threadId ?? undefined, turnId }, { retired: retireInput });
      },
      verify: async () => {
        await controller.verifyReplyBoundary();
        if (failed || !gate || gate !== replyGate || !currentInput || activeTurn !== turnId) throw new RuntimeFailure('native-reply-authority-changed');
      },
      publish: reply => {
        if (!broker) throw new RuntimeFailure('missing-native-reply-broker');
        return broker.publishNativeReply(reply);
      },
    });
    audit?.event('reply-outcome', { inputId: completedInput.id, sessionId, runtimeId, threadId: controller.threadId ?? undefined, turnId }, { status: delivery.status });
    if (failed || !gate || gate !== replyGate || delivery.status !== 'sent') throw new RuntimeFailure('native-reply-not-confirmed');
    writeCodexMemoryPrivateJson(path.join(fenceDir, `${turnId}.json`), gate.fence(), false);
    currentInput = null; activeTurn = null; replyGate = null;
    idleInput();
    process.stdout.write('\nPrivate Codex turn completed.\n');
    finishing = false;
  };
  rpc.onFailure = fail;
  rpc.onNotification = (method, params) => {
    const threadId = params.threadId ?? (params.thread && typeof params.thread === 'object' ? (params.thread as RecordValue).id : undefined);
    if (method === 'thread/started') {
      if (typeof threadId !== 'string' || observedThreads.size > 0 && !observedThreads.has(threadId)) throw new RuntimeFailure('unexpected-thread');
      observedThreads.add(threadId);
    }
    if (controller.threadId && threadId !== undefined && threadId !== controller.threadId) throw new RuntimeFailure('unexpected-thread');
    assertCodexMemoryNotification(method, params);
    const eventTurn = params.turnId ?? (params.turn && typeof params.turn === 'object' ? (params.turn as RecordValue).id : undefined);
    if (safeIdentifier(eventTurn) && eventTurn !== replyGate?.turnId && ['turn/started', 'turn/completed', 'item/completed'].includes(method)) {
      let fence: CodexMemoryNativeReplyFence | undefined;
      try { fence = readCodexMemoryPrivateJson(path.join(fenceDir, `${eventTurn}.json`)) as CodexMemoryNativeReplyFence; }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      if (fence) { assertCodexMemoryNativeReplyDuplicate(fence, method, params); return; }
    }
    if (['turn/started', 'turn/completed', 'item/completed'].includes(method)) {
      if (!replyGate) throw new RuntimeFailure('native-reply-without-current-input');
      replyGate.observe(method, params);
      audit?.notification(method, params, { inputId: currentInput?.id, sessionId, runtimeId,
        threadId: controller.threadId ?? undefined, turnId: typeof eventTurn === 'string' ? eventTurn : undefined });
    }
    if (method === 'item/agentMessage/delta') {
      if (typeof params.delta !== 'string' || typeof params.turnId !== 'string' || params.turnId !== activeTurn) throw new RuntimeFailure('invalid-agent-delta');
      process.stdout.write(params.delta);
    } else if (method === 'turn/started') {
      const turn = record(params.turn, 'missing-started-turn');
      if (typeof turn.id !== 'string' || (!starting && activeTurn !== turn.id) || activeTurn && activeTurn !== turn.id) throw new RuntimeFailure('unexpected-started-turn');
      if (!currentInput) throw new RuntimeFailure('missing-active-input-custody');
      recordCodexMemoryActiveInput({ homeDir: home, input: currentInput, turnId: turn.id });
      activeTurn = turn.id;
    } else if (method === 'turn/completed') {
      const turn = record(params.turn, 'missing-completed-turn');
      if (!safeIdentifier(turn.id) || typeof turn.status !== 'string' || activeTurn && turn.id !== activeTurn
        || !starting && !activeTurn) throw new RuntimeFailure('unexpected-completed-turn');
      latestCompleted = { id: turn.id, status: turn.status };
      if (!starting) void finish(turn.id, turn.status).catch(fail);
    }
  };
  const poll = async () => {
    if (failed || !ready || pollBusy) return;
    pollBusy = true;
    try {
      if (starting || activeTurn) return;
      const entries = fs.readdirSync(inputDir);
      if (entries.length > MAX_QUEUE) throw new RuntimeFailure('private-input-queue-overflow');
      if (entries.length === 0) return;
      const sequences = new Set<number>();
      const inputs = entries.map((entry): PrivateInput => {
        const input = record(readCodexMemoryPrivateJson(path.join(inputDir, entry)), 'invalid-private-input');
        if (!safeIdentifier(input.id) || entry !== `${input.id}.json` || input.sessionId !== sessionId || input.runtimeId !== runtimeId
          || !Number.isSafeInteger(input.sequence) || Number(input.sequence) < 1 || sequences.has(Number(input.sequence))
          || typeof input.text !== 'string' || !input.text || Buffer.byteLength(input.text) > MAX_INPUT_BYTES) throw new RuntimeFailure('input-needs-explicit-recovery');
        inputCustody(input.custody);
        sequences.add(Number(input.sequence));
        return input as unknown as PrivateInput;
      }).sort((a, b) => a.sequence - b.sequence);
      currentInput = inputs[0]; starting = true; latestCompleted = null; nativeCompletionObserved = false;
      if (!broker) throw new RuntimeFailure('missing-reply-broker');
      if (!controller.threadId) throw new RuntimeFailure('missing-current-thread');
      replyGate = new CodexMemoryNativeReplyGate({ inputId: currentInput.id, sessionId, runtimeId,
        threadId: controller.threadId, custody: currentInput.custody });
      const id = await submitCodexMemoryTurn({ controller, input: currentInput, receiptDir });
      try { fs.lstatSync(path.join(fenceDir, `${id}.json`)); throw new RuntimeFailure('native-turn-id-reused'); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      replyGate.acceptResponse(id);
      if (latestCompleted !== null && (latestCompleted as { id: string }).id !== id) throw new RuntimeFailure('turn-result-mismatch');
      if (activeTurn !== null && activeTurn !== id) throw new RuntimeFailure('turn-result-mismatch');
      recordCodexMemoryActiveInput({ homeDir: home, input: currentInput, turnId: id });
      audit?.event('turn-response', { inputId: currentInput.id, sessionId, runtimeId, threadId: controller.threadId ?? undefined, turnId: id });
      receipt(currentInput, id, 'accepted'); activeTurn = id; starting = false;
      if (latestCompleted !== null) {
        const completed = latestCompleted as { id: string; status: string };
        await finish(completed.id, completed.status);
      }
    } catch { fail(); }
    finally { pollBusy = false; }
  };
  const onSignal = () => fail();
  process.once('SIGTERM', onSignal); process.once('SIGINT', onSignal);
  try {
    await controller.initialize();
    if (observedThreads.size > 0 && !observedThreads.has(controller.threadId!)) throw new RuntimeFailure('thread-start-mismatch');
    if (failed) return;
    // A restarted runtime cannot silently replay a turn whose native result is unknown.
    if (fs.readdirSync(inputDir).length !== 0) throw new RuntimeFailure('pending-input-needs-explicit-recovery');
    idleInput();
    writeCodexMemoryPrivateJson(path.join(home, 'input-sequence.json'), { runtimeId, lastSequence: 0 }, true);
    const replyTarget = record(readCodexMemoryPrivateJson(path.join(home, 'reply-target.json'), 8192), 'missing-reply-target');
    if (typeof replyTarget.ledgerRoot !== 'string' || !replyTarget.ledgerRoot
      || typeof replyTarget.audienceKey !== 'string' || !replyTarget.audienceKey
      || replyTarget.audienceKey.length > 1024 || replyTarget.audienceKey.includes('\0')) throw new RuntimeFailure('missing-stable-reply-ledger');
    broker = await startCodexMemoryReplyBroker({ scopeDir: options.scopeDir, homeDir: options.homeDir,
      memoryDir: options.memoryDir,
      ledgerRoot: absolute(replyTarget.ledgerRoot), audienceKey: replyTarget.audienceKey,
      port: Number(process.env.INSTAR_PORT), authToken: process.env.INSTAR_AUTH_TOKEN ?? '' });
    if (failed || rpc.child.exitCode !== null || rpc.child.signalCode !== null) throw new RuntimeFailure('native-process-not-live');
    ready = true; state('ready');
    audit?.event('ready', { sessionId, runtimeId, threadId: controller.threadId ?? undefined }, { policyVerified: true, mcpEmpty: true });
    stopHeartbeat = startCodexMemoryHeartbeat({
      live: () => ready && !failed && rpc.child.exitCode === null && rpc.child.signalCode === null,
      publish: () => state('ready'), onFailure: fail,
    });
    process.stdout.write('Private Codex conversation ready.\n');
    poller = setInterval(() => { void poll(); }, INPUT_POLL_MS);
    await rpc.exited;
  } catch { fail(); }
  finally {
    process.off('SIGTERM', onSignal); process.off('SIGINT', onSignal);
    ready = false; if (!failed) { try { state('stopped'); } catch { /* The runtime is stopped even if its receipt cannot be updated. */ } }
    await stop();
  }
}

function cliOptions(argv: string[]): CodexMemoryRuntimeOptions {
  const result: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i], value = argv[i + 1];
    if (!['--binary', '--home', '--scope', '--memory-dir', '--model'].includes(key) || !value || result[key]) throw new RuntimeFailure('invalid-runtime-arguments');
    result[key] = value;
  }
  if (!result['--memory-dir']) throw new RuntimeFailure('persistent-memory-directory-required');
  return { binaryPath: absolute(result['--binary'] ?? ''), homeDir: absolute(result['--home'] ?? ''), scopeDir: absolute(result['--scope'] ?? ''), ...(result['--memory-dir'] ? { memoryDir: absolute(result['--memory-dir']) } : {}), ...(result['--model'] ? { model: result['--model'] } : {}) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCodexMemoryRuntime(cliOptions(process.argv.slice(2))).catch(() => { process.stderr.write('Codex private conversation could not start safely.\n'); process.exitCode = 1; });
}
