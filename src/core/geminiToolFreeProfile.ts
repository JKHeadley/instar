/**
 * The tool-free profile for a Gemini CLI call whose prompt holds outside text
 * (docs/specs/meeting-transcript-analysis-skill.md §3: every fresh reader runs
 * with no tools). Gemini's own `--approval-mode plan` is read-only, but read-only
 * still lets the model read local files and search, so a tool-free call goes
 * further:
 *
 * - An ADMIN-tier policy file (`--admin-policy`) whose single rule denies every
 *   tool (`toolName = "*"`, built-in and MCP). Admin policies outrank user,
 *   workspace and default rules, and a global `deny` removes the tool from the
 *   model's view entirely (Gemini CLI policy-engine reference, "Decisions").
 * - `-e none`: no extensions load.
 * - `--allowed-mcp-server-names` naming a server that does not exist: no MCP
 *   server starts.
 * - The prompt goes on stdin from an empty scratch folder, never in argv. `--skip-trust` trusts that one fresh folder
 *   for this session only: Gemini's folder trust is on by default and refuses a non-interactive run in an untrusted
 *   folder, and the folder holds nothing but the policy file.
 *
 * Fail closed: a Gemini that lacks one of these flags, a machine whose
 * standard system policy folder holds policy files (Gemini then IGNORES
 * supplemental `--admin-policy` files), or a system settings file naming its
 * own `adminPolicyPaths` (another admin-tier rule could tie the deny), is
 * reported unsupported and no call is made. The flag probe is cached only when
 * it succeeds; the policy and settings checks run before every call.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** The deny-all rule. `*` matches any tool, built-in or MCP. */
export const GEMINI_TOOL_FREE_POLICY = [
  '# Instar tool-free reader: every tool is denied.',
  '[[rule]]',
  'toolName = "*"',
  'decision = "deny"',
  'priority = 999',
  '',
].join('\n');

/** A name no MCP server uses, so the allow-list admits none. */
export const GEMINI_NO_MCP_SERVER = 'instar-tool-free-no-mcp';

/** The `-p` text. Gemini appends it to the stdin prompt, which carries the whole request. */
export const GEMINI_TOOL_FREE_PROMPT_TAIL = 'Reply exactly as the text above instructs.';

/** Flags the profile needs; a Gemini whose help lacks any of them is not used. */
export const GEMINI_TOOL_FREE_REQUIRED_FLAGS = ['--admin-policy', '--extensions', '--allowed-mcp-server-names', '--approval-mode', '--skip-trust'] as const;

/** Gemini's standard system policy folders. Any `.toml` there makes Gemini ignore `--admin-policy`. */
export function geminiSystemPolicyDir(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'darwin') return '/Library/Application Support/GeminiCli/policies';
  if (platform === 'win32') return 'C:\\ProgramData\\gemini-cli\\policies';
  return '/etc/gemini-cli/policies';
}

/** Gemini's system settings and system defaults files, either of which may name admin policy paths. */
export function geminiSystemSettingsFiles(platform: NodeJS.Platform = process.platform): string[] {
  const base = platform === 'darwin' ? '/Library/Application Support/GeminiCli'
    : platform === 'win32' ? 'C:\\ProgramData\\gemini-cli' : '/etc/gemini-cli';
  return [path.join(base, 'settings.json'), path.join(base, 'system-defaults.json')];
}

/** The argv for a tool-free one-shot. The prompt itself goes on stdin. */
export function buildGeminiToolFreeArgv(model: string, policyPath: string): string[] {
  return [
    '-m', model,
    '--approval-mode', 'plan',
    '--admin-policy', policyPath,
    '-e', 'none',
    '--allowed-mcp-server-names', GEMINI_NO_MCP_SERVER,
    '--skip-trust',
    '-p', GEMINI_TOOL_FREE_PROMPT_TAIL,
  ];
}

export type GeminiToolFreeSupport = { ok: true } | { ok: false; reason: 'flags-missing' | 'system-policy-present' | 'probe-failed'; detail?: string };

export interface GeminiToolFreeProbeDeps {
  /** Returns `gemini --help` output. */
  help?: (binary: string) => Promise<string>;
  /** Lists the system policy folder; a missing folder answers []. */
  listSystemPolicies?: () => string[];
  /** Does a system settings file name `adminPolicyPaths`? */
  systemSettingsNamePolicies?: () => boolean;
}

function defaultHelp(binary: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(binary, ['--help'], { encoding: 'utf-8', timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) reject(err); else resolve(String(stdout));
    });
  });
}

function defaultListSystemPolicies(): string[] {
  try {
    return fs.readdirSync(geminiSystemPolicyDir());
  } catch {
    // @silent-fallback-ok: no system policy folder is the normal case and means supplemental admin policies apply.
    return [];
  }
}

function defaultSystemSettingsNamePolicies(): boolean {
  for (const file of geminiSystemSettingsFiles()) {
    let text: string;
    try { text = fs.readFileSync(file, 'utf-8'); } catch { continue; } // @silent-fallback-ok: an absent file names nothing
    if (text.includes('adminPolicyPaths')) return true;
  }
  return false;
}

/** Binaries whose help showed every required flag. Only success is cached: a failed or slow probe is retried. */
const flagsOk = new Set<string>();

/** Can this machine's Gemini run tool-free right now? Fail closed on any doubt. */
export async function geminiSupportsToolFree(binary: string, deps: GeminiToolFreeProbeDeps = {}): Promise<GeminiToolFreeSupport> {
  try {
    if (!flagsOk.has(binary)) {
      const help = await (deps.help ?? defaultHelp)(binary);
      const missing = GEMINI_TOOL_FREE_REQUIRED_FLAGS.filter((f) => !help.includes(f));
      if (missing.length || !/\bplan\b/.test(help)) {
        return { ok: false, reason: 'flags-missing', detail: missing.length ? missing.join(',') : 'approval-mode plan' };
      }
      flagsOk.add(binary);
    }
    // Checked before every call: a policy file or setting added later must stop the next call, not the next restart.
    if ((deps.listSystemPolicies ?? defaultListSystemPolicies)().some((f) => f.toLowerCase().endsWith('.toml'))) {
      return { ok: false, reason: 'system-policy-present' };
    }
    if ((deps.systemSettingsNamePolicies ?? defaultSystemSettingsNamePolicies)()) {
      return { ok: false, reason: 'system-policy-present', detail: 'adminPolicyPaths' };
    }
    return { ok: true };
  } catch {
    // @silent-fallback-ok: an inconclusive probe is UNSUPPORTED, so no outside text reaches an unhardened Gemini.
    return { ok: false, reason: 'probe-failed' };
  }
}

/** Test helper. */
export function __resetGeminiToolFreeCache(): void {
  flagsOk.clear();
}

/** A private scratch folder (0700) holding the deny-all policy (0600). Remove it with `cleanup()` after the call. */
export function createGeminiToolFreeScratch(): { dir: string; policyPath: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-gemini-toolfree-'));
  fs.chmodSync(dir, 0o700);
  const policyPath = path.join(dir, 'deny-all.toml');
  fs.writeFileSync(policyPath, GEMINI_TOOL_FREE_POLICY, { mode: 0o600, flag: 'wx' });
  return {
    dir,
    policyPath,
    // @silent-fallback-ok: a scratch folder left behind holds only the fixed policy text, never prompt data.
    cleanup: () => { try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'src/core/geminiToolFreeProfile.ts:cleanup' }); } catch { /* see above */ } },
  };
}
