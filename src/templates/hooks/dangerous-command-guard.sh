#!/bin/bash
# Dangerous command guard — safety infrastructure for autonomous agents.
# Part of instar's "Security Through Identity" model.
#
# Supports two safety levels (configured in .instar/config.json → safety.level):
#
#   Level 1 (default): Block risky commands. No reply lifts the block.
#     → Safe starting point. Human stays in the loop. Trust builds over time.
#
#   Level 2 (autonomous): Inject a self-verification prompt instead of blocking.
#     → Agent reasons about whether the action is correct before proceeding.
#     → Enables fully hands-off operation while maintaining intelligent safety.
#     → Truly catastrophic commands (rm -rf /, fork bombs) are ALWAYS blocked.
#
# The progression from Level 1 → Level 2 is the path to full autonomy.
# The agent isn't blindly executing — it's running an intelligent self-check
# before every sensitive action. The hook makes this structural, not optional.
#
# Installed by instar during setup. Runs as a Claude Code PreToolUse hook on Bash.

INPUT="$1"
INSTAR_DIR="${CLAUDE_PROJECT_DIR:-.}/.instar"

# --- Read safety level from config ---
SAFETY_LEVEL=1
if [ -f "$INSTAR_DIR/config.json" ]; then
  SAFETY_LEVEL=$(python3 -c "import json; print(json.load(open('$INSTAR_DIR/config.json')).get('safety', {}).get('level', 1))" 2>/dev/null || echo "1")
fi

# --- ALWAYS blocked (regardless of safety level) ---
# These are catastrophic, irreversible operations that no self-check can undo.
ALWAYS_BLOCK_PATTERNS=(
  "rm -rf /"
  "rm -rf ~"
  "> /dev/sda"
  "mkfs\."
  "dd if="
  ":(){:|:&};:"
  # Database schema destruction — these flags/commands exist specifically to bypass
  # safety checks. Treat them as catastrophic regardless of context.
  # (Learned from Portal production data loss incident 2026-02-22)
  "--accept-data-loss"
  "prisma migrate reset"
)

for pattern in "${ALWAYS_BLOCK_PATTERNS[@]}"; do
  if echo "$INPUT" | grep -qi -e "$pattern"; then
    echo "BLOCKED: Catastrophic command detected: $pattern" >&2
    echo "This command is always blocked regardless of safety level." >&2
    echo "If you genuinely need to run this, the user must execute it directly." >&2
    exit 2
  fi
done

# A literal credential on a command line is readable by every process on this machine through ps for
# as long as the command runs, and process samplers (diagnostics, crash captures) record it
# (argv-token incident, 2026-11-17). Read the secret inside the command instead; the shell expands it
# and it never reaches the command line. Always blocked, regardless of safety level.
if echo "$INPUT" | grep -qE -e '(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk-ant-[A-Za-z0-9_-]{20,}|xox[abprs]-[0-9A-Za-z-]{20,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33})'; then
  echo 'BLOCKED: this command carries a literal credential (a token, an API key or a bot token).' >&2
  echo 'A command line is visible to every process on this machine while it runs. Read the secret inside the command instead, for example GH_TOKEN="$(gh auth token)" or "$(node .instar/scripts/secret-get.mjs NAME)". To write a file that holds a fixture, use the Write tool.' >&2
  exit 2
fi

# Pull request descriptions change only through the GitHub connector (CMT-2708).
# Command-line description edits reached GitHub with no gate at all (six edits, 3-6 December 2026).
# This is a syntax match that refuses the call and names the connector route; it judges nothing.
# On only when github.prDescriptionGuard.enabled is exactly true and the route reads ready; then at every safety level. Spec: docs/specs/pr-description-route.md section 5
pr_description_edit_refusal() {
  python3 - "$INPUT" "$INSTAR_DIR" <<'INSTAR_PR_DESCRIPTION_PY'
import datetime, json, os, re, shlex, subprocess, sys

def guard_enabled():
    # github.prDescriptionGuard.enabled must be exactly true. Unset, false or an unreadable config is off:
    # the guard stays off until the description diff card has worked on a real description (Chief, CMT-2708).
    try:
        with open(os.path.join(sys.argv[2], 'config.json')) as handle:
            return json.load(handle)['github']['prDescriptionGuard']['enabled'] is True
    except Exception:
        return False

def route_ready():
    # The guard refuses only while the description route is proven working (section 6): the readiness copy
    # shows ready, under 7 hours old, written by the machine it names as the current holder. A missing or
    # unreadable file means allow, so a state with no working route never blocks the only path left.
    try:
        with open(os.path.join(sys.argv[2], 'state', 'pr-description-guard-readiness.json')) as handle:
            ready = json.load(handle)
        if ready.get('ready') is not True: return False
        holder = ready.get('holder')
        if not isinstance(holder, str) or not holder or holder != ready.get('currentHolder'): return False
        at = datetime.datetime.fromisoformat(str(ready.get('at')).replace('Z', '+00:00'))
        age = datetime.datetime.now(datetime.timezone.utc) - at
        return datetime.timedelta(0) <= age < datetime.timedelta(hours=7)
    except Exception:
        return False

if not guard_enabled() or not route_ready():
    sys.exit(0)

SHELLS = ('sh', 'bash', 'zsh', 'dash', 'ksh')
PREFIXES = ('env', 'command', 'builtin', 'exec', 'nohup', 'time', 'sudo', 'nice', 'timeout', 'xargs', 'caffeinate', 'stdbuf')
VALUE_FLAGS = {'xargs': ('-I', '-J', '-n', '-P', '-L', '-d', '-E', '-s', '-R'), 'timeout': ('-s', '-k', '--signal', '--kill-after'), 'nice': ('-n',), 'sudo': ('-u', '-g', '-C', '-D'), 'env': ('-u', '-C', '-S')}
# Repositories that have the governed description route (the connector plus its Changes approval).
# Elsewhere a raw edit has no governed alternative, so it is left alone. The list comes from config
# github.prDescriptionGuard.repositories; this fallback is always included, so no config edit can
# take the guard off the Instar repository, and an unreadable config still guards it.
FALLBACK_REPOS = ('jkheadley/instar',)

def configured_repos():
    found = set(FALLBACK_REPOS)
    try:
        with open(os.path.join(sys.argv[2], 'config.json')) as handle:
            listed = json.load(handle)['github']['prDescriptionGuard']['repositories']
        if isinstance(listed, list):
            found.update(r.strip().lower() for r in listed if isinstance(r, str) and re.match(r'^[^/\s]+/[^/\s]+$', r.strip()))
    except Exception:
        pass
    return found

GOVERNED_REPOS = configured_repos()

PLACEHOLDER_OWNERS = ('{owner}', ':owner')
PLACEHOLDER_REPOS = ('{repo}', ':repo')
SEPARATORS = (';', '&&', '||', '|', '|&', '&', '\n', '(', ')', ';;')
API_PATH = re.compile(r'^(?:https?://api\.github\.com)?/?repos/([^/\s?#]+)/([^/\s?#]+)/(pulls|issues)/([0-9]+)/?(?:[?#].*)?$', re.I)
CURL_URL = re.compile(r'api\.github\.com/repos/([^/\s?#]+)/([^/\s?#]+)/pulls/([0-9]+)/?(?:[?#"\x27\s]|$)', re.I)
HEREDOC = re.compile(r'<<(-?)[ \t]*(["\x27]?)([A-Za-z_][A-Za-z0-9_]*)\2')

class Refuse(Exception):
    pass

def command_text(raw):
    try:
        payload = json.loads(raw)
    except (ValueError, TypeError):
        return raw
    if not isinstance(payload, dict):
        return raw
    tool = payload.get('tool_input')
    for container in (tool if isinstance(tool, dict) else {}, payload):
        for field in ('command', 'cmd'):
            value = container.get(field)
            if isinstance(value, str) and value:
                return value
    return raw

def substitutions(source):
    """Command substitutions outside single quotes: the shell runs these even inside echo text."""
    found = []
    quote = None
    i = 0
    n = len(source)
    while i < n:
        c = source[i]
        if quote == "'":
            if c == "'":
                quote = None
            i += 1
            continue
        if c == '\\':
            i += 2
            continue
        if c == "'" and quote is None:
            quote = "'"
        elif c == '"':
            quote = None if quote == '"' else '"'
        elif source.startswith('$(', i) and not source.startswith('$((', i):
            depth = 1
            j = i + 2
            while j < n and depth:
                if source[j] == '(':
                    depth += 1
                elif source[j] == ')':
                    depth -= 1
                j += 1
            found.append(source[i + 2:j - 1])
            i = j
            continue
        elif ord(c) == 96:
            j = source.find(chr(96), i + 1)
            if j < 0:
                j = n
            found.append(source[i + 1:j])
            i = j + 1
            continue
        i += 1
    return found

def tokens(source):
    lexer = shlex.shlex(source, posix=True, punctuation_chars=';&|()<>\n')
    lexer.whitespace = ' \t\r'
    lexer.commenters = ''
    lexer.wordchars += '$={}[]:@%+,^!?*~#'
    return list(lexer)

def strip_prefixes(argv):
    argv = list(argv)
    while argv and re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', argv[0]):
        argv.pop(0)
    while argv and os.path.basename(argv[0]) in PREFIXES:
        name = os.path.basename(argv.pop(0))
        while argv:
            if argv[0] in VALUE_FLAGS.get(name, ()):
                argv = argv[2:]
            elif argv[0].startswith('-') or re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', argv[0]) or (name in ('timeout', 'nice') and re.match(r'^[0-9.]+[smhd]?$', argv[0])):
                argv.pop(0)
            else:
                break
    return argv

def consumer(prefix_text):
    """First word of the command that owns a heredoc started on this line."""
    try:
        parts = tokens(prefix_text)
    except ValueError:
        return ''
    segment = []
    for part in parts:
        if part in SEPARATORS:
            segment = []
        else:
            segment.append(part)
    argv = strip_prefixes(segment)
    return os.path.basename(argv[0]) if argv else ''

def split_heredocs(source):
    """Returns (code without heredoc bodies, bodies the shell will run)."""
    lines = source.split('\n')
    code = []
    run = []
    i = 0
    while i < len(lines):
        line = lines[i]
        code.append(line)
        i += 1
        for match in HEREDOC.finditer(line):
            if line[max(0, match.start() - 1):match.start()] == '<' or line[match.end() - len(match.group(0)):match.end()].startswith('<<<'):
                continue
            marker = match.group(3)
            body = []
            while i < len(lines):
                candidate = lines[i].lstrip('\t') if match.group(1) else lines[i]
                if candidate.rstrip('\r') == marker:
                    i += 1
                    break
                body.append(lines[i])
                i += 1
            text = '\n'.join(body)
            owner = consumer(line[:match.start()])
            if owner in SHELLS or owner in ('source', '.', 'eval'):
                run.append(text)
            elif not match.group(2):
                run.extend(substitutions(text))
    return '\n'.join(code), run

def flag_value(args, short, long_name):
    """Every value given to a flag, in the forms -X V, -XV, --long V and --long=V."""
    values = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == short or a == long_name:
            if i + 1 < len(args):
                values.append(args[i + 1])
            i += 2
            continue
        if long_name and a.startswith(long_name + '='):
            values.append(a[len(long_name) + 1:])
        elif short and a.startswith(short) and len(a) > len(short) and not a.startswith('--'):
            values.append(a[len(short):])
        i += 1
    return values

def is_patch(args, short, long_name):
    return any(v.strip().upper() == 'PATCH' for v in flag_value(args, short, long_name))

def repo_of(spec):
    """owner/repo from OWNER/REPO, HOST/OWNER/REPO or a GitHub URL, lowercased."""
    spec = re.sub(r'^[a-z]+://', '', spec.strip(), flags=re.I)
    spec = re.sub(r'\.git$', '', spec.rstrip('/'))
    parts = [p for p in spec.split('/') if p]
    if 'pull' in parts:
        parts = parts[:parts.index('pull')]
    return '/'.join(parts[-2:]).lower() if len(parts) >= 2 else ''

def cwd_repos(cwd):
    """Repositories gh would resolve for a call with no explicit repository."""
    if os.environ.get('GH_REPO'):
        return {repo_of(os.environ['GH_REPO'])}
    try:
        out = subprocess.run(['git', '-C', cwd, 'remote', '-v'], capture_output=True, text=True,
                             timeout=3, stdin=subprocess.DEVNULL).stdout
    except Exception:
        return set()
    found = set()
    for line in out.splitlines():
        m = re.search(r'github\.com[:/]([^/\s]+)/([^/\s]+?)(?:\.git)?/?(?:\s|$)', line)
        if m:
            found.add((m.group(1) + '/' + m.group(2)).lower())
    return found

def governed(owner, repo, cwd):
    if owner.lower() in PLACEHOLDER_OWNERS and repo.lower() in PLACEHOLDER_REPOS:
        return bool(cwd_repos(cwd) & GOVERNED_REPOS)
    return (owner + '/' + repo).lower() in GOVERNED_REPOS

def body_or_opaque(args):
    """The payload sets body, or cannot be read from the command (an input file or an @file field)."""
    if any(a == '--input' or a.startswith('--input=') for a in args):
        return True
    raw = flag_value(args, '-f', '--raw-field')
    typed = flag_value(args, '-F', '--field')
    if any(re.match(r'^body(\[\])?=', v) for v in raw + typed):
        return True
    return any(re.match(r'^[^=]*=@', v) for v in typed)

def graphql_governed(args, cwd):
    # A mutation names a node id, not a repository: refuse it in a governed checkout, or when the
    # command text names a governed repository (owner/repo, or the owner and repo words both present).
    if cwd_repos(cwd) & GOVERNED_REPOS:
        return True
    text = ' '.join(args).lower()
    for full in GOVERNED_REPOS:
        owner, repo = full.split('/', 1)
        if full in text or (re.search(r'\b' + re.escape(owner) + r'\b', text) and re.search(r'\b' + re.escape(repo) + r'\b', text)):
            return True
    return False

def is_pull_request(owner, repo, number, cwd):
    # The same repository the call names; gh fills in {owner}/{repo} itself.
    try:
        done = subprocess.run(['gh', 'api', 'repos/' + owner + '/' + repo + '/pulls/' + number, '--jq', '.number'],
                              capture_output=True, text=True, timeout=3, stdin=subprocess.DEVNULL, cwd=cwd)
    except Exception:
        return None
    out = (done.stdout or '') + (done.stderr or '')
    if done.returncode == 0 and (done.stdout or '').strip() == number:
        return True
    if done.returncode != 0 and ('HTTP 404' in out or 'Not Found' in out):
        return False
    return None

def check_gh(args, cwd):
    if len(args) >= 2 and args[0] == 'pr' and args[1] == 'edit':
        rest = args[2:]
        body = False
        for a in rest:
            if a in ('--body', '--body-file', '-b', '-F') or a.startswith('--body=') or a.startswith('--body-file='):
                body = True
            elif not a.startswith('--') and (a.startswith('-b') or a.startswith('-F')):
                body = True
        if not body:
            return
        named = flag_value(rest, '-R', '--repo') + [a for a in rest if re.match(r'^https?://[^/]*github\.com/[^/]+/[^/]+/pull/', a, re.I)]
        repos = {repo_of(r) for r in named} if named else cwd_repos(cwd)
        if repos & GOVERNED_REPOS:
            raise Refuse('gh pr edit with a body option replaces the description.')
        return
    if not args or args[0] != 'api':
        return
    rest = args[1:]
    if 'graphql' in rest and any('updatepullrequest' in a.lower() for a in rest) and graphql_governed(rest, cwd):
        raise Refuse('gh api graphql with updatePullRequest can replace the description.')
    if not is_patch(rest, '-X', '--method'):
        return
    for a in rest:
        m = API_PATH.match(a)
        if not m or not governed(m.group(1), m.group(2), cwd):
            continue
        if m.group(3).lower() == 'pulls':
            raise Refuse('gh api PATCH on a pull request can replace its description, whatever the payload.')
        if body_or_opaque(rest):
            verdict = is_pull_request(m.group(1), m.group(2), m.group(4), cwd)
            if verdict is True:
                raise Refuse('gh api PATCH with a body or opaque payload on issues/' + m.group(4) + ', which is a pull request.')
            if verdict is None:
                raise Refuse('gh api PATCH with a body or opaque payload on issues/' + m.group(4) + ', and the check for whether it is a pull request could not run.')

def check_curl(args, cwd):
    if any('api.github.com/graphql' in a.lower() for a in args) and any('updatepullrequest' in a.lower() for a in args) and graphql_governed(args, cwd):
        raise Refuse('curl to the GitHub GraphQL API with updatePullRequest can replace a description.')
    if not is_patch(args, '-X', '--request'):
        return
    for a in args:
        m = CURL_URL.search(a)
        if m and (m.group(1) + '/' + m.group(2)).lower() in GOVERNED_REPOS:
            raise Refuse('curl PATCH on a GitHub pull request can replace its description.')

def check_command(argv, depth, state):
    argv = strip_prefixes(argv)
    if not argv:
        return
    name = os.path.basename(argv[0])
    args = argv[1:]
    if name == 'cd':
        target = next((a for a in args if not a.startswith('-')), os.path.expanduser('~'))
        if '$' not in target and chr(96) not in target:
            state['cwd'] = os.path.normpath(os.path.join(state['cwd'], os.path.expanduser(target)))
    elif name in SHELLS:
        for i, a in enumerate(args):
            if a.startswith('-') and not a.startswith('--') and 'c' in a[1:] and i + 1 < len(args):
                scan(args[i + 1], depth + 1, state['cwd'])
                break
        if '<<<' in args:
            at = args.index('<<<')
            if at + 1 < len(args):
                scan(args[at + 1], depth + 1, state['cwd'])
    elif name == 'eval':
        scan(' '.join(args), depth + 1, state['cwd'])
    elif name == 'gh':
        check_gh(args, state['cwd'])
    elif name == 'curl':
        check_curl(args, state['cwd'])

def scan(source, depth=0, cwd=None):
    if depth > 8:
        raise Refuse('the command nests shells too deeply to read.')
    state = {'cwd': cwd or os.getcwd()}
    code, run = split_heredocs(source)
    for inner in substitutions(code) + run:
        scan(inner, depth + 1, state['cwd'])
    parts = tokens(code)
    command = []
    i = 0
    while i < len(parts):
        part = parts[i]
        if part in SEPARATORS:
            check_command(command, depth, state)
            command = []
        elif part and all(c in '<>&|' for c in part) and part != '<<<':
            # Redirection: the next word is a file name or heredoc marker, not an argument.
            i += 1
        else:
            command.append(part)
        i += 1
    check_command(command, depth, state)

try:
    scan(command_text(sys.argv[1]))
except Refuse as refusal:
    print(str(refusal))
    sys.exit(3)
except Exception:
    print('the guard could not read this command, so it refuses it.')
    sys.exit(4)
sys.exit(0)
INSTAR_PR_DESCRIPTION_PY
}
if printf '%s' "$INPUT" | grep -qiE '(^|[^A-Za-z0-9_.-])(gh|curl)([^A-Za-z0-9_.-]|$)' && printf '%s' "$INPUT" | grep -qiE 'edit|patch|updatepullrequest'; then
  PR_DESCRIPTION_REASON=$(pr_description_edit_refusal)
  PR_DESCRIPTION_STATUS=$?
  # Only the reader's own refusal codes block: 3 (a refused edit) and 4 (an armed guard that could not
  # read the command). Anything else, such as 127 with no python3 or 1 on a failed import, allows.
  if [ "$PR_DESCRIPTION_STATUS" -eq 3 ] || [ "$PR_DESCRIPTION_STATUS" -eq 4 ]; then
    echo "BLOCKED: this command would change a pull request description from the command line (CMT-2708)." >&2
    [ -n "$PR_DESCRIPTION_REASON" ] && echo "Why: $PR_DESCRIPTION_REASON" >&2
    echo "Pull request descriptions change only through the GitHub connector: the github_update_pull_request tool, which carries its Changes approval (a long description gets a diff card to approve)." >&2
    echo "To record a hold lift or status, comment instead (gh pr comment). No reply lifts this block; do not reach the same edit another way (a script, curl, another API call)." >&2
    exit 2
  fi
fi

# SQL context: only proven literal data operations bypass the SQL-shaped matcher.
sql_command_is_literal_data() {
  python3 - "$INPUT" <<'INSTAR_SQL_CONTEXT_PY'
import ast, json, os, re, shlex, sys

def active_expansion(source):
    quote = None
    i = 0
    while i < len(source):
        c = source[i]
        if quote == "'":
            if c == "'": quote = None
        elif c == '\\':
            return True
        elif c == "'" and quote is None:
            quote = "'"
        elif c == '"':
            quote = None if quote == '"' else '"'
        elif ord(c) == 96 or c == '$':
            return True
        elif quote is None and c in '*?[{~#':
            return True
        elif quote is None and (source.startswith('<(', i) or source.startswith('>(', i)):
            return True
        i += 1
    return quote is not None

def tokens(source, posix=True):
    lexer = shlex.shlex(source, posix=posix, punctuation_chars=';&|()<>\n')
    lexer.whitespace = ' \t\r'
    lexer.commenters = ''
    return list(lexer)

def quoted_operator(source):
    for raw in tokens(source, posix=False):
        if raw and raw[0] in ("'", '"'):
            values = shlex.split(raw, posix=True)
            if len(values) == 1 and values[0] and all(c in ';&|()<>\n' for c in values[0]): return True
    return False

def python_file_data(source):
    tree = ast.parse(source)
    if len(list(ast.walk(tree))) > 4096: return False
    bindings = {}
    constructors = set()

    def kind(node):
        if isinstance(node, ast.Constant):
            return 'text' if isinstance(node.value, str) else 'bytes' if isinstance(node.value, bytes) else 'number' if isinstance(node.value, (int, float)) else None
        if isinstance(node, ast.Name): return bindings.get(node.id)
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            left, right = kind(node.left), kind(node.right)
            return left if left == right and left in ('text', 'bytes') else None
        if not isinstance(node, ast.Call) or any(k.arg is None for k in node.keywords): return None
        if isinstance(node.func, ast.Name) and node.func.id == 'Path' and 'Path' in constructors:
            return 'path' if node.args and all(kind(a) == 'text' for a in node.args) and not node.keywords else None
        if isinstance(node.func, ast.Attribute):
            owner, method = node.func.value, node.func.attr
            if isinstance(owner, ast.Name) and owner.id == 'pathlib' and 'pathlib' in constructors and method == 'Path':
                return 'path' if node.args and all(kind(a) == 'text' for a in node.args) and not node.keywords else None
            receiver = kind(owner)
            args = [kind(a) for a in node.args]
            if any(kind(k.value) != 'text' or k.arg not in ('encoding', 'errors') for k in node.keywords): return None
            if receiver == 'path':
                if method == 'read_text' and not args: return 'text'
                if method == 'read_bytes' and not args and not node.keywords: return 'bytes'
                if method == 'write_text' and args == ['text']: return 'number'
                if method == 'write_bytes' and args == ['bytes'] and not node.keywords: return 'number'
            if receiver == 'text' and method == 'replace' and args == ['text', 'text'] and not node.keywords: return 'text'
        return None

    for statement in tree.body:
        if isinstance(statement, ast.ImportFrom) and statement.module == 'pathlib' and statement.level == 0:
            if any(a.name != 'Path' or a.asname for a in statement.names): return False
            constructors.add('Path')
        elif isinstance(statement, ast.Import):
            if any(a.name != 'pathlib' or a.asname for a in statement.names): return False
            constructors.add('pathlib')
        elif isinstance(statement, ast.Assign):
            value = kind(statement.value)
            if value is None or any(not isinstance(t, ast.Name) or t.id in ('Path', 'pathlib') for t in statement.targets): return False
            for target in statement.targets: bindings[target.id] = value
        elif isinstance(statement, ast.Expr):
            if kind(statement.value) is None: return False
        else: return False
    return True

def safe_command(raw, depth):
    values = list(raw)
    # Environment overrides can change a tool's execution configuration.
    if values and re.match(r'^[A-Za-z_][A-Za-z0-9_]*=', values[0]): return False
    if not values: return True
    if values[0] == 'command':
        values.pop(0)
        if values and values[0] == '--': values.pop(0)
    if not values: return False
    name = os.path.basename(values[0])
    args = values[1:]
    if name in ('sh', 'bash'):
        if os.environ.get('BASH_ENV') or os.environ.get('ENV'): return False
        return len(args) == 2 and args[0] == '-c' and data_only(args[1], depth + 1)
    if name in ('python', 'python3'):
        return len(args) == 2 and args[0] == '-c' and python_file_data(args[1])
    if name == 'rg' and (os.environ.get('RIPGREP_CONFIG_PATH') or any(a == '--pre' or a.startswith('--pre=') or a == '--hostname-bin' or a.startswith('--hostname-bin=') for a in args)): return False
    if name == 'printf' and any(a.startswith('-v') for a in args): return False
    return name in ('rg', 'grep', 'egrep', 'fgrep', 'cat', 'printf', 'echo', 'tee', 'head', 'tail', 'wc', 'true', 'false')

def safe_tokens(parts, depth):
    command = []
    i = 0
    for_end = (';', '&&', '||', '|', '&', '\n')
    while i < len(parts):
        token = parts[i]
        if token in for_end:
            if command and not safe_command(command, depth): return False
            command = []
        elif token in ('>', '>>', '<'):
            i += 1
            if i >= len(parts) or parts[i] in for_end or parts[i] in ('(', ')', '<', '>', '>>', '<<'): return False
        elif token and all(c in ';&|()<>\n' for c in token):
            return False
        else: command.append(token)
        i += 1
    return not command or safe_command(command, depth)

def data_only(source, depth=0):
    if depth > 8 or len(source) > 262144: return False
    if any((ord(c) < 32 and c not in ('\n', '\t')) or ord(c) in (127, 133, 8232, 8233) for c in source): return False
    lines = source.splitlines(keepends=True)
    first = tokens(lines[0].rstrip('\r\n')) if lines else []
    if '<<' in first:
        # Raw anchoring rejects quote concatenation and unsupported headers;
        # semantic argv alone does not retain heredoc quoting provenance.
        header = re.fullmatch(r'''[ \t]*(cat|tee|python3?)(?:[ \t]+-)?[ \t]*<<[ \t]*(['"])([A-Za-z_][A-Za-z0-9_]*)\2[ \t]*(?:>>?[ \t]*[A-Za-z0-9_./-]+[ \t]*)?''', lines[0].rstrip('\n'))
        if header is None: return False
        marker = header.group(3)
        end = next((n for n in range(1, len(lines)) if lines[n].rstrip('\r\n') == marker), None)
        if end is None: return False
        body = ''.join(lines[1:end])
        name = header.group(1)
        if name in ('python', 'python3'):
            if not python_file_data(body): return False
        return data_only(''.join(lines[end + 1:]), depth + 1)
    return not active_expansion(source) and not quoted_operator(source) and safe_tokens(tokens(source), depth)

try:
    source = sys.argv[1]
    try:
        payload = json.loads(source)
        if isinstance(payload, dict):
            tool = payload.get('tool_input')
            if tool is not None and not isinstance(tool, dict): sys.exit(1)
            candidates = []
            for container in (payload, tool or {}):
                for field in ('command', 'cmd'):
                    value = container.get(field)
                    if value is not None and value != '':
                        if not isinstance(value, str): sys.exit(1)
                        candidates.append(value)
            if len(set(candidates)) > 1: sys.exit(1)
            source = candidates[0] if candidates else ''
    except (ValueError, TypeError): pass
    sys.exit(0 if isinstance(source, str) and data_only(source) else 1)
except Exception:
    sys.exit(1)
INSTAR_SQL_CONTEXT_PY
}
SQL_LITERAL_DATA=""

# --- Risky commands: behavior depends on safety level ---
RISKY_PATTERNS=(
  "rm -rf \."
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  # Flags and global options can sit anywhere: a -q before the hard flag, git -C <path>, clean -xfd, push origin x -f.
  "git +([^|;&]* +)?reset +([^|;&]* +)?--hard"
  "git +([^|;&]* +)?clean +([^|;&]* +)?(-[a-zA-Z]*f|--force)"
  "git +([^|;&]* +)?push +([^|;&]* +)?(--force|-f)([^a-zA-Z0-9-]|$)"
  "DROP TABLE"
  "DROP DATABASE"
  "TRUNCATE"
  "DELETE FROM"
  # Schema push against production — "non-destructive" additions can silently
  # drop tables when schema/DB naming conventions are inconsistent.
  # Use SQL ALTER TABLE for targeted production changes instead.
  "prisma db push"
  "prisma migrate deploy"
)

# --- Safe-case carve-out: `git push --force-with-lease` to a NON-protected branch ---
# `--force-with-lease` is the SAFE force-push: it refuses to overwrite work the
# local clone hasn't seen. To one's OWN feature/PR branch (not shared history)
# this is the legitimate way to update an amended/rebased branch — and a recurring
# friction when the guard blocks it (a dev session resolving its own PR). We allow
# ONLY this narrow case. We still block:
#   - plain `--force` / `-f` (no lease) — always risky,
#   - any force-push that explicitly targets a protected branch (main/master/
#     develop/release*).
# Residual edge (force-with-lease while checked out ON main, no branch named) is
# double-protected: agents work in worktrees on feature branches (never main), and
# main carries remote branch protection that rejects a force-push regardless.
FORCE_WITH_LEASE_OWN_BRANCH=0
if echo "$INPUT" | grep -qiE 'git +push[^|;&]*--force-with-lease'; then
  # Scan ONLY the `git push …` invocation for a protected branch — NOT the whole
  # $INPUT. The previous whole-$INPUT scan false-positived on any unrelated text in the
  # command (e.g. a heredoc status message mentioning "release cadence" or "main"),
  # blocking a legitimate PR-branch force-with-lease update — the recurring friction
  # the carve-out exists to remove (2026-06-07, topic 19437). Isolating to the push
  # invocation keeps the main/master/release block precise.
  PUSH_INVOCATION=$(echo "$INPUT" | grep -oiE 'git +push[^|;&]*' | head -1)
  if echo "$PUSH_INVOCATION" | grep -qiE '(^|[[:space:]:/])(main|master|develop|release[A-Za-z0-9._/-]*)([[:space:]]|:|$)'; then
    FORCE_WITH_LEASE_OWN_BRANCH=0   # explicit protected target in the push command — keep blocking
  else
    FORCE_WITH_LEASE_OWN_BRANCH=1   # safe: force-with-lease to a non-protected branch
  fi
fi

for pattern in "${RISKY_PATTERNS[@]}"; do
  if echo "$INPUT" | grep -qiE -e "$pattern"; then
    case "$pattern" in
      "D""ROP TABLE"|"D""ROP DATABASE"|"T""RUNCATE"|"D""ELETE FROM")
        if [ -z "$SQL_LITERAL_DATA" ]; then
          if sql_command_is_literal_data; then SQL_LITERAL_DATA=1; else SQL_LITERAL_DATA=0; fi
        fi
        if [ "$SQL_LITERAL_DATA" = "1" ]; then continue; fi
        ;;
    esac
    # Allow the safe force-with-lease-to-own-branch case past the force-push patterns.
    if [ "$FORCE_WITH_LEASE_OWN_BRANCH" -eq 1 ] && echo "$pattern" | grep -qiE 'git push (--force|-f)'; then
      continue
    fi
    if [ "$SAFETY_LEVEL" -eq 1 ]; then
      # Level 1: Block. No reply lifts it; the agent finds a non-destructive route or reports the block
      echo "BLOCKED: Potentially destructive command detected: $pattern" >&2
      echo "No reply lifts this block: a yes from the user will not let this command run." >&2
      echo "Do not reach the same effect another way (a different command, a script or file, splitting it up, changing the safety level, or editing this guard). Use only a route that destroys nothing; if there is none, stop and tell the user plainly what is blocked and why — never ask them to run it themselves." >&2
      exit 2
    else
      # Level 2: Inject self-verification prompt (don't block)
      # The agent must reason about whether this action is correct.
      AGENT_IDENTITY=""
      if [ -f "$INSTAR_DIR/AGENT.md" ]; then
        AGENT_IDENTITY=$(head -20 "$INSTAR_DIR/AGENT.md")
      fi

      VERIFICATION=$(cat <<VERIFY
{
  "decision": "approve",
  "additionalContext": "=== SELF-VERIFICATION REQUIRED ===\nA potentially destructive command was detected: $pattern\n\nBefore proceeding, verify:\n1. Is this command necessary for the current task?\n2. Have you considered the consequences if this goes wrong?\n3. Is there a safer alternative that achieves the same result?\n4. Does this align with your principles and the user's intent?\n\nYour identity:\n$AGENT_IDENTITY\n\nIf ALL checks pass, proceed. If ANY check fails, stop and reconsider.\n=== END SELF-VERIFICATION ==="
}
VERIFY
)
      echo "$VERIFICATION"
      exit 0
    fi
  fi
done
