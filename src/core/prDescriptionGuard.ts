/**
 * Pull request description guard (docs/specs/pr-description-route.md sections 5 and 6).
 *
 * Governed by: Signal vs. Authority; Verify the State, Not Its Symbol; A Decision That Can
 * Block Must Live Where the Checks Can See It.
 *
 * The refuse/allow decision lives here, in TypeScript, as `decidePrDescriptionEdit`: a pure
 * function whose every live fact (the checkout's repository, whether issues/<n> is a pull
 * request, which repository a GraphQL node id belongs to, whether the governed route is
 * ready) is passed in. The type checker, the lints and the unit rows all see it.
 *
 * The installed dangerous-command-guard.sh carries only a small shell shim
 * (`PR_DESCRIPTION_GUARD` below): it spots a candidate command, runs the compiled helper
 * (src/core/prDescriptionGuardCli.ts) under a time limit, and maps its exit code. The shim is
 * shared by every writer of the guard: new agents (init.ts), updated agents
 * (PostUpdateMigrator, always overwritten) and the setup template
 * (src/templates/hooks/dangerous-command-guard.sh, which carries it byte for byte; a parity
 * test keeps the three in step).
 *
 * A deterministic chokepoint, not a sandbox: it refuses a shell command only when the command's
 * own words SHOW that it changes a pull request description on a configured repository, and
 * names the GitHub connector route. It never judges content. "Shown" means: `gh pr edit` with a
 * body option; a `gh api` PATCH with a visible `body` field; a `curl` PATCH whose parsed JSON or
 * form payload has a `body` field; or a GraphQL `updatePullRequest` whose input visibly carries
 * `body`. Where the words do not show it (an opaque payload read from a file, stdin or a
 * variable; a GraphQL text that only mentions the mutation; an unknown node id; an issues/<n>
 * lookup that could not run; a command the reader cannot parse) it allows and records the edit
 * as `unverified-raw-edit` instead of refusing (Signal vs. Authority). A provably title-only or
 * state-only edit is left alone and not recorded. During a readiness lapse a refusal stays a
 * refusal and names the lapse. Stated gaps live in the spec: GraphQL read from a file or
 * --input, commands inside wrapper scripts, and Python or Node fetch calls.
 */
import path from 'node:path';

// ── The shell shim (interpolated by init.ts and PostUpdateMigrator; carried by the template) ──

/**
 * The shell part of the guard. It must not contain a backtick or a dollar-brace, because
 * init.ts and the migrator interpolate it into a template literal. It decides nothing: exit 2
 * from the helper refuses, every other outcome (allow, a missing helper, a missing node, a
 * timeout, a crash) allows. The helper writes its own refusal text to stderr.
 */
export const PR_DESCRIPTION_GUARD = String.raw`# Pull request descriptions change only through the GitHub connector.
# Command-line description edits used to reach GitHub with no gate at all.
# The decision lives in TypeScript (decidePrDescriptionEdit in src/core/prDescriptionGuard.ts), where
# the checks can see it. This shim only spots a candidate, runs the compiled helper under a time limit,
# and maps its exit code: 2 refuses (the helper prints why), anything else allows. The helper reads
# github.prDescriptionGuard.enabled and the server's readiness itself. Spec: docs/specs/pr-description-route.md section 5
pr_description_run_limited() {
  if command -v timeout >/dev/null 2>&1; then timeout 12 "$@"
  elif command -v gtimeout >/dev/null 2>&1; then gtimeout 12 "$@"
  elif command -v perl >/dev/null 2>&1; then perl -e 'alarm shift; exec @ARGV or exit 1' 12 "$@"
  else "$@"
  fi
}
if printf '%s' "$INPUT" | grep -qiE '(^|[^A-Za-z0-9_.-])(gh|curl)([^A-Za-z0-9_.-]|$)' && printf '%s' "$INPUT" | grep -qiE 'edit|patch|updatepullrequest'; then
  PR_DESCRIPTION_CLI=""
  for PR_DESCRIPTION_CANDIDATE in "$INSTAR_DIR/shadow-install/node_modules/instar/dist/core/prDescriptionGuardCli.js" "$INSTAR_DIR/../dist/core/prDescriptionGuardCli.js"; do
    if [ -f "$PR_DESCRIPTION_CANDIDATE" ]; then
      PR_DESCRIPTION_CLI="$PR_DESCRIPTION_CANDIDATE"
      break
    fi
  done
  if [ -n "$PR_DESCRIPTION_CLI" ] && command -v node >/dev/null 2>&1; then
    printf '%s' "$INPUT" | pr_description_run_limited node "$PR_DESCRIPTION_CLI" --instar-dir "$INSTAR_DIR"
    if [ "$?" -eq 2 ]; then
      exit 2
    fi
  else
    # No helper or no node: the guard cannot decide, so it allows and leaves a line for the health check.
    mkdir -p "$INSTAR_DIR/logs" 2>/dev/null
    printf '{"at":"%s","event":"helper-unavailable"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$INSTAR_DIR/logs/pr-description-guard.jsonl" 2>/dev/null
  fi
fi
`;

// ── Configuration ────────────────────────────────────────────────────────────────────────────

/**
 * Repositories that have the governed description route (the connector plus its Changes
 * approval). Elsewhere a raw edit has no governed alternative, so it is left alone. Config
 * (github.prDescriptionGuard.repositories) can add repositories; this fallback is always
 * included, so no config edit can take the guard off the Instar repository.
 */
export const PR_DESCRIPTION_FALLBACK_REPOS: readonly string[] = ['jkheadley/instar'];

const REPO_SHAPE = /^[^/\s]+\/[^/\s]+$/;

/** github.prDescriptionGuard.enabled must be exactly true. Unset, false, "true" or an unreadable config is off. */
export function prDescriptionGuardEnabled(config: unknown): boolean {
  const github = isRecord(config) ? config.github : undefined;
  const guard = isRecord(github) ? github.prDescriptionGuard : undefined;
  return isRecord(guard) && guard.enabled === true;
}

/** The configured repositories, lowercased, always including the fallback. */
export function configuredPrDescriptionRepos(config: unknown): string[] {
  const found = new Set<string>(PR_DESCRIPTION_FALLBACK_REPOS);
  const github = isRecord(config) ? config.github : undefined;
  const guard = isRecord(github) ? github.prDescriptionGuard : undefined;
  const listed = isRecord(guard) ? guard.repositories : undefined;
  if (Array.isArray(listed)) {
    for (const entry of listed) {
      if (typeof entry === 'string' && REPO_SHAPE.test(entry.trim())) found.add(entry.trim().toLowerCase());
    }
  }
  return [...found];
}

/** The command text from a PreToolUse hook payload (tool_input.command), or the raw text when it is not JSON. */
export function commandTextFromHookInput(raw: string): string {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return raw;
  }
  if (!isRecord(payload)) return raw;
  const tool = isRecord(payload.tool_input) ? payload.tool_input : {};
  for (const container of [tool, payload]) {
    for (const field of ['command', 'cmd']) {
      const value = container[field];
      if (typeof value === 'string' && value) return value;
    }
  }
  return raw;
}

/** owner/repo (lowercased) for every GitHub remote in a git config file's text. */
export function githubRemotesFromGitConfig(text: string): string[] {
  const found: string[] = [];
  let inRemote = false;
  for (const line of text.split(/\r?\n/)) {
    const section = /^\s*\[\s*([^\]\s]+)(?:\s+"[^"]*")?\s*\]/.exec(line);
    if (section) {
      inRemote = (section[1] ?? '').toLowerCase() === 'remote';
      continue;
    }
    if (!inRemote) continue;
    const url = /^\s*url\s*=\s*(.+?)\s*$/i.exec(line);
    if (!url) continue;
    const m = /github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url[1] ?? '');
    if (m) {
      const repo = `${m[1]}/${m[2]}`.toLowerCase();
      if (!found.includes(repo)) found.push(repo);
    }
  }
  return found;
}

/** The repository gh would use for a call with no explicit repository: a configured remote wins, else the first. */
export function pickCheckoutRemote(remotes: readonly string[], configuredRepos: readonly string[]): string | null {
  const configured = new Set(configuredRepos.map((r) => r.toLowerCase()));
  return remotes.find((r) => configured.has(r.toLowerCase())) ?? remotes[0] ?? null;
}

/** owner/repo from OWNER/REPO, HOST/OWNER/REPO or a GitHub URL, lowercased ('' when it has no two parts). */
export function repoOfSpec(spec: string): string {
  let s = spec.trim().replace(/^[a-z]+:\/\//i, '');
  s = s.replace(/\/+$/, '').replace(/\.git$/, '');
  let parts = s.split('/').filter(Boolean);
  const pull = parts.indexOf('pull');
  if (pull >= 0) parts = parts.slice(0, pull);
  return parts.length >= 2 ? parts.slice(-2).join('/').toLowerCase() : '';
}

// ── The decision ─────────────────────────────────────────────────────────────────────────────

export type PrLookup = 'pr' | 'issue' | 'unknown';
/**
 * `unverified-raw-edit`: an edit whose words do not show whether it changes a description. `title-only-allowed`: an edit
 * on a configured repository's pull request whose visible fields hold no body (a title-only edit), allowed and recorded
 * so the allow path leaves evidence too (B).
 */
export type PrDescriptionRecordKind = 'unverified-raw-edit' | 'title-only-allowed' | 'observe-mode-allowed';

export interface PrDescriptionReadiness {
  ready: boolean;
  reason: string;
  /**
   * Observe mode (round 6, A Safeguard Must Leave a Benefit): the installation has no surface for the full-diff card (no
   * private viewer and no documents surface), so an indivisible oversized edit would have no governed route. Such an
   * installation keeps the guard in observe mode: a visible description edit is allowed and recorded
   * (`observe-mode-allowed`, then read back against the last known body), never refused. Only the server says so.
   */
  observe?: boolean;
}

export interface PrDescriptionGuardContext {
  /** owner/repo of the checkout the command starts in (GH_REPO wins when set), or null. */
  cwdRemote: string | null;
  /** Repositories with the governed route. The fallback is always added. */
  configuredRepos: string[];
  /** Live check: is <n> in owner/repo a pull request? Absent means 'unknown'. */
  lookupIsPullRequest?: (owner: string, repo: string, n: number) => PrLookup;
  /**
   * Live check: which repository (owner/name) holds this pull request node id. null means GitHub
   * answered that the id is not a pull request; 'unknown' means the check could not run. Absent
   * means 'unknown'.
   */
  resolveNodeRepo?: (nodeId: string) => string | null | 'unknown';
  /** From the server's guard-readiness route (section 6). */
  readiness: PrDescriptionReadiness;
  /** The directory the command starts in, used to follow a cd. Optional. */
  cwd?: string;
  /** owner/repo for another directory (a cd earlier in the command). Absent means a cd elsewhere leaves no known repository. */
  remoteForDir?: (dir: string) => string | null;
  /** Home directory for a bare cd or cd ~. Optional. */
  homeDir?: string;
}

export type PrDescriptionClassifyContext = Omit<PrDescriptionGuardContext, 'readiness'>;

export interface PrDescriptionDecision {
  verdict: 'refuse' | 'allow' | 'allow-recorded';
  reason: string;
  record?: PrDescriptionRecordKind;
  /** The repository the matched edit targets (lowercased owner/name), when known. */
  repo?: string;
  /** The pull request (or issue) number the matched edit targets, when visible. */
  prNumber?: number;
}

/** Shown on a refusal, after the specific reason. Names the governed route. */
export const PR_DESCRIPTION_REFUSAL_HEADER = 'BLOCKED: this command would change a pull request description from the command line (PR description route).';
export const PR_DESCRIPTION_REFUSAL_ROUTE = [
  'Pull request descriptions change only through the GitHub connector: the github_update_pull_request tool, which carries its Changes approval (a long description gets a diff card to approve).',
  'To record a hold lift or status, comment instead (gh pr comment). No reply lifts this block; do not reach the same edit another way (a script, curl, another API call).',
].join('\n');

export function prDescriptionRefusalMessage(reason: string): string {
  return `${PR_DESCRIPTION_REFUSAL_HEADER}\nWhy: ${reason}\n${PR_DESCRIPTION_REFUSAL_ROUTE}\n`;
}

/**
 * The guard's whole decision. Pure: every live fact comes in through ctx.
 *
 * - refuse: the command's own words show that it changes a description on a configured repository
 *   (a visible body field, never an opaque payload). While the route is ready the refusal points to
 *   the connector; while it is not ready (a lapse) it still refuses and names the lapse (section 6:
 *   raw edits wait for the route).
 * - allow-recorded 'unverified-raw-edit': an edit that may change a description but whose words do
 *   not show it (an opaque payload, a GraphQL text that only mentions the mutation, an unknown node
 *   id, an issues/<n> PATCH whose pull request check could not run, or a command the reader cannot
 *   parse).
 * - allow-recorded 'title-only-allowed': a pull request edit on a configured repository whose visible fields hold no
 *   body (a title-only or state-only edit). An unverified edit in the same command takes precedence.
 * - allow: everything else.
 */
export function decidePrDescriptionEdit(command: string, ctx: PrDescriptionGuardContext): PrDescriptionDecision {
  return applyPrDescriptionReadiness(classifyPrDescriptionEdit(command, ctx), ctx.readiness);
}

/**
 * During a readiness lapse a refusal stays a refusal and names the lapse, and the server raises a degradation alert
 * (this spec's own decision, section 6, listed under "Ruled divergences": the guard exists to close the raw-edit hole,
 * and a lapse that opened it would make the hole reachable by anything that can cause a lapse). The one exception is the
 * server's own observe mode (an installation with no full-diff surface): there the edit is allowed and recorded. Every
 * other verdict is unchanged.
 */
export function applyPrDescriptionReadiness(decision: PrDescriptionDecision, readiness: PrDescriptionReadiness): PrDescriptionDecision {
  if (decision.verdict !== 'refuse' || readiness.ready === true) return decision;
  if (readiness.observe === true) {
    return { ...decision, verdict: 'allow-recorded', record: 'observe-mode-allowed',
      reason: `${decision.reason} This installation keeps the guard in observe mode (${readiness.reason || 'no full-diff surface'}), so the edit is allowed, recorded and read back.` };
  }
  return {
    ...decision,
    reason: `${decision.reason} The description route is not ready right now (${readiness.reason || 'no reason given'}); a health alert has been raised, and the edit waits until the route is back.`,
  };
}

class Refuse extends Error {
  constructor(message: string, readonly repo: string, readonly prNumber?: number) {
    super(message);
  }
}

interface ScanState {
  cwd: string | undefined;
  remote: string | null;
  /** Round 11: GH_REPO exported earlier in the same command (`export GH_REPO=...`). It wins over the checkout's remote for gh. */
  ghRepo?: string;
  /**
   * Round 14: GH_REPO set by a bare assignment (`GH_REPO=x;`) and not exported in this command. A later `export GH_REPO`
   * exports it; until then gh sees it only if the parent already exported GH_REPO, which the guard cannot know, so a value
   * other than the checkout's remote leaves the repository unknown.
   */
  ghRepoAssigned?: string;
}

/** Round 14: a GH_REPO whose value the guard cannot read (a variable, a substitution, no OWNER/REPO). The repository is unknown. */
const GH_REPO_UNREADABLE = '\u0000gh-repo-unreadable';

interface ScanEnv {
  ctx: PrDescriptionClassifyContext;
  configured: Set<string>;
  unverified: { reason: string; repo: string; prNumber?: number } | null;
  /** B: a visible edit with no body on a configured repository's pull request (recorded when nothing unverified is). */
  titleOnly: { reason: string; repo: string; prNumber?: number } | null;
}

/** The decision before readiness: what the command's own words do. Pure. */
export function classifyPrDescriptionEdit(command: string, ctx: PrDescriptionClassifyContext): PrDescriptionDecision {
  const configured = new Set<string>(PR_DESCRIPTION_FALLBACK_REPOS);
  for (const r of ctx.configuredRepos) if (typeof r === 'string' && REPO_SHAPE.test(r.trim())) configured.add(r.trim().toLowerCase());
  const startRemote = ctx.cwdRemote ? ctx.cwdRemote.toLowerCase() : null;
  const env: ScanEnv = { ctx, configured, unverified: null, titleOnly: null };
  try {
    scan(command, 0, { cwd: ctx.cwd, remote: startRemote }, env);
  } catch (err) { // @silent-fallback-ok: an unparseable command is allowed AND recorded (allow-recorded below), per spec §5
    if (err instanceof Refuse) {
      return { verdict: 'refuse', reason: err.message, repo: err.repo, ...(err.prNumber !== undefined ? { prNumber: err.prNumber } : {}) };
    }
    // A command the reader cannot parse does not show a description edit (Signal vs. Authority), so
    // it is allowed and recorded, never refused. The repository named on the record is the
    // checkout's when it is configured, else the fallback, which is always configured.
    const repo = startRemote && configured.has(startRemote) ? startRemote : (PR_DESCRIPTION_FALLBACK_REPOS[0] as string);
    return { verdict: 'allow-recorded', record: 'unverified-raw-edit', reason: 'the guard could not read this command, so it is allowed and recorded.', repo };
  }
  if (env.unverified) {
    return {
      verdict: 'allow-recorded',
      record: 'unverified-raw-edit',
      reason: env.unverified.reason,
      repo: env.unverified.repo,
      ...(env.unverified.prNumber !== undefined ? { prNumber: env.unverified.prNumber } : {}),
    };
  }
  if (env.titleOnly) {
    return {
      verdict: 'allow-recorded',
      record: 'title-only-allowed',
      reason: env.titleOnly.reason,
      repo: env.titleOnly.repo,
      ...(env.titleOnly.prNumber !== undefined ? { prNumber: env.titleOnly.prNumber } : {}),
    };
  }
  return { verdict: 'allow', reason: 'no pull request description edit on a configured repository.' };
}

// ── Shell reading (the same reading the shell reader did, now type-checked) ──────────────────

const SHELLS = ['sh', 'bash', 'zsh', 'dash', 'ksh'];
const PREFIXES = ['env', 'command', 'builtin', 'exec', 'nohup', 'time', 'sudo', 'nice', 'timeout', 'xargs', 'caffeinate', 'stdbuf'];
const VALUE_FLAGS: Record<string, string[]> = {
  xargs: ['-I', '-J', '-n', '-P', '-L', '-d', '-E', '-s', '-R'],
  timeout: ['-s', '-k', '--signal', '--kill-after'],
  nice: ['-n'],
  sudo: ['-u', '-g', '-C', '-D'],
  env: ['-u', '-C', '-S'],
};
const PLACEHOLDER_OWNERS = ['{owner}', ':owner'];
const PLACEHOLDER_REPOS = ['{repo}', ':repo'];
const SEPARATORS = new Set([';', '&&', '||', '|', '|&', '&', '\n', '(', ')', ';;']);
const OPERATORS = ['<<<', '&&', '||', '|&', ';;', '>>', '<<', '>&', '<&', '&>', '>|', ';', '&', '|', '(', ')', '<', '>', '\n'];
const OPERATOR_CHARS = ';&|()<>\n';
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const API_PATH = /^(?:https?:\/\/api\.github\.com)?\/?repos\/([^/\s?#]+)\/([^/\s?#]+)\/(pulls|issues)\/([0-9]+)\/?(?:[?#].*)?$/i;
const CURL_URL = /api\.github\.com\/repos\/([^/\s?#]+)\/([^/\s?#]+)\/pulls\/([0-9]+)\/?(?:[?#"'\s]|$)/i;
const PR_URL = /^https?:\/\/[^/]*github\.com\/[^/]+\/[^/]+\/pull\/([0-9]+)/i;

function baseName(word: string): string {
  return word.slice(word.lastIndexOf('/') + 1);
}

/** POSIX-style word splitting with shell operators as their own tokens. Throws on an unterminated quote. */
export function shellWords(source: string): string[] {
  const out: string[] = [];
  let word = '';
  let inWord = false;
  const flush = () => {
    if (inWord) out.push(word);
    word = '';
    inWord = false;
  };
  let i = 0;
  const n = source.length;
  while (i < n) {
    const c = source[i] as string;
    if (c === ' ' || c === '\t' || c === '\r') {
      flush();
      i += 1;
      continue;
    }
    if (c === '\\') {
      if (i + 1 < n) {
        if (source[i + 1] !== '\n') {
          word += source[i + 1];
          inWord = true;
        }
        i += 2;
      } else {
        word += c;
        inWord = true;
        i += 1;
      }
      continue;
    }
    if (c === "'") {
      const j = source.indexOf("'", i + 1);
      if (j < 0) throw new Error('unterminated single quote');
      word += source.slice(i + 1, j);
      inWord = true;
      i = j + 1;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let buf = '';
      for (;;) {
        if (j >= n) throw new Error('unterminated double quote');
        const d = source[j] as string;
        if (d === '"') break;
        if (d === '\\' && j + 1 < n) {
          const e = source[j + 1] as string;
          if (e === '"' || e === '\\' || e === '$' || e === String.fromCharCode(96)) {
            buf += e;
            j += 2;
            continue;
          }
          if (e === '\n') {
            j += 2;
            continue;
          }
        }
        buf += d;
        j += 1;
      }
      word += buf;
      inWord = true;
      i = j + 1;
      continue;
    }
    if (OPERATOR_CHARS.includes(c)) {
      flush();
      const op = OPERATORS.find((o) => source.startsWith(o, i)) ?? c;
      out.push(op);
      i += op.length;
      continue;
    }
    word += c;
    inWord = true;
    i += 1;
  }
  flush();
  return out;
}

/** Command substitutions outside single quotes: the shell runs these even inside echo text. */
export function commandSubstitutions(source: string): string[] {
  const found: string[] = [];
  let quote: string | null = null;
  let i = 0;
  const n = source.length;
  const tick = String.fromCharCode(96);
  while (i < n) {
    const c = source[i] as string;
    if (quote === "'") {
      if (c === "'") quote = null;
      i += 1;
      continue;
    }
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === "'" && quote === null) {
      quote = "'";
    } else if (c === '"') {
      quote = quote === '"' ? null : '"';
    } else if (source.startsWith('$(', i) && !source.startsWith('$((', i)) {
      let depth = 1;
      let j = i + 2;
      while (j < n && depth) {
        if (source[j] === '(') depth += 1;
        else if (source[j] === ')') depth -= 1;
        j += 1;
      }
      found.push(source.slice(i + 2, depth ? j : j - 1));
      i = j;
      continue;
    } else if (c === tick) {
      let j = source.indexOf(tick, i + 1);
      if (j < 0) j = n;
      found.push(source.slice(i + 1, j));
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return found;
}

function stripPrefixes(input: readonly string[]): string[] {
  let argv = [...input];
  while (argv.length && ASSIGNMENT.test(argv[0] as string)) argv.shift();
  while (argv.length && PREFIXES.includes(baseName(argv[0] as string))) {
    const name = baseName(argv.shift() as string);
    while (argv.length) {
      const head = argv[0] as string;
      if ((VALUE_FLAGS[name] ?? []).includes(head)) {
        argv = argv.slice(2);
      } else if (head.startsWith('-') || ASSIGNMENT.test(head) || ((name === 'timeout' || name === 'nice') && /^[0-9.]+[smhd]?$/.test(head))) {
        argv.shift();
      } else {
        break;
      }
    }
  }
  return argv;
}

/** First word of the command that owns a heredoc started on this line. */
function heredocConsumer(prefixText: string): string {
  let parts: string[];
  try {
    parts = shellWords(prefixText);
  } catch { // @silent-fallback-ok: an unparseable heredoc prefix names no consumer; the caller treats it as no description edit
    return '';
  }
  let segment: string[] = [];
  for (const part of parts) {
    if (SEPARATORS.has(part)) segment = [];
    else segment.push(part);
  }
  const argv = stripPrefixes(segment);
  return argv.length ? baseName(argv[0] as string) : '';
}

/** Returns the code without heredoc bodies, and the bodies (or substitutions in them) the shell will run. */
function splitHeredocs(source: string): { code: string; run: string[] } {
  const lines = source.split('\n');
  const code: string[] = [];
  const run: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] as string;
    code.push(line);
    i += 1;
    const heredoc = /<<(-?)[ \t]*(["']?)([A-Za-z_][A-Za-z0-9_]*)\2/g;
    let match: RegExpExecArray | null;
    while ((match = heredoc.exec(line)) !== null) {
      if (match.index > 0 && line[match.index - 1] === '<') continue; // a here-string (<<<), not a heredoc
      const stripTabs = match[1] === '-';
      const marker = match[3] as string;
      const body: string[] = [];
      while (i < lines.length) {
        const raw = lines[i] as string;
        const candidate = stripTabs ? raw.replace(/^\t+/, '') : raw;
        if (candidate.replace(/\r+$/, '') === marker) {
          i += 1;
          break;
        }
        body.push(raw);
        i += 1;
      }
      const text = body.join('\n');
      const owner = heredocConsumer(line.slice(0, match.index));
      if (SHELLS.includes(owner) || owner === 'source' || owner === '.' || owner === 'eval') run.push(text);
      else if (!match[2]) run.push(...commandSubstitutions(text));
    }
  }
  return { code: code.join('\n'), run };
}

/** Every value given to a flag, in the forms -X V, -XV, --long V and --long=V. */
function flagValues(args: readonly string[], short: string, long: string): string[] {
  const values: string[] = [];
  let i = 0;
  while (i < args.length) {
    const a = args[i] as string;
    if (a === short || a === long) {
      if (i + 1 < args.length) values.push(args[i + 1] as string);
      i += 2;
      continue;
    }
    if (long && a.startsWith(long + '=')) values.push(a.slice(long.length + 1));
    else if (short && a.startsWith(short) && a.length > short.length && !a.startsWith('--')) values.push(a.slice(short.length));
    i += 1;
  }
  return values;
}

function isPatch(args: readonly string[], short: string, long: string): boolean {
  return flagValues(args, short, long).some((v) => v.trim().toUpperCase() === 'PATCH');
}

/**
 * What a payload visibly does to the description (decision 1, Signal vs. Authority):
 * - 'body': a visible field named `body` (the command shows it changes the description);
 * - 'opaque': the payload cannot be read from the command (a file, stdin or a variable), so it might;
 * - 'bodyless': every field is visible and none of them is `body` (a title-only or state-only edit);
 * - 'none': no payload at all, so nothing changes.
 * Only 'body' may refuse. 'opaque' is allowed and recorded as `unverified-raw-edit`.
 */
export type PayloadEffect = 'body' | 'opaque' | 'bodyless' | 'none';

const BODY_KEY = /^body(\[.*\])?$/i;

/** One `key=value` field: its key decides. A missing `=` or a key from a variable is unreadable. */
function fieldKeyEffect(field: string): 'body' | 'opaque' | 'bodyless' {
  const eq = field.indexOf('=');
  if (eq <= 0) return 'opaque';
  const key = field.slice(0, eq).trim();
  if (key.includes('$') || key.includes(String.fromCharCode(96))) return 'opaque';
  return BODY_KEY.test(key) ? 'body' : 'bodyless';
}

/** Folds several effects: any body wins, then any opaque, then bodyless, else none. */
function foldEffects(effects: ReadonlyArray<PayloadEffect>): PayloadEffect {
  if (effects.includes('body')) return 'body';
  if (effects.includes('opaque')) return 'opaque';
  if (effects.includes('bodyless')) return 'bodyless';
  return 'none';
}

/**
 * A `gh api` payload. `-f`/`--raw-field` and `-F`/`--field` fields are judged by their visible key
 * (`-F body=@file` visibly sets body; `-F title=@file` visibly sets only the title). `--input` is opaque.
 */
export function ghPayloadEffect(args: readonly string[]): PayloadEffect {
  const fields = [...flagValues(args, '-f', '--raw-field'), ...flagValues(args, '-F', '--field')];
  const effects: PayloadEffect[] = fields.map(fieldKeyEffect);
  if (args.some((a) => a === '--input' || a.startsWith('--input='))) effects.push('opaque');
  return foldEffects(effects);
}

function longFlagValues(args: readonly string[], long: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (a === long) { if (i + 1 < args.length) values.push(args[i + 1] as string); i++; }
    else if (a.startsWith(long + '=')) values.push(a.slice(long.length + 1));
  }
  return values;
}

/** One url-encoded form text (`a=1&b=2`): its keys decide. */
function formTextEffect(text: string): PayloadEffect {
  const parts = text.split('&').filter((p) => p.length > 0);
  if (!parts.length) return 'none';
  return foldEffects(parts.map((p) => {
    const eq = p.indexOf('=');
    if (eq <= 0) return 'opaque';
    let key = p.slice(0, eq);
    try { key = decodeURIComponent(key.replace(/\+/g, ' ')); } catch { return 'opaque'; } // @silent-fallback-ok: an undecodable key is unreadable, so opaque (recorded, never refused)
    return fieldKeyEffect(`${key}=`);
  }));
}

/** One `--data-urlencode` value: `name=content`, `name@file`, `=content` or `content`. */
function urlencodeEffect(value: string): PayloadEffect {
  const m = /^([^=@]*)([=@])/.exec(value);
  if (!m || !m[1]) return 'opaque';
  return fieldKeyEffect(`${m[1]}=`);
}

/**
 * A `curl` payload. A parsed JSON object with a `body` key, or a form field named `body` (`-F`,
 * `--form`, `--form-string`, `--data-urlencode`, or url-encoded `-d` text), shows a description
 * change. Unreadable: an `@file` or stdin value, an upload (`-T`), a variable, a payload that is
 * neither one JSON object nor form text.
 */
export function curlPayloadEffect(args: readonly string[]): PayloadEffect {
  const effects: PayloadEffect[] = [];
  if (args.some((a) => a === '-T' || a === '--upload-file' || a.startsWith('--upload-file=') || (a.startsWith('-T') && !a.startsWith('--')))) effects.push('opaque');
  const forms = [...flagValues(args, '-F', '--form'), ...longFlagValues(args, '--form-string')];
  effects.push(...forms.map(fieldKeyEffect));
  effects.push(...longFlagValues(args, '--data-urlencode').map(urlencodeEffect));
  const fileable = [...flagValues(args, '-d', '--data'), ...longFlagValues(args, '--data-ascii'), ...longFlagValues(args, '--data-binary'), ...longFlagValues(args, '--json')];
  if (fileable.some((v) => v.startsWith('@'))) effects.push('opaque');
  const parts = [...fileable.filter((v) => !v.startsWith('@')), ...longFlagValues(args, '--data-raw')];
  const json: Array<Record<string, unknown> | null> = parts.map((v) => {
    try {
      const parsed: unknown = JSON.parse(v);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
    } catch { return null; } // @silent-fallback-ok: not JSON; judged as form text below
  });
  if (json.some((o) => o !== null && Object.keys(o).some((k) => BODY_KEY.test(k.trim())))) effects.push('body');
  else if (parts.length === 1 && json[0]) effects.push('bodyless');
  else if (parts.length > 0) {
    // curl joins several data parts with '&'. JSON mixed with other parts, or text that is not
    // form-shaped, cannot be read.
    effects.push(json.some((o) => o !== null) ? 'opaque' : formTextEffect(parts.join('&')));
  }
  return foldEffects(effects);
}

/** Replaces every GraphQL string literal (block strings and ordinary strings) with an empty string. Pure. */
export function stripGraphqlStrings(query: string): string {
  return query.replace(/"""[\s\S]*?"""/g, '""').replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
}

/**
 * The GraphQL query and its variables, read separately (G): from gh's `query=` field and its other fields (a variable
 * `name=value`, or a nested `name[key]=value`), or from a curl JSON payload's `query` and `variables`. `variables` is
 * null when the variables are not visible (a file, stdin, `--input`, a payload that is not JSON). Pure.
 */
export function graphqlParts(args: readonly string[], tool: 'gh' | 'curl' = 'gh'): { query: string | null; variables: Record<string, unknown> | null } {
  const ghFields = tool === 'gh' ? [...flagValues(args, '-f', '--raw-field'), ...flagValues(args, '-F', '--field')] : [];
  if (tool === 'gh') {
    let query: string | null = null;
    let variables: Record<string, unknown> | null = args.includes('--input') ? null : {};
    for (const f of ghFields) {
      const eq = f.indexOf('=');
      if (eq <= 0) continue;
      const key = f.slice(0, eq);
      const value = f.slice(eq + 1);
      if (key === 'query') { query = value.startsWith('@') ? null : value; continue; }
      if (value.startsWith('@')) { variables = null; continue; }
      if (!variables) continue;
      const m = /^([A-Za-z_][A-Za-z0-9_]*)((?:\[[^\]]*\])*)$/.exec(key);
      if (!m) { variables = null; continue; }
      const path = [...(m[2] as string).matchAll(/\[([^\]]*)\]/g)].map((x) => x[1] as string);
      let at: Record<string, unknown> = variables;
      let name = m[1] as string;
      for (const k of path) {
        if (!isRecord(at[name])) at[name] = {};
        at = at[name] as Record<string, unknown>;
        name = k;
      }
      at[name] = value;
    }
    return { query, variables };
  }
  const data = [...flagValues(args, '-d', '--data'), ...longFlagValues(args, '--data-raw'), ...longFlagValues(args, '--data-binary'), ...longFlagValues(args, '--json')];
  for (const v of data) {
    if (v.startsWith('@')) return { query: null, variables: null };
    try {
      const parsed: unknown = JSON.parse(v);
      if (isRecord(parsed) && typeof parsed.query === 'string') {
        return { query: parsed.query, variables: parsed.variables === undefined ? {} : isRecord(parsed.variables) ? parsed.variables : null };
      }
    } catch { /* @silent-fallback-ok: not JSON; the query is not visible */ }
  }
  return { query: null, variables: null };
}

/**
 * What a GraphQL `updatePullRequest` call visibly does (G). 'body' only when (a) `body` is a literal key in the
 * mutation's inline input object (string literals stripped first, so a title that says "body:" is not a key), or (b) the
 * input is a variable (`input: $v`), the variables object is parsed, and `body` is inside that variable's object.
 * 'bodyless' when the inline input, or the parsed input variable, is visible and holds no `body`. Otherwise 'opaque': the
 * edit is allowed and recorded as `unverified-raw-edit`, and the readback is relied on. Pure.
 */
export function graphqlUpdateEffect(args: readonly string[], tool: 'gh' | 'curl' = 'gh'): PayloadEffect {
  const { query, variables } = graphqlParts(args, tool);
  if (query === null) return 'opaque';
  const text = stripGraphqlStrings(query);
  const effects: PayloadEffect[] = [];
  // The mutation field itself, not a type name such as UpdatePullRequestInput.
  const re = /updatePullRequest(?![A-Za-z0-9_])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > 0 && /[A-Za-z0-9_]/.test(text[m.index - 1] as string)) continue;
    const after = text.slice(m.index + m[0].length);
    const open = /^\s*\(\s*input\s*:\s*/i.exec(after);
    if (!open) { effects.push('opaque'); continue; }
    const rest = after.slice(open[0].length);
    if (rest.startsWith('{')) {
      let depth = 0;
      let end = -1;
      for (let i = 0; i < rest.length; i += 1) {
        if (rest[i] === '{') depth += 1;
        else if (rest[i] === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
      }
      if (end < 0) { effects.push('opaque'); continue; }
      effects.push(/(^|[^A-Za-z0-9_])body\s*:/.test(rest.slice(1, end)) ? 'body' : 'bodyless');
      continue;
    }
    // input: $var. Judged only from the parsed variables object, never from text elsewhere in the command.
    const v = /^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(rest);
    if (!v || !variables) { effects.push('opaque'); continue; }
    const input = variables[v[1] as string];
    if (!isRecord(input)) { effects.push('opaque'); continue; }
    effects.push(Object.keys(input).some((k) => k === 'body') ? 'body' : 'bodyless');
  }
  return effects.length ? foldEffects(effects) : 'opaque';
}

/**
 * Pull request node ids visible in a GraphQL updatePullRequest call: a literal
 * `pullRequestId: "X"`, or `pullRequestId: $var` with the variable given as a field or in a
 * JSON variables object. `opaque` is true when a variable is named but its value is not visible.
 */
export function graphqlPullRequestNodeIds(args: readonly string[]): { ids: string[]; opaque: boolean } {
  const text = args.join(' ');
  const ids: string[] = [];
  let opaque = false;
  const add = (id: string) => {
    if (id && !ids.includes(id)) ids.push(id);
  };
  for (const m of text.matchAll(/pullRequestId\s*:\s*\\*["']([^"'\\\s]+)\\*["']/gi)) add(m[1] as string);
  const fields = [...flagValues(args, '-f', '--raw-field'), ...flagValues(args, '-F', '--field')];
  for (const m of text.matchAll(/pullRequestId\s*:\s*\$([A-Za-z_][A-Za-z0-9_]*)/gi)) {
    const name = m[1] as string;
    let found = false;
    for (const field of fields) {
      if (field.startsWith(name + '=') && !field.startsWith(name + '=@')) {
        add(field.slice(name.length + 1));
        found = true;
      }
    }
    const json = new RegExp('\\\\*"' + name + '\\\\*"\\s*:\\s*\\\\*"([^"\\\\]+)', 'g');
    for (const j of text.matchAll(json)) {
      add(j[1] as string);
      found = true;
    }
    if (!found) opaque = true;
  }
  return { ids, opaque };
}

function noteUnverified(env: ScanEnv, reason: string, repo: string, prNumber?: number): void {
  if (!env.unverified) env.unverified = { reason, repo, ...(prNumber !== undefined ? { prNumber } : {}) };
}

function noteTitleOnly(env: ScanEnv, reason: string, repo: string, prNumber?: number): void {
  if (!env.titleOnly) env.titleOnly = { reason, repo, ...(prNumber !== undefined ? { prNumber } : {}) };
}

function checkGraphql(args: readonly string[], state: ScanState, env: ScanEnv, writer: string, tool: 'gh' | 'curl'): void {
  const effect = graphqlUpdateEffect(args, tool);
  if (effect === 'none') return;
  if (effect === 'opaque') {
    noteUnverified(env, `${writer} with updatePullRequest does not show that its input carries a description (the input variable is not visibly parsed), so the edit is allowed, recorded, and left to the readback.`, state.remote ?? 'unknown');
    return;
  }
  const found = graphqlPullRequestNodeIds(args);
  const ids = [...found.ids];
  const opaque = found.opaque;
  // G: a node id inside a parsed input variable ({input: {pullRequestId: "..."}}) places the edit too.
  const vars = graphqlParts(args, tool).variables;
  if (vars) for (const v of Object.values(vars)) if (isRecord(v) && typeof v.pullRequestId === 'string' && v.pullRequestId && !ids.includes(v.pullRequestId)) ids.push(v.pullRequestId);
  if (effect === 'bodyless') {
    // B: a visible input without body (a title-only edit) is allowed and recorded when it is on a configured repository
    // or cannot be placed.
    const placed = ids.map((id) => (env.ctx.resolveNodeRepo ? env.ctx.resolveNodeRepo(id) : 'unknown'));
    const hit = placed.find((r): r is string => typeof r === 'string' && r !== 'unknown' && env.configured.has(r.toLowerCase()));
    if (hit || ids.length === 0 || opaque || placed.includes('unknown')) noteTitleOnly(env, `${writer} with updatePullRequest changes no description (its visible input has no body), so it is allowed and recorded.`, hit ? hit.toLowerCase() : state.remote ?? 'unknown');
    return;
  }
  let unknown = ids.length === 0 || opaque;
  for (const id of ids) {
    const resolved = env.ctx.resolveNodeRepo ? env.ctx.resolveNodeRepo(id) : 'unknown';
    if (resolved === 'unknown') {
      unknown = true;
    } else if (resolved !== null && env.configured.has(resolved.toLowerCase())) {
      throw new Refuse(`${writer} with updatePullRequest on a pull request in ${resolved.toLowerCase()} replaces its description.`, resolved.toLowerCase());
    }
  }
  if (unknown) {
    noteUnverified(env, `${writer} with updatePullRequest names a pull request this guard could not place in a repository, so the edit is allowed and recorded.`, state.remote ?? 'unknown');
  }
}

function governed(owner: string, repo: string, state: ScanState, env: ScanEnv): string | null {
  if (PLACEHOLDER_OWNERS.includes(owner.toLowerCase()) && PLACEHOLDER_REPOS.includes(repo.toLowerCase())) {
    return state.remote && env.configured.has(state.remote) ? state.remote : null;
  }
  const full = `${owner}/${repo}`.toLowerCase();
  return env.configured.has(full) ? full : null;
}

function prNumberOf(args: readonly string[]): number | undefined {
  for (const a of args) {
    if (/^[0-9]+$/.test(a)) return Number(a);
    const url = PR_URL.exec(a);
    if (url) return Number(url[1]);
  }
  return undefined;
}

function checkGh(args: readonly string[], state: ScanState, env: ScanEnv): void {
  if (args.length >= 2 && args[0] === 'pr' && args[1] === 'edit') {
    const rest = args.slice(2);
    let body = false;
    let title = false;
    for (const a of rest) {
      if (a === '--body' || a === '--body-file' || a === '-b' || a === '-F' || a.startsWith('--body=') || a.startsWith('--body-file=')) body = true;
      else if (!a.startsWith('--') && (a.startsWith('-b') || a.startsWith('-F'))) body = true;
      else if (a === '--title' || a === '-t' || a.startsWith('--title=')) title = true;
    }
    const named = [...flagValues(rest, '-R', '--repo'), ...rest.filter((a) => PR_URL.test(a))];
    const repos = named.length ? named.map(repoOfSpec) : state.remote ? [state.remote] : [];
    const hit = repos.find((r) => env.configured.has(r));
    if (!body) {
      // B: a title edit with no body option changes no description; on a configured repository it is recorded.
      if (title && hit) noteTitleOnly(env, 'gh pr edit with a title and no body option changes no description, so it is allowed and recorded.', hit, prNumberOf(rest));
      return;
    }
    if (hit) throw new Refuse('gh pr edit with a body option replaces the description.', hit, prNumberOf(rest));
    return;
  }
  if (!args.length || args[0] !== 'api') return;
  const rest = args.slice(1);
  if (rest.includes('graphql') && rest.some((a) => a.toLowerCase().includes('updatepullrequest'))) {
    checkGraphql(rest, state, env, 'gh api graphql', 'gh');
  }
  if (!isPatch(rest, '-X', '--method')) return;
  for (const a of rest) {
    const m = API_PATH.exec(a);
    if (!m) continue;
    const owner = m[1] as string;
    const repoName = m[2] as string;
    const number = Number(m[4]);
    const repo = governed(owner, repoName, state, env);
    if (!repo) continue;
    const effect = ghPayloadEffect(rest);
    // No payload leaves the description alone. A title-only or state-only PATCH on a pull request is allowed and
    // recorded (B); on an issue path it is left alone.
    if (effect === 'none') continue;
    if (effect === 'bodyless') {
      if ((m[3] as string).toLowerCase() === 'pulls') noteTitleOnly(env, `gh api PATCH on pull request ${number} with no body field changes no description, so it is allowed and recorded.`, repo, number);
      continue;
    }
    if ((m[3] as string).toLowerCase() === 'pulls') {
      if (effect === 'body') throw new Refuse('gh api PATCH on a pull request with a body field replaces its description.', repo, number);
      noteUnverified(env, `gh api PATCH on pull request ${number} with a payload the guard cannot read (a file, stdin or a variable); it may change the description, so the edit is allowed and recorded.`, repo, number);
      continue;
    }
    // Ask about the same repository the call names (placeholders resolve to the checkout's).
    const placeholder = PLACEHOLDER_OWNERS.includes(owner.toLowerCase());
    const [askOwner, askRepo] = placeholder ? (repo.split('/') as [string, string]) : [owner, repoName];
    const lookup = env.ctx.lookupIsPullRequest ? env.ctx.lookupIsPullRequest(askOwner, askRepo, number) : 'unknown';
    if (lookup === 'issue') continue;
    if (lookup === 'pr' && effect === 'body') {
      throw new Refuse(`gh api PATCH with a body field on issues/${number}, which is a pull request.`, repo, number);
    }
    noteUnverified(env, lookup === 'pr'
      ? `gh api PATCH on issues/${number}, a pull request, with a payload the guard cannot read; it may change the description, so the edit is allowed and recorded.`
      : `gh api PATCH with a body or unreadable payload on issues/${number}; the check for whether it is a pull request could not run, so the edit is allowed and recorded.`, repo, number);
  }
}

function checkCurl(args: readonly string[], state: ScanState, env: ScanEnv): void {
  if (args.some((a) => a.toLowerCase().includes('api.github.com/graphql')) && args.some((a) => a.toLowerCase().includes('updatepullrequest'))) {
    checkGraphql(args, state, env, 'curl to the GitHub GraphQL API', 'curl');
  }
  if (!isPatch(args, '-X', '--request')) return;
  for (const a of args) {
    const m = CURL_URL.exec(a);
    if (!m) continue;
    const repo = `${m[1]}/${m[2]}`.toLowerCase();
    if (!env.configured.has(repo)) continue;
    const effect = curlPayloadEffect(args);
    // No payload leaves the description alone; a title-only or state-only PATCH is allowed and recorded (B).
    if (effect === 'none') continue;
    if (effect === 'bodyless') { noteTitleOnly(env, `curl PATCH on pull request ${m[3]} with no body field changes no description, so it is allowed and recorded.`, repo, Number(m[3])); continue; }
    if (effect === 'body') throw new Refuse('curl PATCH on a GitHub pull request with a body field in its JSON or form payload replaces its description.', repo, Number(m[3]));
    noteUnverified(env, `curl PATCH on pull request ${m[3]} with a payload the guard cannot read (a file, stdin, an upload or a variable); it may change the description, so the edit is allowed and recorded.`, repo, Number(m[3]));
  }
}

function followCd(args: readonly string[], state: ScanState, env: ScanEnv): void {
  const target = args.find((a) => !a.startsWith('-')) ?? '~';
  if (target.includes('$') || target.includes(String.fromCharCode(96))) return;
  let expanded = target;
  if (target === '~' || target.startsWith('~/')) {
    if (!env.ctx.homeDir) {
      state.cwd = undefined;
      state.remote = null;
      return;
    }
    expanded = env.ctx.homeDir + target.slice(1);
  }
  const before = state.cwd;
  let next: string | undefined;
  if (path.posix.isAbsolute(expanded)) next = path.posix.normalize(expanded);
  else if (before) next = path.posix.normalize(path.posix.join(before, expanded));
  else if (path.posix.normalize(expanded) === '.') next = undefined;
  else {
    state.remote = null;
    return;
  }
  if (next === before) return;
  state.cwd = next;
  const remote = next && env.ctx.remoteForDir ? env.ctx.remoteForDir(next) : null;
  state.remote = remote ? remote.toLowerCase() : null;
}

/**
 * Round 11, independent review: the repository a GH_REPO assignment names, as gh reads it (OWNER/REPO,
 * HOST/OWNER/REPO or a URL), lowercased. undefined when the word is not a GH_REPO assignment. Round 14 (independent
 * review): a value the guard cannot read (a variable, a substitution, or no two parts) is GH_REPO_UNREADABLE, an unknown
 * repository, recorded as unverified like a command nested too deeply; it no longer leaves the checkout's remote standing.
 */
function ghRepoOf(word: string): string | undefined {
  if (!word.startsWith('GH_REPO=')) return undefined;
  const value = word.slice('GH_REPO='.length);
  if (value.includes('$') || value.includes(String.fromCharCode(96))) return GH_REPO_UNREADABLE;
  const repo = repoOfSpec(value);
  return repo || GH_REPO_UNREADABLE;
}

/**
 * Round 14: gh under a GH_REPO the guard cannot read. A repository the command names itself (--repo, a pull request URL,
 * an explicit API path) is checked as always and may refuse. Whether an edit would reach the unnamed repository is then
 * checked against a configured one: if it would change or might change a description there, the edit is allowed and
 * recorded as unverified (the readback still reads it), never refused, since the repository is not known.
 */
function checkGhUnknownRepo(args: readonly string[], state: ScanState, env: ScanEnv): void {
  checkGh(args, { ...state, remote: null }, env);
  const fallback = PR_DESCRIPTION_FALLBACK_REPOS[0] as string;
  const probe: ScanEnv = { ...env, unverified: null, titleOnly: null };
  let prNumber: number | undefined;
  let would = false;
  try { checkGh(args, { ...state, remote: fallback }, probe); } catch (err) {
    if (!(err instanceof Refuse)) throw err;
    would = true; prNumber = err.prNumber;
  }
  if (!would && probe.unverified) { would = true; prNumber = probe.unverified.prNumber; }
  if (would) noteUnverified(env, 'the command sets GH_REPO to a value the guard cannot read, so the repository is unknown; the edit is allowed and recorded.', fallback, prNumber);
}

/** The GH_REPO a command's own assignments set: leading `GH_REPO=... cmd`, or inside `env [-flags] GH_REPO=... cmd`. */
function inlineGhRepo(input: readonly string[]): string | undefined {
  let found: string | undefined;
  let inEnv = false;
  let skip = false;
  for (const w of input) {
    if (skip) { skip = false; continue; }
    if (ASSIGNMENT.test(w)) { const r = ghRepoOf(w); if (r !== undefined) found = r; continue; }
    if (!inEnv && baseName(w) === 'env') { inEnv = true; continue; }
    // env's own options; one that takes a value (-u NAME, -C DIR, -S STRING) consumes the next word too.
    if (inEnv && w.startsWith('-')) { if ((VALUE_FLAGS.env ?? []).includes(w)) skip = true; continue; }
    break;
  }
  return found;
}

function checkCommand(input: readonly string[], depth: number, state: ScanState, env: ScanEnv): void {
  const argv = stripPrefixes(input);
  if (!argv.length) {
    // Round 14: a bare assignment. An already exported GH_REPO takes the new value; otherwise it waits for an export.
    for (const w of input) {
      const r = ghRepoOf(w);
      if (r === undefined) continue;
      if (state.ghRepo !== undefined) state.ghRepo = r; else state.ghRepoAssigned = r;
    }
    return;
  }
  const name = baseName(argv[0] as string);
  const args = argv.slice(1);
  // Round 11: GH_REPO set on this command (inline or through env), else exported earlier, wins over the checkout's
  // remote for gh, exactly as gh resolves it. A nested shell inherits it.
  const inline = inlineGhRepo(input);
  // Round 14: an assigned but unexported GH_REPO that differs from the checkout's remote leaves the repository unknown.
  const assigned = state.ghRepoAssigned !== undefined && state.ghRepoAssigned !== state.remote ? GH_REPO_UNREADABLE : undefined;
  const ghRepo = inline ?? state.ghRepo ?? assigned;
  const inner = (): ScanState => ({ ...state, ...(ghRepo !== undefined ? { ghRepo } : {}) });
  if (name === 'export' || name === 'declare' || name === 'typeset') {
    for (const a of args) {
      // Round 14: `export GH_REPO` (bare) exports a value assigned earlier in this command.
      if (a === 'GH_REPO') {
        if (state.ghRepoAssigned !== undefined) { state.ghRepo = state.ghRepoAssigned; delete state.ghRepoAssigned; }
        continue;
      }
      if (!a.startsWith('GH_REPO=')) continue;
      // A value this guard cannot read is GH_REPO_UNREADABLE: the repository gh uses is unknown (round 14).
      const r = ghRepoOf(a);
      if (r !== undefined) { state.ghRepo = r; delete state.ghRepoAssigned; }
    }
  } else if (name === 'unset') {
    if (args.includes('GH_REPO')) { delete state.ghRepo; delete state.ghRepoAssigned; }
  } else if (name === 'cd') {
    followCd(args, state, env);
  } else if (SHELLS.includes(name)) {
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i] as string;
      if (a.startsWith('-') && !a.startsWith('--') && a.slice(1).includes('c') && i + 1 < args.length) {
        scan(args[i + 1] as string, depth + 1, inner(), env);
        break;
      }
    }
    const at = args.indexOf('<<<');
    if (at >= 0 && at + 1 < args.length) scan(args[at + 1] as string, depth + 1, inner(), env);
  } else if (name === 'eval') {
    scan(args.join(' '), depth + 1, inner(), env);
  } else if (name === 'gh') {
    if (ghRepo === GH_REPO_UNREADABLE) checkGhUnknownRepo(args, state, env);
    else checkGh(args, ghRepo !== undefined ? { ...state, remote: ghRepo } : state, env);
  } else if (name === 'curl') {
    checkCurl(args, state, env);
  }
}

function scan(source: string, depth: number, start: ScanState, env: ScanEnv): void {
  if (depth > 8) {
    // Too deep to read does not show a description edit: allowed and recorded, never refused.
    noteUnverified(env, 'the command nests shells too deeply to read, so it is allowed and recorded.', start.remote && env.configured.has(start.remote) ? start.remote : (PR_DESCRIPTION_FALLBACK_REPOS[0] as string));
    return;
  }
  const state: ScanState = { ...start };
  const { code, run } = splitHeredocs(source);
  for (const inner of [...commandSubstitutions(code), ...run]) scan(inner, depth + 1, { ...state }, env);
  const parts = shellWords(code);
  let command: string[] = [];
  let i = 0;
  while (i < parts.length) {
    const part = parts[i] as string;
    if (SEPARATORS.has(part)) {
      checkCommand(command, depth, state, env);
      command = [];
    } else if (part && [...part].every((c) => '<>&|'.includes(c)) && part !== '<<<') {
      // Redirection: the next word is a file name or heredoc marker, not an argument.
      i += 1;
    } else {
      command.push(part);
    }
    i += 1;
  }
  checkCommand(command, depth, state, env);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
