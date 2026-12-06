/**
 * Pull request description guard (CMT-2708, docs/specs/pr-description-route.md section 5).
 *
 * Governed by: Signal vs. Authority; Verify the State, Not Its Symbol.
 *
 * Shared by every writer of dangerous-command-guard.sh: new agents (init.ts), updated
 * agents (PostUpdateMigrator, always overwritten) and the setup template
 * (src/templates/hooks/dangerous-command-guard.sh, which carries this text byte for byte;
 * a parity test keeps the three in step).
 *
 * A deterministic chokepoint, not a sandbox: it refuses a shell command whose own words
 * replace a pull request description, and names the GitHub connector route. It never
 * judges content. Stated gaps live in the spec: GraphQL read from a file or --input,
 * commands inside wrapper scripts, and Python or Node fetch calls.
 *
 * Switched by github.prDescriptionGuard.enabled (exactly true; off otherwise), and when on it
 * holds at every safety level. It must not contain a backtick or a dollar-brace,
 * because init.ts and the migrator interpolate it into a template literal.
 */
export const PR_DESCRIPTION_GUARD = String.raw`# Pull request descriptions change only through the GitHub connector (CMT-2708).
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
`;
