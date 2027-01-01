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
if [ -z "$INPUT" ]; then
  # Fail closed (gap-fix 2026-12-07): an event that cannot be read is refused. A named shell tool's tool_input must be an
  # object holding command or cmd as text. An event naming no tool may carry no tool_input or no command (nothing to check),
  # but a tool_input or command of the wrong type is refused. Other tools' events have no command to check;
  # Codex's apply_patch puts the text of a file edit in command, so it is named: that text is written, not run.
  DCG_EVENT="$(cat)"
  INPUT="$(printf '%s' "$DCG_EVENT" | python3 -c "import sys,json
try:
    d=json.load(sys.stdin)
except Exception:
    sys.exit(3)
if not isinstance(d,dict): sys.exit(3)
name=d.get('tool_name')
shell=name is not None and str(name).lower() in ('bash','exec_command','shell','local_shell','run_shell_command')
strict=shell or name is None
if 'tool_input' not in d: sys.exit(3 if shell else 0)
ti=d['tool_input']
if not isinstance(ti,dict): sys.exit(3 if strict else 0)
vals=[ti[k] for k in ('command','cmd') if k in ti]
if any(not isinstance(v,str) for v in vals): sys.exit(3 if strict else 0)
if len(set(vals))>1: sys.exit(3)
if name=='apply_patch': sys.exit(0)
if not vals and shell: sys.exit(3)
if vals: sys.stdout.write(vals[0])
sys.exit(0)" 2>/dev/null)"
  IN_RC=$?
  if [ "$IN_RC" -ne 0 ] && [ "$IN_RC" -ne 3 ]; then
    # python3 is missing or broken (127, or 9009 for the Windows store alias): read the event with node, which instar needs.
    INPUT="$(printf '%s' "$DCG_EVENT" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{let d;try{d=JSON.parse(s)}catch(e){process.exit(3)}
const isObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
if(!isObj(d))process.exit(3);
const n=d.tool_name;const shell=n!==undefined&&n!==null&&["bash","exec_command","shell","local_shell","run_shell_command"].includes(String(n).toLowerCase());const strict=shell||n===undefined||n===null;
if(!("tool_input" in d))process.exit(shell?3:0);
const ti=d.tool_input;if(!isObj(ti))process.exit(strict?3:0);
const vals=["command","cmd"].filter(k=>k in ti).map(k=>ti[k]);
if(vals.some(v=>typeof v!=="string"))process.exit(strict?3:0);
if(new Set(vals).size>1)process.exit(3);
if(n==="apply_patch")process.exit(0);
if(!vals.length&&shell)process.exit(3);
if(vals.length)process.stdout.write(vals[0])})' 2>/dev/null)"
    IN_RC=$?
  fi
  if [ "$IN_RC" -ne 0 ]; then
    if [ "$IN_RC" -eq 3 ]; then
      echo "BLOCKED: the guard could not read this command (the hook input was missing or malformed), so it cannot check it." >&2
    else
      echo "BLOCKED: the guard could not run python3 or node to read this command, so it cannot check it." >&2
    fi
    echo "Run the command again. If this repeats, the hook wiring is broken: that is the agent's own repair to make and report." >&2
    exit 2
  fi
fi
INSTAR_DIR="${CLAUDE_PROJECT_DIR:-.}/.instar"

# --- Read safety level from config ---
SAFETY_LEVEL=1
if [ -f "$INSTAR_DIR/config.json" ]; then
  SAFETY_LEVEL=$(python3 -c "import json; print(json.load(open('$INSTAR_DIR/config.json')).get('safety', {}).get('level', 1))" 2>/dev/null || echo "1")
fi
# Only an exact 2 means level 2; anything else (null, text, an unreadable config) is level 1, the stricter level.
case "$SAFETY_LEVEL" in 2) ;; *) SAFETY_LEVEL=1 ;; esac

# Refusal log: one line per refusal (time, session, call, rule, the command with credentials removed, at
# most 500 characters) in logs/dangerous-command-refusals.jsonl, so refusals can be counted and a false
# match checked afterwards. Recording only: it runs in a subshell, ignores every failure, and never
# changes the decision.
# The command reaches both Python steps on stdin from the printf builtin, never as an argument, so
# no process listing shows it (or a refused credential in it) before redaction.
IFS= read -r -d '' GUARD_LOG_PY <<'INSTAR_GUARD_LOG_PY' || true
import json, os, re, stat, sys, time
raw = sys.stdin.read()
rule, base = sys.argv[1], sys.argv[2]
passed = sys.argv[3:4] == ['passed']  # a command that went on although an older rule would have stopped it: form only
def merge_form(text):
    # Labels describe words present, including quoted examples. They do not prove execution.
    text = text[:65536].encode('utf-8')[:65536].decode('utf-8', 'ignore')
    verbs = 'pr run api issue release repo workflow'.split()
    actions = 'merge create view checks list diff comment edit close ready review'.split()
    names = ['gh-' + v + '-' + a for v in verbs for a in actions]
    pairs = set()
    for m in re.finditer(r'(?<![\w-])gh\s+([\w-]+)(?=\s+([\w-]+))', text, re.I | re.ASCII):
        pairs.add('gh-' + m[1].lower() + '-' + (m[2] or '').lower())
    labels = [name for name in names if name in pairs]
    for label, pattern in (
        ('gh-api', r'(?<![\w-])gh\s+api(?![\w-])'),
        ('merge-endpoint', r'/pulls/[^/\s]+/merge(?![\w-])'),
        ('merge-mutation', r'\b(?:mergePullRequest|(?:enable|disable)?PullRequestAutoMerge)\b'),
        ('git-merge', r'(?<![\w-])git\s+merge(?![\w-])'),
        ('merge-reading', r'(?<![\w-])git\s+merge-(?:tree|base)(?![\w-])'),
        ('merge-field', r'\b(?:mergeable|merged|mergedAt|mergeCommit)\b'),
        ('admin', r'(?<![\w-])--admin(?![\w-])'),
        ('auto', r'(?<![\w-])--auto(?![\w-])'),
        ('substitution', r'\$\(|\x60'),
        ('heredoc', r'<<'),
        ('pipe', r'(?<!\|)\|(?!\|)'),
        ('loop', r'\b(?:for|while|until)\b'),
        ('several-commands', r';|&&|\|\||\n'),
    ):
        if re.search(pattern, text, re.I | re.ASCII):
            labels.append(label)
    result = ''
    for label in labels:
        candidate = (result + ' ' + label).strip()
        if len(candidate) > 160:
            break
        result = candidate
    return result or 'none'

ids = {}
try:
    # Which call this was, so that a reader finds the command in the session's own transcript. Plain identifiers only.
    call = json.loads(raw)
    for key, name in (('tool', 'tool_use_id'), ('talk', 'session_id')):
        value = call.get(name)
        if isinstance(value, str) and re.fullmatch('[A-Za-z0-9_-]{1,100}', value):
            ids[key] = value
except Exception:
    pass  # Not an event: the row is written as before.

form = ''
if passed or rule.startswith('merge:'):
    original, raw = raw, ''
    try:
        form = merge_form(original)
    except Exception:
        pass  # Keep the old empty command even if the description fails.

try:
    command = raw
    try:
        event = json.loads(raw)
        if isinstance(event, dict):
            inner = event.get('tool_input', event)
            if isinstance(inner, dict) and isinstance(inner.get('command'), str):
                command = inner['command']
    except Exception:
        pass
    command = re.sub(r'(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk-ant-[A-Za-z0-9_-]{20,}|xox[abprs]-[0-9A-Za-z-]{20,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33})', '[REDACTED]', command)
    command = re.sub(r'://[^/\s:@]+:[^@\s]+@', '://[REDACTED]@', command)
    command = re.sub(r'(sk-proj-|sk_live_|sk_test_|AKIA|AIza|eyJ)[A-Za-z0-9_.-]{8,}', r'\1[REDACTED]', command)
    command = re.sub(r'-----BEGIN [^-]+-----.*?(-----END [^-]+-----|$)', '[REDACTED PEM]', command, flags=re.S)
    command = re.sub(r'(?i)((?:token|secret|password|passwd|pass|pwd|api[_-]?key|apikey|auth|key|credential|cookie)[A-Za-z_]*["' + chr(39) + r']?\s*[=:]\s*["' + chr(39) + r']?|(?:--(?:password|token|secret|api-key|auth)|-p|-u)[ =]|authorization:\s*(?:basic|bearer)\s+|bearer\s+)("[^"]*"|' + chr(39) + r'[^' + chr(39) + r']*' + chr(39) + r'|\S+)', lambda m: m.group(1) + '[REDACTED]', command)
    row = {'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'session': os.environ.get('INSTAR_SESSION_NAME', ''),
           'rule': rule, 'command': command[:500]}
    row.update(ids)
    if form:
        row['form'] = form
    if passed:
        del row['command']
    folder = os.path.join(base, 'logs')
    os.makedirs(folder, mode=0o700, exist_ok=True)
    target = os.path.join(folder, 'dangerous-command-passes.jsonl' if passed else 'dangerous-command-refusals.jsonl')
    # No symlink is followed; the open never waits (O_NONBLOCK: a FIFO with no reader fails at once
    # instead of hanging the refusal); only a regular file is written; an existing file made with a
    # wider mode is narrowed to owner-only before anything is appended.
    fd = os.open(target, os.O_WRONLY | os.O_APPEND | os.O_CREAT | os.O_NONBLOCK | getattr(os, 'O_NOFOLLOW', 0), 0o600)
    info = os.fstat(fd)
    if not stat.S_ISREG(info.st_mode) or info.st_size > 5 * 1024 * 1024:
        os.close(fd)
        sys.exit(0)   # not a plain file, or capped at 5 MB: refusals past the cap are not recorded
    if stat.S_IMODE(info.st_mode) != 0o600:
        os.fchmod(fd, 0o600)
    with os.fdopen(fd, 'a') as out:
        out.write(json.dumps(row) + '\n')
except BaseException:
    pass
INSTAR_GUARD_LOG_PY

guard_log_refusal() {
  ( printf '%s' "$INPUT" | python3 -c "$GUARD_LOG_PY" "$1" "$INSTAR_DIR" ) >/dev/null 2>&1 || true
}

# One line per command that goes on although an older rule would have stopped it: time, session, call, rule and form, never the
# command. A wrong yes can be found with it.
guard_log_pass() {
  ( printf '%s' "$INPUT" | python3 -c "$GUARD_LOG_PY" "$1" "$INSTAR_DIR" passed ) >/dev/null 2>&1 || true
}

# Anchor check: a pattern counts only where a command would really run it. Text inside a commit
# message, a heredoc body, an echo or printf string, a search pattern or a request body is data.
# Exit 0 = the pattern is only in data. Exit 3 = a real command, or a shape that cannot be read
# (the matched rule is printed). Any other exit = no verdict. Callers keep the refusal on anything
# but 0, so a broken classifier never lets a command through.
IFS= read -r -d '' GUARD_ANCHOR_PY <<'INSTAR_GUARD_ANCHOR_PY' || true
import json, os, posixpath, re, sys

UNKNOWN = chr(0)
TICK = chr(96)
BACK = chr(92)
ROOT_RULE = 'rm -rf /'
HOME_RULE = 'rm -rf ~'
HERE_RULE = 'rm -rf ' + BACK + '.'
DD_RULE = 'dd if='
DEVICE_RULE = '> /dev/sda'
MKFS_RULE = 'mkfs' + BACK + '.'
BOMB_RULE = ':(){:|:&};:'
RM_RULES = {ROOT_RULE: 'root', HOME_RULE: 'home', HERE_RULE: 'here'}

# Programs that run what they read on standard input as shell text.
SHELL_SINKS = {'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'ssh', 'sudo', 'su', 'doas',
               'xargs', 'parallel', 'env', 'nohup', 'exec', 'command', 'time', 'docker', 'podman',
               'kubectl', 'nice', 'timeout', 'gtimeout', 'at', 'batch', 'crontab', 'source', 'eval',
               'tmux', 'screen', 'script', 'watch'}
# Programs that run what they read in another language: their input keeps the old plain match.
OTHER_SINKS = {'perl', 'ruby', 'node', 'deno', 'bun', 'php', 'osascript', 'awk', 'make'}
LEADERS = {'if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{'}
SEARCHERS = {'grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'pgrep'}
MESSAGE_SUBS = {'commit', 'tag', 'merge', 'stash', 'notes'}
NAME = re.compile(r'[A-Za-z_][A-Za-z0-9_]*')

STATE = {'bomb': False}
EXACT_TEXT = {}  # by LEGACY entry, preserving unrelated and nested matches
OLDER_TEXT = {}  # the same before plain removals inside a handed text were read
LEGACY = []   # text that keeps the old match anywhere in it
SOURCES = []  # the command texts read, for the dd redirect check
LIVE = []     # word lists of commands that really run
WHY = []      # what was found, for the refusal
AS_WRITTEN = {}  # the text of each command before the values of its variables were put in
READ = []     # every group of commands that was read whole
TOP = []      # the group of the command itself
INNER = []    # the groups inside its substitutions
UNREAD = []   # texts that could not be read whole
HANDOFF_TEXTS = []  # readable, parsed texts kept in LEGACY only because they hand off (dd exception)
REDIRS = []   # redirect targets
REDIR_OPS = []   # (operator, target) for every redirect read; the dd exception needs the operator

def base(word):
    return word.rsplit('/', 1)[-1]

def named(name):
    if name == 'HOME': return '~'
    if name == 'PWD': return '.'
    return UNKNOWN

def scan(s, depth, groups, start=0, closer=False, exact_spans=None):
    # Splits shell text into simple commands. Raises on any shape it does not know.
    # With closer set it reads a substitution body and returns the index of its closing parenthesis.
    if depth > 8 or len(s) > 262144: raise ValueError('too deep or too long')
    cmds = []
    cur = {'w': [], 'r': [], 'd': [], 'p': 0}
    pipe = 0
    word = None
    quoted = False
    redir = None
    redir_op = None
    pending = []
    bare = []
    opens = 0
    closed = False
    i = start
    n = len(s)

    def flush_word():
        nonlocal word, quoted, redir
        if word is None: return
        text = ''.join(word)
        word = None
        if redir == '<<' or redir == '<<-': pending.append((cur, text, quoted, redir == '<<-'))
        elif redir == '<<<': cur['d'].append((text, True))
        elif redir is not None:
            cur['r'].append(text)
            REDIR_OPS.append((redir_op, text))
        else: cur['w'].append(text)
        redir = None
        quoted = False

    def flush_cmd(piped):
        nonlocal cur, pipe
        flush_word()
        if redir is not None: raise ValueError('redirect without a target')
        if cur['w'] or cur['r'] or cur['d']: cmds.append(cur)
        if not piped: pipe += 1
        cur = {'w': [], 'r': [], 'd': [], 'p': pipe}

    # Only literal targets at outer command boundaries can narrow the raw fallback.
    # Quotes, substitutions and heredoc bodies never supply boundaries here.
    command_start = start
    after_pipe = False
    def finish(next_start):
        nonlocal command_start, after_pipe
        flush_word()
        if exact_spans is not None and not opens and not after_pipe and cur['w']:
            raw = s[command_start:i].strip(' \t')
            # One plain SSH invocation only. No other remote options, shell syntax or extra operands.
            remote = re.fullmatch(
                r'ssh(?:[ \t]+-o[ \t]+(?:ConnectTimeout=[0-9]+|BatchMode=yes))*[ \t]+'
                r'[A-Za-z0-9_][-A-Za-z0-9_.@]*[ \t]+rm -rf (/Users/[-\w.]+/\.instar/agents/[-\w.]+/[-\w.+@/]+)', raw)
            if remote and raw == s.strip(' \t') and deep_exact(remote[1]) and not re.search(r'//|/agents/[^/]+/+$', remote[1]):
                exact_spans.append((command_start, i))
            # Plain written names only. A low priority in front and a muted error output change no target.
            names = re.fullmatch(r'((?:nice -n [0-9]+ )?rm -rf((?:[ \t]+[-A-Za-z0-9_.+@/]+)+))(?:[ \t]+2>/dev/null)?', raw)
            if names and names[1].split() == cur['w'] and all(deep_exact(p) or near_exact(p) for p in names[2].split()):
                exact_spans.append((command_start, i))
        if cur['w']: after_pipe = False
        flush_cmd(False)
        command_start = next_start

    def expand(i):
        if s[i] == TICK:
            j = i + 1
            while j < n and s[j] != TICK: j += 2 if s[j] == BACK else 1
            if j >= n: raise ValueError('open substitution')
            scan(s[i + 1:j], depth + 1, groups)
            word.append(UNKNOWN)
            return j + 1
        nxt = s[i + 1:i + 2]
        if nxt == '(':
            j = scan(s, depth + 1, groups, i + 2, True)
            word.append(UNKNOWN)
            return j + 1
        if nxt == '{':
            j = s.find('}', i + 2)
            if j < 0: raise ValueError('open brace')
            inner = s[i + 2:j]
            if '$' in inner or TICK in inner: raise ValueError('nested expansion')
            word.append(named(inner))
            return j + 1
        m = NAME.match(s, i + 1)
        if m:
            word.append(named(m.group(0)))
            return m.end()
        if nxt and (nxt.isdigit() or nxt in '?$!#@*-'):
            word.append(UNKNOWN)
            return i + 2
        word.append('$')
        return i + 1

    while i < n:
        c = s[i]
        if c == BACK:
            if s[i + 1:i + 2] == '\n':
                i += 2
                continue
            if word is None: word = []
            quoted = True
            word.append(s[i + 1:i + 2])
            i += 2
            continue
        if c == "'" or (c == '$' and s[i + 1:i + 2] == "'"):
            ansi = c == '$'
            j = i + 2 if ansi else i + 1
            begin = j
            while j < n and s[j] != "'": j += 2 if (ansi and s[j] == BACK) else 1
            if j >= n: raise ValueError('open quote')
            if word is None: word = []
            quoted = True
            word.append(s[begin:j])
            i = j + 1
            continue
        if c == '"':
            if word is None: word = []
            quoted = True
            i += 1
            while True:
                if i >= n: raise ValueError('open quote')
                c = s[i]
                if c == '"':
                    i += 1
                    break
                if c == BACK and i + 1 < n:
                    if s[i + 1] in ('$', '"', BACK, TICK): word.append(s[i + 1])
                    elif s[i + 1] != '\n': word.append(c + s[i + 1])
                    i += 2
                    continue
                if c == '$' or c == TICK:
                    i = expand(i)
                    continue
                word.append(c)
                i += 1
            continue
        if c == '$' or c == TICK:
            if word is None: word = []
            i = expand(i)
            continue
        if c == '#' and word is None:
            j = s.find('\n', i)
            i = n if j < 0 else j
            continue
        if c in ' \t\r':
            flush_word()
            i += 1
            continue
        if c == '\n':
            flush_word()
            j = i + 1
            for owner, marker, literal, strip in pending:
                lines = []
                while True:
                    if j > n: raise ValueError('heredoc without an end')
                    k = s.find('\n', j)
                    line = s[j:] if k < 0 else s[j:k]
                    j = n + 1 if k < 0 else k + 1
                    probe = line.lstrip('\t') if strip else line
                    if probe.rstrip('\r') == marker: break
                    lines.append(line)
                owner['d'].append(('\n'.join(lines), literal))
            pending = []
            finish(min(j, n))
            i = min(j, n)
            continue
        if c == ';':
            bare.append(c)
            finish(i + 1)
            i += 1
            continue
        if c == '&':
            if s[i + 1:i + 2] == '>':
                flush_word()
                if redir is not None: raise ValueError('double redirect')
                redir = '>'
                redir_op = '&>>' if s[i + 2:i + 3] == '>' else '&>'
                i += 3 if s[i + 2:i + 3] == '>' else 2
                continue
            bare.append(c)
            if s[i + 1:i + 2] == '&': finish(i + 2)
            else: flush_cmd(False)
            i += 2 if s[i + 1:i + 2] == '&' else 1
            continue
        if c == '|':
            bare.append(c)
            if s[i + 1:i + 2] == '|':
                flush_cmd(False)
                i += 2
            else:
                after_pipe = True
                flush_cmd(True)
                i += 2 if s[i + 1:i + 2] == '&' else 1
            continue
        if c == '(':
            bare.append(c)
            flush_cmd(False)
            opens += 1
            i += 1
            continue
        if c == ')':
            if closer and opens == 0:
                closed = True
                break
            bare.append(c)
            flush_cmd(False)
            opens = max(0, opens - 1)
            i += 1
            continue
        if c == '<' or c == '>':
            if s[i + 1:i + 2] == '(':
                j = scan(s, depth + 1, groups, i + 2, True)
                if word is None: word = []
                word.append(UNKNOWN)
                i = j + 1
                continue
            if word is not None and not quoted and ''.join(word).isdigit(): word = None
            flush_word()
            if redir is not None: raise ValueError('double redirect')
            if s[i:i + 3] == '<<<':
                redir = '<<<'
                i += 3
            elif s[i:i + 3] == '<<-':
                redir = '<<-'
                i += 3
            elif s[i:i + 2] == '<<':
                redir = '<<'
                i += 2
            else:
                redir = c
                redir_op = c + s[i + 1:i + 2] if s[i + 1:i + 2] in ('>', '|', '&') else c
                i += 1
                if s[i:i + 1] in ('>', '|', '&'): i += 1
            continue
        if word is None: word = []
        word.append(c)
        bare.append(c)
        i += 1

    if closer and not closed: raise ValueError('open substitution')
    flush_word()
    if pending: raise ValueError('heredoc without a body')
    finish(i)
    if BOMB_RULE in ''.join(bare): STATE['bomb'] = True
    groups.append(cmds)
    return i

def sink_of(cmds, k):
    # What reads this command's text further down its pipeline: 'shell', 'other' or None.
    kind = None
    for cmd in cmds[k:]:
        if cmd['p'] != cmds[k]['p']: break
        for word in cmd['w']:
            name = base(word).lower()
            if name in OTHER_SINKS or re.match(r'python[0-9.]*$', name): return 'other'
            if name in SHELL_SINKS: kind = 'shell'
    return kind

def live_words(cmd):
    # Returns (words that run, words an echo or printf only prints).
    words = cmd['w']
    lead = 0
    while lead < len(words) and (words[lead] in LEADERS or re.match(r'[A-Za-z_][A-Za-z0-9_]*=', words[lead])): lead += 1
    if lead >= len(words): return words, []
    name = base(words[lead]).lower()
    rest = words[lead + 1:]
    if name == 'echo' or name == 'printf': return words[:lead], rest
    if name in SEARCHERS:
        if any(a.startswith('--pre') or a.startswith('--hostname-bin') for a in rest): return words, []
        return words[:lead], []
    flags = None
    if name == 'git':
        sub = None
        i = 0
        while i < len(rest):
            a = rest[i]
            if a in ('-C', '-c', '--git-dir', '--work-tree', '--namespace'):
                i += 2
                continue
            if a.startswith('-'):
                i += 1
                continue
            sub = a
            break
        if sub == 'grep': return words[:lead], []
        if sub in MESSAGE_SUBS: flags = ('-m', '--message', '-F', '--file')
    elif name == 'gh':
        flags = ('--body', '-b', '--title', '-t', '--notes', '--subject')
    elif name == 'curl':
        flags = ('-d', '--data', '--data-raw', '--data-binary', '--data-urlencode', '--data-ascii', '--json')
    if flags is None: return words, []
    kept = words[:lead + 1]
    skip = False
    for a in rest:
        if skip:
            skip = False
            continue
        if a in flags or (name == 'git' and re.match(r'-[A-Za-z]*m$', a)):
            skip = True
            continue
        if any(a.startswith(f + '=') for f in flags if f.startswith('--')): continue
        if any(len(f) == 2 and len(a) > 2 and a.startswith(f) for f in flags): continue
        kept.append(a)
    return kept, []

def python_argv(cmd):
    # Read literal process calls, never evaluate script text or count unrelated list data.
    import ast
    words = cmd['w']
    if not any(re.fullmatch(r'python[0-9.]*', base(w)) for w in words): return
    scripts = [words[i+1] for i, w in enumerate(words[:-1]) if w == '-c']
    scripts.extend(text for text, _ in cmd['d'])
    for script in scripts:
        try: tree = ast.parse(script)
        except (SyntaxError, ValueError): continue
        for call in ast.walk(tree):
            if not isinstance(call, ast.Call): continue
            name = getattr(call.func, 'attr', None) or getattr(call.func, 'id', None)
            if name not in ('run', 'Popen', 'call', 'check_call', 'check_output'): continue
            args = call.args[0] if call.args else next((k.value for k in call.keywords if k.arg == 'args'), None)
            if isinstance(args, (ast.List, ast.Tuple)):
                argv = [a.value if isinstance(a, ast.Constant) and isinstance(a.value, str) else UNKNOWN for a in args.elts]
                if argv and base(argv[0]) == 'git': LIVE.append(argv)

def collect(source, depth, exact_spans=None):
    groups = []
    try:
        scan(source, depth, groups, exact_spans=exact_spans)
    except (ValueError, IndexError, RecursionError):
        LEGACY.append(source)
        UNREAD.append(source)
        if exact_spans is not None: exact_spans.clear()
        return
    if depth == 0 and groups:
        note_quotes(groups[-1], source, [c for g in groups[:-1] for c in g])
        TOP.append(groups[-1])
        INNER.extend(groups[:-1])
    READ.extend(groups)
    for cmds in groups:
        for k, cmd in enumerate(cmds):
            sink = sink_of(cmds, k)
            if '--hard' in source: python_argv(cmd)
            REDIRS.extend(cmd['r'])
            for text, literal in cmd['d']:
                # A timestamp in an unquoted note runs date only. Retain every other substitution.
                if not literal and not sink and cmd['w'] == ['cat']:
                    text = re.sub(r"\$\(date '\+[%A-Za-z0-9:./ -]+'\)", '', text)
                if sink == 'other' or (not literal and ('$(' in text or TICK in text)):
                    if text in QUOTED_ONLY: OLDER_TEXT[len(LEGACY)], EXACT_TEXT[len(LEGACY)] = text, ''
                    LEGACY.append(text)
                elif sink == 'shell': collect(text, depth + 1)
            words, spoken = live_words(cmd)
            if id(cmd) in SCRIPT_DATA: words = words[:to_script(cmd)]
            if spoken and sink == 'shell': collect(' '.join(spoken), depth + 1)
            elif spoken and sink == 'other': LEGACY.append(' '.join(spoken))
            if words:
                LIVE.append(words)
                for word in words:
                    if re.search(r'[ \t\n;|&]', word): collect(word, depth + 1)

KEPT = {'.git', '.instar', '.claude', '.ssh', '.config'}

def whole_kept(t):
    # One of the folders that hold everything, as a whole, wherever it lies and in any letter case.
    # A named folder inside one of them is not meant. A variable may be empty.
    parts = [p for p in t.split('/') if p]
    while parts and re.match(r'^[*?.{},!\[\]]*$', parts[-1].replace(UNKNOWN, '')) and parts[-1] != '..': parts.pop()
    last = posixpath.normpath('/'.join(parts)).rsplit('/', 1)[-1]
    return last.replace(UNKNOWN, '').lower() in KEPT

def target_kind(target):
    if whole_kept(target): return 'here'
    # A target that opens with an unknown value says nothing about where it points. Elsewhere an
    # unknown value is read twice: as empty (it may be unset, so "/$X" is the root) and as one
    # ordinary folder name (so "/tmp/$X" is a folder under /tmp).
    if re.fullmatch(UNKNOWN + r'+/+[*?.{},!/' + BACK + '[' + BACK + r']]*', target):
        WHY.append('a name that may be empty, with only a slash or a pattern behind it. Write the folder in full, or use the form that stops when the name is empty, with a colon and a question mark')
        return 'root'
    if not target or target.startswith(UNKNOWN): return None
    if re.fullmatch('/+[^/]+/*', target) and UNKNOWN in target: return 'root'
    return place(target.replace(UNKNOWN, ''), False) or place(target.replace(UNKNOWN, 'x'), True)

def deep_exact(p):
    # One literal absolute path strictly below every protected place, judged without regard to case
    # (the Studio's file system ignores case). Normalized and lowercased, it must not be the root, a
    # top-level folder, the home or an ancestor of it, a whole home or volume, or hold . or .. parts.
    parts = [x for x in p.split('/') if x]
    if len(parts) < 2 or '.' in parts or '..' in parts: return False
    low = '/' + '/'.join(parts).lower()
    if target_kind(p) is not None or target_kind(low) is not None: return False
    home = os.environ.get('HOME', '').rstrip('/').lower()
    if home and (low == home or (home + '/').startswith(low + '/')): return False
    if re.match(r'^/(?:volumes|users|home|mnt|media)/[^/]+$', low): return False
    # The data volume holds the same homes under a second spelling: keep its whole subtree refused.
    if low == '/system/volumes/data' or low.startswith('/system/volumes/data/'): return False
    return True

def near_exact(p):
    # One literal relative path below the current folder, with no . or .. part after a leading ./
    parts = [x for x in (p[2:] if p.startswith('./') else p).split('/') if x]
    return p[:1] not in ('/', '-') and bool(parts) and '.' not in parts and '..' not in parts and target_kind(p) is None

# A plain forced removal names each folder in full. Where it stands in a text that is handed on (over ssh, to a shell with
# -c, beside a started program), its own words say what it removes, so the word search has nothing to add there.
PLAIN_RM = re.compile(r'(?:(?<![-\w./])|(?<=[ \t;&|(]/bin/)|(?<=^/bin/))rm -rf((?:[ \t]+[-A-Za-z0-9_.+@/~*?{}$]+)+)(?=[ \t]*(?:$|[;\n|)]|&(?!>)|&>[ \t]*/dev/null|[12]?>[ \t]*/dev/null|2>&1|[' + chr(39) + chr(34) + r'](?:$|[\s;&|)]))|[ \t]+#)', re.M)
# Words from elsewhere can join the removal, or the text is rewritten or run by a program that is not a shell.
ADDS_WORDS = re.compile(r'(?<![-\w])(?:xargs|parallel)(?![-\w])|[|]&?\s*(?:[$({' + TICK + r']|[.]\s|(?:\S*/)?(?:sh|bash|zsh|dash|ksh|fish|csh|tcsh|source|eval|while|until|for|read|ssh|sudo|su|doas|env|nohup|exec|command|tmux|screen|at|batch|crontab|make)(?![-\w]))')
OTHER_TEXT = re.compile(r'(?<![-\w])(?:python[0-9.]*|perl|ruby|node|deno|bun|php|osascript|awk|expect|lua)(?![-\w])')
FAR_UP = re.compile(r'(?<![-\w])(?:cd|pushd)[ \t]+[' + chr(39) + chr(34) + r']?(?:/[A-Za-z]*|~|[$]\w*|[.][.][/.]*)[' + chr(39) + chr(34) + r']?/?[ \t]*(?:$|[;&|\n])', re.M)

def plain_name(p, near):
    # A folder named in full: a pattern would also take what stands beside it.
    if '$' in p or '{' in p:
        empty, name = (re.sub(r'[$](?:[A-Za-z_][A-Za-z0-9_]*|[{][A-Za-z_][A-Za-z0-9_]*[}])', v, p) for v in ('', 'x'))
        return not re.search(r'[{}$]', empty) and len([x for x in empty.split('/') if x]) > 2 and deep_exact(empty) and '/' + empty.strip('/') == re.sub(r'/+', '/', empty).rstrip('/') and plain_name(name, near)
    if re.fullmatch(r'(?:/private)?/tmp/(?:[-A-Za-z0-9_.+@]+/)*[A-Za-z0-9_][-A-Za-z0-9_.+@]{2,}[*?][-A-Za-z0-9_.+@*?]*', p) and '/../' not in p: return True
    if re.search(r'[*?]', p) or re.search(r'/[.]instar/agents/[^/]+/*$', p, re.I): return False
    if p.startswith('~'): return p.startswith('~/') and len([x for x in p.split('/') if x]) > 2 and deep_exact('/x' + p[1:])
    return '~' not in p and (deep_exact(p) or near and near_exact(p))

def plain_spans(text):
    joined = ADDS_WORDS.search(text)
    alone = []
    for cmd in TOP[-1] if joined and TOP and not half_read() else []:
        words = list(cmd['w'])
        while words and (words[0] in LEADERS or words[0] == 'nice' or words[0] == '-n' or words[0].isdigit()): words.pop(0)
        if words[:2] == ['rm', '-rf']: alone.append(words[2:])
    spans = []
    for m in PLAIN_RM.finditer(text):
        before = text[:m.start()].rstrip(' \t')
        after = text[m.end():].lstrip(' \t')
        quoted = after[:1] in (chr(39), chr(34)) or before[-1:] in (chr(39), chr(34))
        if quoted and OTHER_TEXT.search(text): continue
        names = m[1].split()
        if names[0].startswith('-') or joined and text.count(m[0]) > alone.count(names): continue
        near = not FAR_UP.search(text)
        if all(plain_name(p, near) for p in names): spans.append((m.start(), m.end()))
    return spans

PY_MODULES = set('__future__ ast collections csv datetime glob hashlib html itertools json math random re statistics string sys textwrap time'.split())
PY_CALLS = set("""print len sum sorted str int float bool list dict set frozenset tuple range enumerate zip min max any all abs round repr
isinstance map filter reversed iter next chr ord open""".split())
PY_PARTS = set("""get items keys values append extend insert split rsplit splitlines partition rpartition strip lstrip rstrip join replace
startswith endswith lower upper title count index find rfind format encode decode isdigit isalnum isspace ljust rjust zfill read readline
readlines write close add update setdefault most_common sort copy union intersection difference discard elements
group groups groupdict start end span search match fullmatch findall finditer sub escape I M S MULTILINE DOTALL IGNORECASE
load loads dump dumps reader writer DictReader writerow writerows Counter defaultdict OrderedDict deque
exists isfile isdir basename dirname getsize getmtime path glob iglob argv stdin stdout stderr
datetime date timedelta timezone utc now today strftime strptime fromisoformat isoformat fromtimestamp timestamp total_seconds seconds days
year month day hour minute time sleep sha256 sha1 md5 hexdigest dedent indent shorten wrap chain groupby floor ceil
exit compile error abspath realpath relpath normpath expanduser splitext Random shuffle choice randint randrange sample seed mean median umask""".split())
PY_NAMES = {'True', 'False', 'None', 'Exception', 'ValueError', 'KeyError', 'IndexError', 'TypeError', 'OSError', 'FileNotFoundError', 'SystemExit', 'RuntimeError', 'AssertionError', 'UnicodeDecodeError', '__name__', '__file__'}
PLAIN_FILE = re.compile(r'(?!(?:.*/)?(?:hooks|bin|sbin|LaunchAgents|LaunchDaemons|cron[a-z.]*|[.]husky|profile[.]d|[.]git)/)[A-Za-z0-9_./~ -]*[A-Za-z0-9_-][.](?:md|txt|json|jsonl|csv|tsv|html|log|py|js|mjs|cjs|ts|tsx|mts|sh|sql|swift|diff|patch|ya?ml)')

def python_inert(body):
    # A Python text made only of operations known to read, count, print or write plain text files.
    # Gives the files it writes, or None when one operation is not on the lists: a missing bad word proves nothing.
    import ast
    try: tree = ast.parse(body)
    except (SyntaxError, ValueError, RecursionError): return None
    nodes = list(ast.walk(tree))
    own = {n.id for n in nodes if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)} | {n.arg for n in nodes if isinstance(n, ast.arg)}
    own |= {n.name for n in nodes if isinstance(n, ast.FunctionDef)} | {n.name for n in nodes if isinstance(n, ast.ExceptHandler) and n.name}
    files = []
    for n in nodes:
        if isinstance(n, ast.Import):
            if any(x.name not in PY_MODULES and x.name not in ('os', 'os.path') for x in n.names): return None
            own |= {(x.asname or x.name).split('.')[0] for x in n.names}
        elif isinstance(n, ast.ImportFrom):
            if n.level or n.module not in PY_MODULES or any(x.name not in PY_PARTS for x in n.names): return None
            own |= {x.asname or x.name for x in n.names}
    if own & {'open', '__builtins__'}: return None
    stored = [n.id for n in nodes if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)]
    named_once = {n.targets[0].id: n.value for n in tree.body if isinstance(n, ast.Assign) and len(n.targets) == 1 and isinstance(n.targets[0], ast.Name) and stored.count(n.targets[0].id) == 1 and not any(isinstance(k, ast.arg) and k.arg == n.targets[0].id for k in nodes)}
    listed = {}  # a name that one loop over a written-out list gives its values
    for n in nodes:
        if not isinstance(n, (ast.For, ast.comprehension)): continue
        rows = n.iter.elts if isinstance(n.iter, (ast.List, ast.Tuple)) else named_once[n.iter.id].elts if isinstance(n.iter, ast.Name) and isinstance(named_once.get(n.iter.id), (ast.List, ast.Tuple)) else None
        names = n.target.elts if isinstance(n.target, ast.Tuple) else [n.target]
        for k, name in enumerate(names):
            if rows is None or not isinstance(name, ast.Name) or stored.count(name.id) != 1 or any(isinstance(x, ast.arg) and x.arg == name.id for x in nodes): continue
            if name is n.target: listed[name.id] = rows
            elif all(isinstance(r, ast.Tuple) and len(r.elts) == len(names) for r in rows): listed[name.id] = [r.elts[k] for r in rows]
    # A list that is changed later is not the list that is read here.
    changed = {n.func.value.id for n in nodes if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and isinstance(n.func.value, ast.Name) and n.func.attr in ('append', 'extend', 'insert')}
    changed |= {n.value.id for n in nodes if isinstance(n, ast.Subscript) and not isinstance(n.ctx, ast.Load) and isinstance(n.value, ast.Name)}
    changed |= {n.target.id for n in nodes if isinstance(n, ast.AugAssign) and isinstance(n.target, ast.Name)}
    def told(n, deep=0):
        # Every text a file name can be: written out, kept under one name, from a written-out list, or two such pieces joined.
        if deep > 6: return None
        if isinstance(n, ast.Constant): return [n.value] if isinstance(n.value, str) else None
        if isinstance(n, ast.Name):
            if n.id in changed or changed and n.id in listed: return None
            if n.id in named_once: return told(named_once[n.id], deep + 1)
            if n.id not in listed: return None
            all_of = [told(r, deep + 1) for r in listed[n.id]]
            return sum(all_of, []) if all_of and all(all_of) else None
        pieces = [n.left, n.right] if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Add) else None
        if pieces is None: return None
        left, right = told(pieces[0], deep + 1), told(pieces[1], deep + 1)
        return [a + b for a in left for b in right] if left and right and len(left) * len(right) <= 400 else None
    for n in nodes:
        if isinstance(n, (ast.ClassDef, ast.AsyncFunctionDef, ast.Await)) or isinstance(n, ast.FunctionDef) and n.decorator_list: return None
        if isinstance(n, ast.Attribute) and (n.attr not in PY_PARTS or not isinstance(n.ctx, ast.Load)): return None
        if isinstance(n, ast.Name) and n.id not in own and n.id not in PY_CALLS and n.id not in PY_NAMES: return None
        if isinstance(n, ast.Call):
            if not isinstance(n.func, (ast.Name, ast.Attribute)): return None
            if isinstance(n.func, ast.Name) and n.func.id == 'open':
                mode = n.args[1] if len(n.args) > 1 else next((k.value for k in n.keywords if k.arg == 'mode'), None)
                if len(n.args) > 3 or any(k.arg not in ('mode', 'encoding', 'errors', 'newline') for k in n.keywords): return None
                if mode is not None:
                    if not isinstance(mode, ast.Constant) or not isinstance(mode.value, str): return None
                    if set(mode.value) & set('wax+'):
                        where = told(n.args[0]) if n.args else None
                        if not where or not all(PLAIN_FILE.fullmatch(f) for f in where): return None
                        files.extend(where)
    # open itself may only be called, never handed on
    if sum(isinstance(n, ast.Name) and n.id == 'open' for n in nodes) != sum(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == 'open' for n in nodes): return None
    return files

READERS = {'cat', 'cut', 'grep', 'egrep', 'fgrep', 'head', 'jq', 'rg', 'sort', 'tail', 'tee', 'uniq', 'wc'}
LOOKS = (READERS - {'tee', 'sort'}) | {'ls', 'stat', 'shasum', 'cmp', 'diff'}
QUOTED_ONLY = []  # pieces of the text that are only read, printed or written, never run

SCRIPT_DATA = set()  # commands that hand their words to a script file as data

def to_script(cmd):
    # Where the name of a script file stands that this command runs, or 0. The words behind it, and what is attached, are the data of that script.
    words = cmd['w']
    k = 0
    while k < len(words) and re.match(r'[A-Za-z_][A-Za-z0-9_]*=', words[k]): k += 1
    if words[k:k + 1] == ['nice']: k += 3 if words[k + 1:k + 2] == ['-n'] else 1
    runner = base(words[k]) if k < len(words) else ''
    if re.match(r'(?:python[0-9.]*|node|bash|sh|zsh)$', runner):
        k += 1
        while k < len(words) and words[k] in ('-I', '-u', '-B', '-E', '-s') and runner.startswith('python'): k += 1
    return k + 1 if k < len(words) and re.search(r'[A-Za-z0-9_-][.](?:sh|py|mjs|cjs|js|ts)$', words[k]) and UNKNOWN not in base(words[k]) else 0

def stands_ready(script, cmds):
    # The script file is only run in this text, never written, copied or changed in it.
    name = base(script)
    return all(name not in f for c in cmds for f in c['r']) and all(name not in t for c in cmds for t, _ in c['d']) and all(name not in w or to_script(c) == i + 1 for c in cmds for i, w in enumerate(c['w']))

def used_later(cmds, files, calm=()):
    # Is a file that was written touched by anything but a known reader? A program or script beside it proves no reading.
    names = {base(f) for f in files}
    for cmd in cmds:
        said = cmd['w'] + cmd['r']
        if not cmd['w'] or all(re.match(r'[A-Za-z_][A-Za-z0-9_]*=', w) and not any(n in w for n in names) for w in cmd['w']): continue
        first = base(cmd['w'][0])
        if len(cmd['w']) == 3 and cmd['w'][0] in ('bash', 'sh', 'zsh') and cmd['w'][1] == '-n' and not cmd['r']: continue  # checks the form of a script, runs nothing
        at = to_script(cmd)
        # A Python file that starts nothing may be run itself; what it prints goes to plain readers only.
        if at and base(cmd['w'][at - 1]) in calm and base(cmd['w'][0] if cmd['w'][0] != 'nice' else 'python3').startswith('python') and not cmd['r'] and all(base(c['w'][0]) in READERS - {'tee'} for c in cmds if c is not cmd and c['p'] == cmd['p'] and c['w']): continue
        if first == 'sed' and all(w in ('-i', '', '-E', '-e') or w.endswith('.txt') or w.endswith('.md') or re.fullmatch(r's([/|#,])(?:(?!\1).)*\1(?:(?!\1).)*\1[gIp0-9]*', w) for w in cmd['w'][1:]) and '-i' in cmd['w'] and not cmd['r']: continue
        if at and base(cmd['w'][at - 1]) not in names and stands_ready(cmd['w'][at - 1], cmds) and all(re.search(r'[.](?:md|txt|json|jsonl|csv|tsv|html|log)$', n) for n in names) and not any(c['w'] and base(c['w'][0]) not in READERS for c in cmds if c is not cmd and c['p'] == cmd['p']): continue
        if cmd['w'][0].startswith((UNKNOWN, './', '../')) and names: return True
        # A script text that names the file can run what stands in it, unless it is known to read and print only.
        if any(n in t for t, _ in cmd['d'] for n in names) and first not in ('cat', 'tee') and not (re.match(r'python[0-9.]*$', first) and all(python_inert(t) == [] for t, _ in cmd['d'])): return True
        if first in LOOKS and not cmd['r'] and all(c['w'] and base(c['w'][0]) in LOOKS | {'sort'} for c in cmds if c['p'] == cmd['p']): continue
        if first in ('echo', 'printf', 'cat', 'tee') and not any(base(w) in names for w in cmd['w'][1:]): continue
        if any(base(w) in names or UNKNOWN in base(w) or w.endswith('/') and UNKNOWN in w or '*' in w or '?' in w or any(n in w for n in names) for w in said): return bool(names)
    return False

CLOCK = r'[(]date(?: -u)?(?: [' + chr(39) + r'"]?[+][%A-Za-z0-9:.,/ _-]+[' + chr(39) + r'"]?)?[)]'  # the time of day in a note

def written_as(word, source):
    # The one place of a printed word in the source, between double quotes and with its variables: they are read, not run.
    parts = []
    for c in word:
        if c == UNKNOWN: parts.append(r'[$](?:' + CLOCK + r'|[A-Za-z_][A-Za-z0-9_]*|[{][^{}$' + TICK + r']*[}])')
        elif c == '~': parts.append(r'(?:~|[$]HOME|[$][{]HOME[}])')
        else: parts.append((BACK * 2 + '?' if c in '"$' + BACK + TICK else '') + re.escape(c))
    found = [m[1] for m in re.finditer('"(' + ''.join(parts) + ')"', source)]
    return found if len(found) == 1 and '$(' not in re.sub('[$]' + CLOCK, '', found[0]) and TICK not in found[0] else []

def note_quotes(cmds, source, inner=()):
    del QUOTED_ONLY[:]  # each command field of a record is read for itself
    pieces = []
    if ADDS_WORDS.search(skeleton(source)) or re.search(r'<<[^\n]*[|]&?[ \t]*\n', source): return
    for k, cmd in enumerate(cmds):
        words = cmd['w']
        if not words: continue
        name = base(words[0])
        later = [base(c['w'][0]) if c['w'] else '' for c in cmds[k + 1:] if c['p'] == cmd['p']]
        if any(w not in READERS for w in later): continue
        others = cmds[:k] + cmds[k + 1:] + list(inner)  # inner: the commands inside a substitution
        line = [cmd] + [c for c in cmds[k + 1:] if c['p'] == cmd['p']]
        files = [f for c in line for f in c['r'] + ([w for w in c['w'][1:] if not w.startswith('-')] if c['w'] and base(c['w'][0]) == 'tee' else [])]
        files = [f for f in files if not re.match(r'(?:/dev/(?:null|stdout|stderr)|[0-9])$', f)]
        others = [c for c in others if not (c['p'] == cmd['p'] and c['w'] and base(c['w'][0]) == 'tee')]
        kept = all(PLAIN_FILE.fullmatch(f) or re.search(r'[A-Za-z0-9_-][.](?:md|txt|json|jsonl|csv|tsv|html|log)$', f) and PLAIN_FILE.fullmatch(f.replace(UNKNOWN, 'x')) for f in files) and not used_later(others, files)
        plain = [text for text, literal in cmd['d'] if literal or not ('$(' in text or TICK in text)]
        found = []
        # A Python text that is written and then run: it counts as words when it starts nothing and nobody runs what it writes.
        wrote = python_inert(plain[0]) if name == 'cat' and len(cmd['d']) == len(plain) == len(files) == 1 and files[0].endswith('.py') and '>>' not in source else None
        if wrote is not None and not kept and PLAIN_FILE.fullmatch(files[0].replace(UNKNOWN, 'x')) and sum(base(files[0]) in f for c in others + [cmd] for f in map(base, c['r'])) == 1:
            kept = not used_later(others, files, [base(files[0])]) and not used_later(others, wrote)
        if name in ('cat', 'tee') and kept: found = plain
        elif name in SEARCHERS and not any(w.startswith(('--pre', '--hostname-bin')) for w in words) and kept: found = words[1:]
        elif name in ('echo', 'printf') and kept: found = [w for w in words[1:] if w in source] + [x for w in words[1:] if len(w) < 20000 and w not in source for x in written_as(w, source)]
        elif to_script(cmd) and kept and stands_ready(words[to_script(cmd) - 1], cmds + list(inner)):
            SCRIPT_DATA.add(id(cmd))
            found = plain + [x for w in words[to_script(cmd):] if len(w) < 20000 for x in ([w] if w in source else written_as(w, source))]
        elif re.match(r'python[0-9.]*$', name) and kept:
            scripts = [words[i + 1] for i, w in enumerate(words[:-1]) if w == '-c'] or (plain if all(w in ('-', '-I', '-u', '-B') for w in words[1:]) else [])
            for body in scripts:
                writes = python_inert(body)
                if writes is not None and not used_later(others, writes): found.append(body)
        pieces.extend(found)
    # Only the places that were read as data: the same words standing anywhere else keep the search on all of them.
    rest = source
    for text in sorted(set(pieces), key=len, reverse=True):
        times = rest.count(text)
        if not text.strip() or times != pieces.count(text): continue
        QUOTED_ONLY.extend([text] * times)
        rest = rest.replace(text, ' ')

def quotes_out(text):
    for piece in QUOTED_ONLY:
        if len(piece) < 6: continue
        for shown in (chr(39) + piece + chr(39), chr(34) + piece + chr(34), '\n' + piece + '\n'):
            if shown in text:
                text = text.replace(shown, ' \n ', 1)
                break
    return text

def without(text, spans):
    parts = []
    pos = 0
    for start, end in sorted(spans):
        if start < pos: continue
        parts.append(text[pos:start])
        pos = end
    parts.append(text[pos:])
    return ' '.join(parts)

# Folders that a system has directly under the root (macOS and Linux). Another name there is one of our own.
SYSTEM_TOP = set('applications bin boot cores data dev etc home lib lib32 lib64 library media mnt network nix opt private proc root run sbin snap srv sys system tmp users usr var volumes workspace'.split())
WHOLE_BELOW = {'volumes', 'users', 'home', 'mnt', 'media', 'usr', 'private', 'system'}  # one level deeper is still a whole person, disk or system

def own_top(name):
    # A top-level name that belongs to the system, exists here now, or is no plain name.
    return not re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9_.-]*', name) or name.lower() in SYSTEM_TOP or os.path.lexists('/' + name)

def disk_meant(text, at):
    # The words behind a removal in a text that cannot be followed to its end: is one of its targets the disk itself, or
    # a whole part of it? A folder of its own is not, whoever reads the text.
    if re.search(r'(?:^|[^A-Za-z0-9_])(?:xargs|parallel)(?:[^A-Za-z0-9_][^\n;&|]*)?$', text[:at]): return True  # its targets come from elsewhere
    line = re.split(r'[\n;&|]|[' + chr(34) + chr(39) + r'][,)]', text[at:].replace(BACK + '\n', ' '))[0]
    for word in line.split():
        word = word.strip(chr(34) + chr(39) + TICK + '()[]},:')
        if re.fullmatch(r'[$][^/]*/+[*]*', word): return True  # a name that may be empty, with only a slash behind it
        if not word.startswith('/'): continue
        if re.match('/+system/+volumes/+data(?:/|$)', word, re.I): return True  # the same disk by its other name
        m = re.match(r'/+([A-Za-z0-9_-][A-Za-z0-9_.-]*)(.*)$', word)
        if not m or m[2] and m[2][0] != '/': return True
        top = m[1].rstrip('.')
        below = [p for p in m[2].split('/') if p and p != '.']
        if '..' in below: return True
        while below and re.fullmatch(r'[*?.{},!]+', below[-1]): below.pop()
        if not below:
            if own_top(top): return True
            continue
        if top.lower() in SYSTEM_TOP - {'tmp'} and not re.match(r'[A-Za-z0-9_.-]', below[0]): return True
        if len(below) == 1 and top.lower() in WHOLE_BELOW: return True
        if any(p.lower() in KEPT for p in below): return True
    return False

def place(t, wide):
    # 'root' = the root (wide: or a top-level folder of it), 'home' = the home folder,
    # 'here' = the current folder or its parent. None = a path under one of them.
    home = os.environ.get('HOME', '').rstrip('/')
    if home and (t == home or t.startswith(home + '/')): t = '~' + t[len(home):]
    parts = [p for p in t.split('/') if p]
    if t.startswith('~'):
        # Any other tilde form (a named user's home, tilde-plus, tilde-minus) may be a home or the
        # current folder: keep refusing.
        if parts[0] != '~': return 'home'
        parts = parts[1:]
    # A last part made only of glob characters and braces (*, .*, **, {*,.*}, [!.]*) covers the
    # whole folder above it.
    while parts and re.match(r'^[*?.{},!\[\]]+$', parts[-1]) and parts[-1] != '..': parts.pop()
    if t.startswith('~'):
        return 'home' if posixpath.normpath('/' + '/'.join(parts)) == '/' else None
    if t.startswith('/'):
        path = posixpath.normpath('/' + '/'.join(parts))
        if path == '/' or (wide and path.count('/') == 1 and own_top(path[1:])): return 'root'
        # Whole volumes and whole homes: an external drive, another account's home, the macOS data volume.
        if re.match(r'^/(?:Volumes|Users|home|mnt|media|usr|private|System)/[^/]+$', path) or path == '/System/Volumes/Data': return 'root'
        return None
    if not parts: return 'here'
    path = posixpath.normpath('/'.join(parts))
    if path == '.' or all(p == '..' for p in path.split('/')): return 'here'
    return None

def rm_hits(words, kind):
    for i, word in enumerate(words):
        if base(word).lower() != 'rm': continue
        recursive = False
        options = True
        targets = []
        for a in words[i + 1:]:
            if options and a == '--': options = False
            elif options and a.startswith('--'): recursive = recursive or a == '--recursive'
            elif options and a.startswith('-') and len(a) > 1: recursive = recursive or 'r' in a.lower()
            else: targets.append(a)
        if recursive and any(target_kind(t) == kind for t in targets): return True
    return False

def dd_hits(words):
    for i, word in enumerate(words):
        if base(word).lower() != 'dd': continue
        for a in words[i + 1:]:
            if not a.lower().startswith('of='): continue
            value = a[3:]
            if value.startswith(UNKNOWN):
                WHY.append('an output whose name this text does not say')
                return True
            if UNKNOWN not in value and leads_to_device(value):
                WHY.append('the output ' + value + ', which leads to a device')
                return True
            value = re.sub(r'^/+', '/', value)
            if value.startswith('/dev/') and not re.match(r'/dev/(null|zero|stdout|stderr|tty|u?random|fd/[0-9]+)$', value):
                WHY.append('the output ' + value.replace(UNKNOWN, '?') + ', a device')
                return True
    return False

# Hand-off gate (when unsure, keep refusing): a command that hands text to something that runs
# it (a shell or interpreter word, eval, source, alias, ssh, sudo, xargs, tee, or a variable in
# command position) also keeps the old plain match on its whole text, on top of the checks above.
# So a pipe into a shell, a group or substitution handed to one, a command kept in a variable or
# alias, and readers missing from the lists are never looser than the old guard.
CMD_POS = r'(?:^|[\n;&|({]|' + re.escape(TICK) + r'|\$\(|\b(?:then|do|else|elif|exec|command|sudo|doas|env|nohup|time|nice|timeout|xargs|watch)\s)\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*'
RUNNERS = (r'(?:"?\$\{?[A-Za-z_]|(?:[^\s;&|()]*/)?(?:sh|bash|zsh|dash|ksh|fish|csh|tcsh|eval|source|exec|ssh|sudo|su|doas|'
           r'xargs|parallel|alias|pwsh|powershell|cmd|wsl|tsx|ts-node|npx|bunx|pnpm|node|python[0-9.]*|perl|ruby|php|lua|'
           r'expect|osascript|deno|bun|awk|tee|env|nohup|watch|tmux|screen|script|docker|podman|kubectl|at|batch|crontab|make)(?=$|[\s;&|)])|\.\s)')
HANDOFF = re.compile(CMD_POS + RUNNERS, re.M)
ODD = re.compile(r'\$\{[^}]*[' + chr(39) + chr(34) + BACK + BACK + r']|' + re.escape(BACK + TICK) + r'|--pager|--open-files-in-pager|core\.pager|(?:^|\s)-O\S')

def hands_off(text):
    return bool(HANDOFF.search(text) or ODD.search(text))

DEV_WRITE = re.compile(r'(?:>|\btee\s+(?:-\S+\s+)*)\s*/+dev/(?!(?:null|zero|stdout|stderr|tty|u?random|fd/[0-9]+)\b)')

# The dd rule only: a dd that reads into /dev/null under a known pass-through wrapper is not refused just
# because the wrapper word hands the text off. Everything must hold, or the refusal stays:
#  - every LEGACY text is a readable, fully parsed text kept there only because it hands off: no parse
#    failure, no unreadable input, no opaque text handed to another program (an sh -c body is parsed into
#    real commands; if it cannot be, LEGACY grows and this is off);
#  - with the known wrappers removed (perl -e 'alarm N; exec @ARGV', sh|bash|zsh -c, env, nohup), no text
#    hands off any more, so python -c, eval, xargs, a variable in command position and the like keep it;
#  - every redirect that opens a file for writing (>, >>, >|, &>, &>>, <>, >& or <& to a name) targets
#    exactly /dev/null: the shell creates or truncates it before dd starts. Only a plain input (<) and
#    a duplication onto descriptor 0, 1, 2 or a close (-) open no file;
#  - EVERY parsed command that holds a dd word runs that dd itself, after nothing but those wrappers
#    (and timeout N, nice), with no second dd, at least one of= and every of= exactly /dev/null;
#  - those parsed dd commands are at least as many as the texts' matches of the rule.
WRAPPER_TEXT = re.compile(r'(?:^|(?<=[\s;&|(]))(?:perl -e ' + chr(39) + r'alarm [0-9]+; exec @ARGV' + chr(39) + r'|(?:sh|bash|zsh) -c|env|nohup)(?=\s)')
ALARM_SCRIPT = re.compile(r'alarm [0-9]+; exec @ARGV$')

def dd_wrapped_by(prefix):
    i = 0
    while i < len(prefix):
        w = prefix[i]
        if w == 'perl' and prefix[i + 1:i + 2] == ['-e'] and i + 2 < len(prefix) and ALARM_SCRIPT.match(prefix[i + 2]): i += 3
        elif w == 'timeout' and i + 1 < len(prefix) and re.match(r'[0-9]+(?:\.[0-9]+)?[smhd]?$', prefix[i + 1]): i += 2
        elif w == 'env':
            i += 1
            while i < len(prefix) and re.match(r'[A-Za-z_][A-Za-z0-9_]*=[^$' + TICK + r']*$', prefix[i]): i += 1
        elif w in ('nohup', 'nice'): i += 1
        else: return False
    return True

def dd_null_read_under_alarm(plain):
    if not HANDOFF_TEXTS or len(LEGACY) != len(HANDOFF_TEXTS): return False
    for text in HANDOFF_TEXTS:
        if hands_off(WRAPPER_TEXT.sub(' ', text)): return False
    for op, target in REDIR_OPS:
        if op == '<': continue
        if op in ('>&', '<&') and target in ('0', '1', '2', '-'): continue
        if target != '/dev/null': return False
    runs = 0
    for words in LIVE:
        found = [i for i, w in enumerate(words) if base(w).lower() == 'dd']
        if not found: continue
        k = found[0]
        if len(found) > 1 or words[k] != 'dd' or not dd_wrapped_by(words[:k]): return False
        # A value the scanner cannot resolve ($X, "$@", $(...), even if=$f) can expand into another of=
        # or extra words, and quoted and unquoted forms read the same here, so any one keeps the refusal.
        if any(UNKNOWN in w for w in words): return False
        sinks = [a[3:] for a in words[k + 1:] if a.lower().startswith('of=')]
        if not sinks or any(value != '/dev/null' for value in sinks): return False
        runs += 1
    matches = sum(len(plain.findall(text)) for text in HANDOFF_TEXTS)
    return runs >= 1 and runs >= matches

# ---- 29 Dec 2026, second part: values set in the same text, and what a reset, a disk copy or a database word would really do.
HEREDOC = re.compile(r'<<-?[ \t]*([' + chr(39) + chr(34) + r']?)([A-Za-z_][A-Za-z0-9_]*)\1[^\n]*\n(.*?)(?:^[ \t]*\2[ \t]*$|\Z)', re.S | re.M)
SETS = re.compile(r'([A-Za-z_][A-Za-z0-9_]*)=("[^"\n]*"|' + chr(39) + '[^' + chr(39) + r'\n]*' + chr(39) + r'|[^\s;&|()<>"' + chr(39) + r']*)(?=[ \t]*(?:$|[\n;]|&&))')
OPENS = {'if': 1, 'for': 1, 'while': 1, 'until': 1, 'case': 1, 'select': 1, 'fi': -1, 'done': -1, 'esac': -1}

def bodies(text):
    return [(m.start(3), m.end(3)) for m in HEREDOC.finditer(text)]

def skeleton(text):
    # The command without its heredoc bodies.
    out, pos = [], 0
    for a, b in bodies(text):
        if a >= pos: out.append(text[pos:a]); pos = b
    return ''.join(out) + text[pos:]

def filled(text):
    # A variable that this text sets exactly once, to a plain value, at a place that always runs, is read as that value.
    # Not between single quotes and not in a heredoc: another shell reads those, and there the variable may be empty.
    bare = skeleton(text)
    if '=' not in bare and ':?' not in bare or re.search(r'(?<![\w-])(?:eval|source|unset|read|mapfile|getopts|printf[ \t]+-v)(?![\w-])|(?:^|[;&|\n])[ \t]*[.][ \t]', bare): return text
    counts = {}
    for name in re.findall(r'(?<![\w$-])([A-Za-z_]\w*)[+]?=', bare) + re.findall(r'(?<![\w-])(?:for|select)[ \t]+([A-Za-z_]\w*)', bare): counts[name] = counts.get(name, 0) + 1
    skip = dict(bodies(text))
    values, out = {}, []
    quote, depth, start, i = '', 0, True, 0
    while i < len(text):
        c = text[i]
        if i in skip and skip[i] > i:
            out.append(text[i:skip[i]]); i = skip[i]; start = True
            continue
        if c == BACK:
            out.append(text[i:i + 2]); i += 2; start = False
            continue
        if quote == chr(39) or c == chr(39) and not quote:
            if c == chr(39): quote = '' if quote else c
            out.append(c); i += 1; start = False
            continue
        if c == '"': quote = '' if quote else c
        if c == '$':
            m = re.compile(r'\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})').match(text, i)
            name = m and (m[1] or m[2])
            stops = re.compile(r'\$\{([A-Za-z_]\w*):[?][^{}]*\}').match(text, i)
            if name in values:
                out.append(values[name]); i = m.end(); start = False
                continue
            if stops and stops[1] in values:
                out.append(values[stops[1]]); i = stops.end(); start = False
                continue
            if stops: # this form ends the shell when the variable is empty, so it stands for one name
                out.append('/value-of/' + stops[1]); i = stops.end(); start = False
                continue
        if not quote:
            m = SETS.match(text, i) if start and depth == 0 else None
            if m and counts.get(m[1]) == 1:
                raw = m[2].strip('"')
                for name, value in values.items(): raw = re.sub(r'\$(?:\{' + name + r'\}|' + name + r'(?!\w))', lambda _: value, raw)
                if m[2][:1] == chr(39): raw = m[2][1:-1]
                if re.fullmatch(r'[A-Za-z0-9_./:@%+=,-]+', raw):
                    values[m[1]] = raw
                    out.append(text[i:m.end()]); i = m.end(); start = False
                    continue
            m = re.compile(r'[A-Za-z_]+').match(text, i)
            if m and (i == 0 or not re.match(r'[\w$./-]', text[i - 1])):
                step = OPENS.get(m[0], 0)
                if step > 0 or text[:i].rstrip(' \t')[-1:] in ('', ';', '\n', '&'): depth += step
                out.append(m[0]); i = m.end(); start = False
                continue
            if c in '({': depth += 1
            elif c in ')}': depth += -1 if depth > 0 else 999  # a closing sign without its opening one: not understood
            if c in ';\n' or c == '&' and text[i - 1:i] == '&' and depth == 0: start = c != '&'
            elif c not in ' \t': start = False
        out.append(c); i += 1
    return ''.join(out)

def half_read():
    # A command that could not be read whole. A sentence inside one of its arguments that is no shell text is not meant.
    return any(t in SOURCES for t in UNREAD)

# -- a disk copy: only where it writes counts
SAFE_DEV = r'/dev/(?:null|zero|stdout|stderr|tty|u?random|fd/[0-9]+|shm/[\w.-][^\s]*)'

def leads_to_device(p):
    # A file name can be a link to a disk: what it leads to is judged, on this computer.
    import stat
    try: mode = os.stat(os.path.expanduser(p)).st_mode
    except (OSError, ValueError): return False
    return (stat.S_ISBLK(mode) or stat.S_ISCHR(mode)) and not re.fullmatch(SAFE_DEV, os.path.realpath(p))

def dd_text_safe(text):
    # Every mention of the program in a text that is handed on: each output it names is a plain file, nothing can add another.
    if re.search(r'(?<![-\w])(?:xargs|parallel)(?![-\w])', skeleton(text)) or DEV_WRITE.search(text): return False
    for m in re.finditer(r'of=([' + chr(39) + chr(34) + r']?)([^\s;|&)' + chr(39) + chr(34) + r']*)', text):
        value = re.sub(r'^/+', '/', re.sub(r'^[$](?:HOME|[{]HOME[}])/', '~/', m[2]))
        if not value or not re.fullmatch(r'[A-Za-z0-9_./:@%+=,~-]+', value): return False
        if value.startswith('/dev/') and not re.fullmatch(SAFE_DEV, value) or '/../' in value or leads_to_device(value): return False
    for m in re.finditer(r'(?<![\w.-])dd(?![\w-])([^\n;|&)]*)', text):
        if 'if=' in m[1] and 'of=' not in m[1] and re.search(r'[$%{}+' + TICK + r']', m[1]): return False
    return True

def dd_unsaid():
    # Where a disk copy writes is not said: a word or a target that only an unknown value holds, or an inherited channel.
    for cmds in READ:
        for k, cmd in enumerate(cmds):
            at = next((i for i, w in enumerate(cmd['w']) if base(w).lower() == 'dd'), None)
            if at is None: continue
            line = [c for c in cmds[k:] if c['p'] == cmd['p']]
            targets = [t for c in line for t in c['r']] + [w for c in line if c['w'] and base(c['w'][0]) == 'tee' for w in c['w'][1:]]
            if any(w.startswith(UNKNOWN) or re.fullmatch(r'of=/dev/fd/(?![012]$).*', w) for w in cmd['w'][at + 1:]) or any(t.startswith((UNKNOWN, '/dev/' + UNKNOWN)) or re.fullmatch(r'[3-9]|[1-9][0-9]+', t) for t in targets):
                WHY.append('an output whose name this text does not say')
                return True
    return False

# -- database words: a no only when a database program, or a database call in a script, is handed them
DB_NAMES = r'(?:psql|sqlite3?|mysql|mariadb|mysqlsh|duckdb|sqlcmd|cockroach|clickhouse(?:-client)?|usql|pgcli|mycli|litecli|sqlplus|bq|prisma|turso|wrangler)'
DB_PROGRAM = re.compile(DB_NAMES + r'\Z', re.I)
DB_MARK = re.compile(r'(?<![\w-])' + DB_NAMES + r'(?![\w-])|better-sqlite3|DatabaseSync|psycopg|asyncpg|pymysql|aiosqlite|sqlalchemy|knex|sequelize|typeorm|drizzle|require\([^)]*pg[' + chr(39) + chr(34) + r']\)|from [' + chr(39) + chr(34) + r']pg', re.I)
# The names that only a database has count also without a call: a script may keep the method under another name.
DB_CALL = re.compile(r'[.]\s*(?:(?:exec|prepare|query|run|raw|unsafe)\s*[(' + TICK + r']|(?:execute(?:many|script)?|[$]?(?:execute|query)Raw(?:Unsafe)?)(?!\w))')
SCRIPTS = re.compile(r'(?:python[0-9.]*|perl|ruby|node|deno|bun|tsx|ts-node|php)\Z')
SHELL_NAMES = {'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'source', '.', 'eval'}

def own_test_base(body):
    # Every database this script opens is one of its own: in memory, in a folder it has just made, or at a place in a
    # temporary folder where nothing stands yet. A temporary path that already holds something is not known to be its own.
    opened = re.findall(r'(?:connect|Database|DatabaseSync)\(\s*([^,)\n]*(?:\([^)\n]*\))?)', body)
    # A second name for a file, or a database joined in later, can lead to one that is not its own.
    if not opened or any(re.search(r'(?<![\w-])(?:ln|link|symlink|symlinkSync|mount)(?![\w-])', t) for t in SOURCES) or re.search(r'\battach\b', body, re.I): return False
    made = set(re.findall(r'(?:const |let |var )?\b(\w+)\s*=\s*[^\n;]*(?:mkdtemp|mkdtempSync|TemporaryDirectory|mktemp)\w*\(', body))
    for _ in range(3): made |= {a for a, b in re.findall(r'(?:const |let |var )?\b(\w+)\s*=\s*([^\n;]*)', body) if any(re.search(r'(?<![\w.])' + m + r'(?!\w)', b) for m in made) and not re.search(r'[.][.]|connect|Database', b)}
    for one in opened:
        literal = re.fullmatch(r'\s*[' + chr(39) + chr(34) + r']([^' + chr(39) + chr(34) + r']*)[' + chr(39) + chr(34) + r']\s*', one)
        if literal and literal[1] == ':memory:': continue
        if literal and re.match(r'(?:/private)?/tmp/[^/]+/.', literal[1]) and '..' not in literal[1] and not os.path.lexists(literal[1]) and os.path.realpath(os.path.dirname(literal[1])).startswith(('/private/tmp/', '/tmp/')): continue
        if not literal and '..' not in one and any(re.search(r'(?<![\w.])' + m + r'(?!\w)', one) for m in made): continue
        return False
    return True

def script_hands_words(name, body, plain):
    if not plain.search(body): return False
    if name.startswith('python'):
        import ast
        try: tree = ast.parse(body)
        except (SyntaxError, ValueError, RecursionError): return True
        calls = False
        for n in ast.walk(tree):
            # Also without a call: the method may be kept under another name and called by that.
            if isinstance(n, ast.Attribute) and n.attr in ('execute', 'executemany', 'executescript', 'exec_driver_sql', 'read_sql'): calls = True
            if not isinstance(n, ast.Call): continue
            called = getattr(n.func, 'attr', None) or getattr(n.func, 'id', '')
            if called in ('execute', 'executemany', 'executescript', 'raw', 'exec_driver_sql', 'read_sql'): calls = True
            elif called in ('exec', 'eval', 'getattr', '__import__', 'import_module'): return True
            elif called in ('run', 'Popen', 'call', 'check_call', 'check_output', 'system', 'popen') or called.startswith(('spawn', 'exec', 'posix_spawn')):
                if any(isinstance(k, ast.Constant) and isinstance(k.value, str) and DB_MARK.search(k.value) for k in ast.walk(n)): return True
        return calls and not own_test_base(body)
    return bool(DB_MARK.search(body) or DB_CALL.search(body)) and not own_test_base(body)

def db_hits(plain):
    # Reads every command that really runs, with what flows into it. A text that cannot be read whole keeps the plain search.
    if any(plain.search(t) and (DB_MARK.search(t) or t in SOURCES) for t in UNREAD): return True
    # A statement typed as the command itself is meant for a database, whatever reads it. The program truncate takes options.
    if any(len(c['w']) > 1 and plain.match(' '.join(c['w'])) and not c['w'][1].startswith('-') for cmds in TOP for c in cmds):
        WHY[:] = ['a database statement stands here as a command of its own']
        return True
    for cmds in READ:
        lines, files = {}, {}
        for cmd in cmds: lines.setdefault(cmd['p'], []).append(cmd)
        for line in lines.values():
            text = '\n'.join([w for c in line for w in c['w']] + [t for c in line for t, _ in c['d']])
            targets = [f for c in line for f in c['r']] + [w for c in line if c['w'] and base(c['w'][0]) == 'tee' for w in c['w'][1:]]
            if plain.search(text):
                for f in targets: files[base(f)] = text
        for line in lines.values():
            words = [w for c in line for w in c['w']]
            if not words: continue
            names = [base(w) for w in words]
            given = [t for c in line for t, _ in c['d']] + [files[n] for n in {base(w) for w in words + [f for c in line for f in c['r']]} if n in files]
            text = '\n'.join(words + given)
            # Only programs: the first word of each command, or one behind a starter such as env, sudo, ssh or xargs.
            heads = [n for c in line for k, n in enumerate(base(w) for w in c['w']) if k == 0 or not any(base(w) in SEARCHERS | {'echo', 'printf', 'cat', 'git', 'gh', 'curl', 'sed', 'tee', 'ls', 'cp', 'mv', 'head', 'tail', 'wc'} for w in c['w'][:1])]
            if any(DB_PROGRAM.match(n) for n in heads):
                WHY[:] = ['the database program ' + next(n for n in heads if DB_PROGRAM.match(n)) + ' stands in this command']
                if plain.search(text) and not (any(n.startswith('sqlite') for n in names) and ':memory:' in words): return True
                if any(w == UNKNOWN or w == '-f' or w == '-c' and UNKNOWN in text for w in words) and any(plain.search(t) for t in SOURCES): return True
            if words[0].startswith(UNKNOWN) and plain.search(text): return True
            if 'curl' in heads and plain.search(text) and re.search(r'https?://\S*(?:sql|query|database|supabase|neon|turso)', text, re.I): return True
            if any(re.match(r'--(?:pre|hostname-bin)=', w) and DB_MARK.search(w) for w in words) and plain.search(text): return True
            for n in heads:
                if SCRIPTS.match(n) and any(script_hands_words(n, t, plain) for t in given + [w for w in words if re.search(r'\s', w)]): return True
                if n in SHELL_NAMES and any(plain.search(t) and DB_MARK.search(t) for t in given): return True
    return False

# -- a hard reset: in this session's own work copy, with nothing in it that would be lost
CHANGES_NOTHING = {'cd', 'pwd', 'echo', 'printf', 'date', 'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'rg', 'cut', 'sort', 'uniq', 'jq', 'test', '[', 'true', 'sleep', 'set', 'export', 'shasum', 'stat', 'df', 'exit', 'tr', 'awk', 'comm', 'diff', 'cmp', 'basename', 'dirname', 'du', 'then', 'else', 'fi', 'if', '!', 'which', 'uname', 'ps', 'pgrep', 'mktemp', 'whoami', 'hostname', 'seq'}
CHANGES_NAMED = {'cp', 'mv', 'mkdir', 'touch', 'tee', 'rm', 'rmdir', 'ln', 'chmod', 'sed'}  # they change only what they name
GIT_KEEPS = {'fetch', 'status', 'log', 'rev-parse', 'show', 'diff', 'rev-list', 'merge-base', 'cat-file', 'ls-files', 'ls-tree', 'ls-remote', 'cherry', 'describe', 'for-each-ref', 'merge-tree', 'reset', 'grep', 'bundle', 'worktree', 'write-tree', 'commit-tree', 'hash-object'}
GIT_READS = GIT_KEEPS - {'reset', 'worktree', 'fetch'}

def asks_git(where, *args):
    import subprocess
    r = subprocess.run(['git', '--no-optional-locks', '-C', where, *args], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=1.5,
                       env={k: v for k, v in os.environ.items() if not k.startswith('GIT_')})
    return r.returncode, r.stdout.decode('utf-8', 'replace')

def copies_file():
    root = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
    return os.path.join(root, '.instar', 'state', 'machine-local', 'work-copies.jsonl')

def no(reason):
    WHY.append(reason)
    return False

def made_here(top):
    # The newest note about this folder names this session, and the copy is not older than the note.
    me, newest = os.environ.get('INSTAR_SESSION_NAME', ''), None
    if not me: return False
    with open(copies_file(), encoding='utf-8') as f:
        for line in f:
            try: row = json.loads(line)
            except ValueError: continue
            if row.get('path') == top: newest = row
    info = os.stat(os.path.join(top, '.git'))
    return bool(newest) and newest.get('session') == me and getattr(info, 'st_birthtime', info.st_mtime) >= newest.get('t', 1e99) - 1 and getattr(info, 'st_birthtime', info.st_mtime) <= newest['t'] + 600

def own_copy(where, touched, act):
    # The top folder of the work copy at this place, when this session made it and nothing in it was changed just now.
    code, out = asks_git(where, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir')
    if code or len(out.split('\n')) < 3: return False
    top, own, common = out.split('\n')[:3]
    if own == common: return no('this is a shared checkout, not a separate work copy')
    if any((t + '/').startswith(os.path.realpath(top) + '/') for t in touched): return no('a file of the work copy is changed before the ' + act + ' in the same command')
    if not made_here(top): return no('nothing shows that this session made the work copy; a new worktree that it adds is noted as its own')
    return top

def nothing_lost(where, target, moved, touched=()):
    top = own_copy(where, touched, 'reset')
    if not top: return False
    code, out = asks_git(where, 'status', '--porcelain', '--untracked-files=no', '--ignore-submodules=none')
    if code or out.strip(): return no('the work copy holds changes that are not committed')
    # A small letter or an S: Git was told not to look at this file, so the status does not show its edits.
    code, held = asks_git(top, 'ls-files', '-v', '-z')
    if code or any(f[0].islower() or f[0] == 'S' and os.path.lexists(os.path.join(top, f[2:])) for f in held.split('\0') if f): return no('git was told not to look at a file here, so its edits do not show')
    code, there = asks_git(where, 'rev-parse', '--verify', '--quiet', '--end-of-options', target + '^{commit}')
    if code: return no('the target of the reset is not known here')
    # A hard reset takes the whole work copy, also when it is called in a folder below.
    code, loose = asks_git(top, 'ls-files', '-o', '--directory', '--no-empty-directory', '-z')
    if code: return False
    loose = [f.rstrip('/') for f in loose.split('\0') if f]
    if moved and not re.fullmatch(r'[0-9a-f]{40}', target):
        # What a fetch in the same text brings is not known yet: no file that nobody has saved may stand in its way.
        code, new = asks_git(top, 'ls-files', '-o', '--exclude-standard', '--directory', '--no-empty-directory', '-z')
        if code or new: return no('a file that git does not hold lies in the work copy, and what the fetch brings is not known yet')
    there = there.strip()
    if loose:
        # The same place: the same name (many disks do not tell capital letters apart), or a file where its folder is now.
        code, tree = asks_git(top, 'ls-tree', '-r', '-t', '-z', '--full-tree', there)
        rows = [r.split('\t', 1) for r in tree.split('\0') if r]
        taken, flat = {r[1].casefold() for r in rows}, {r[1].casefold() for r in rows if ' tree ' not in r[0]}
        if code or any(f in taken or any(f[:i] in flat for i, c in enumerate(f) if c == '/') for f in (x.casefold() for x in loose)): return no('a file that git does not hold would be overwritten')
    # The present tip must stay reachable: from the target, or from a reference that is not this copy's own branch.
    if asks_git(where, 'merge-base', '--is-ancestor', 'HEAD', there)[0] == 0: return True
    code, branch = asks_git(where, 'symbolic-ref', '--quiet', 'HEAD')
    args = ['rev-list', '-n1', 'HEAD', '--not'] + (['--exclude=' + branch.strip()] if code == 0 else []) + ['--glob=refs/*']
    code, left = asks_git(where, *args)
    return code == 0 and not left.strip() or no('the last commit is held by no other branch; save it under a branch name first')

# -- a clean: in this session's own work copy, and only what the command names or what a build makes again
BUILT = {'dist', 'coverage', 'node_modules', '__pycache__', '.next', '.turbo', '.nyc_output', '.pytest_cache', 'test-results', 'playwright-report', '.DS_Store'}
BUILT_ENDS = ('.tsbuildinfo', '.pyc')

def clean_form(rest):
    # What the words of a clean say: only a look, a form that is read here, and the names it is given.
    look, read, wide, names, words = False, True, False, [], list(rest)
    while words:
        w = words.pop(0)
        if w == '--': names += words; break
        if w.startswith('--'):
            if w == '--dry-run': look = True
            elif w == '--exclude': wide, words = True, words[1:]
            elif w.startswith('--exclude='): wide = True
            elif w not in ('--force', '--quiet'): read = False
        elif w.startswith('-') and len(w) > 1:
            for k, c in enumerate(w[1:], 2):
                if c == 'n': look = True
                elif c in 'xX': wide = True
                elif c == 'e':
                    wide = True
                    if k == len(w): words = words[1:]
                    break
                elif c not in 'dfq': read = False
        else: names.append(w)
    return look and read, read and not wide, names

def holds_a_copy(folder):
    # A Git copy inside a folder may hold commits that are nowhere else. Too much to look through counts as one.
    import time
    end = time.monotonic() + 0.8
    for _, folders, files in os.walk(folder):
        if '.git' in folders or '.git' in files or time.monotonic() > end: return True
    return False

def only_named_goes(where, names, touched):
    top = own_copy(where, touched, 'clean')
    if not top: return False
    if any(UNKNOWN in n for n in names): return no('the clean is given a variable, and its value could also be an option; write out the names of the files or folders')
    # What a pattern hits is not worked out here. It names nothing, and everything unsaved in the copy counts as in its reach.
    wide = any(n.startswith(('~', ':')) or re.search(r'[*?\[{]', n) for n in names)
    if wide: where, names = top, []
    code, out = asks_git(where, 'ls-files', '-o', '--exclude-standard', '--directory', '-z', '--', *names)
    if code: return False
    here = os.path.realpath(where)
    named = {os.path.normpath(os.path.join(here, n)) for n in names}
    goes = [os.path.normpath(os.path.join(here, f)) for f in out.split('\0') if f]
    left = [f for f in goes if f not in named and os.path.basename(f) not in BUILT and not f.endswith(BUILT_ENDS)]
    if left: return no('the clean ' + ('could' if wide else 'would') + ' also remove %d file(s) or folder(s) that git has never saved. Name the files or folders you want removed; a pattern, or a folder that also holds saved files, does not count as a name' % len(left))
    if any(os.path.isdir(f) and not os.path.islink(f) and holds_a_copy(f) for f in goes): return no('another Git copy may lie in what the clean would remove; its commits could be nowhere else')
    return True

def cleans_only_look():
    # git clean with -n removes nothing, wherever it runs and whatever ran before it.
    if len(SOURCES) != 1 or half_read() or len(TOP) != 1: return False
    seen = 0
    for cmd in TOP[0]:
        words = [w for w in cmd['w']]
        if not words or base(words[0]) != 'git' or 'clean' not in words: continue
        rest = words[words.index('clean') + 1:]
        if not clean_form(rest)[0]: return False
        seen += forced(rest)
    return seen > 0 and seen == cleans_written()

def forced(rest):
    return any(re.match(r'-[A-Za-z]*f|--force', w) for w in rest)

def cleans_written():
    return len(re.findall(r'(?<![\w-])clean(?![\w-])[^\n;|&]*?\s(?:-[A-Za-z]*f|--force)', quotes_out(' '.join(SOURCES))))

def own_work_is_safe(act):
    # Only a text that was read whole, whose commands before the reset leave every file as it is.
    if len(SOURCES) != 1 or half_read() or len(TOP) != 1: return False
    aside = re.compile(r'GIT_(?:DIR|WORK_TREE|COMMON_DIR|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE\w*|NAMESPACE|EXEC_PATH|CONFIG\w*)(?![A-Za-z])')
    if aside.search(SOURCES[0]) or any(aside.match(k) for k in os.environ): return no('a setting for git (GIT_DIR and the like) can lead it to another folder than the one named here')
    for cmd in [c for group in INNER for c in group]:
        inner = [w for w in cmd['w'] if not re.match(r'[A-Za-z_]\w*=', w)]
        if inner and base(inner[0]) not in CHANGES_NOTHING and not (base(inner[0]) == 'git' and (any(w in GIT_READS for w in inner[1:]) or inner[-2:] == ['branch', '--show-current'] or 'config' in inner and '--get' in inner)): return no('a command inside a substitution is not known to change nothing; run the ' + act + ' as a command of its own')
    # stale: why the look at the folder that is taken now would no longer be true when the next reset or clean runs.
    where, moved, seen, touched, stale, loop = os.getcwd(), False, 0, [], None, False
    alone = '; run the ' + act + ' as a command of its own'
    for cmd in TOP[0]:
        words = [w for w in cmd['w']]
        while words and re.match(r'[A-Za-z_]\w*=', words[0]): words.pop(0)
        while words and words[0] in ('nice', 'command', 'time'): words = words[3:] if words[:2] == ['nice', '-n'] else words[1:]
        while words and words[0] in LEADERS: loop = words.pop(0) in ('while', 'until') or loop
        name = base(words[0]) if words else ''
        # What is written before the reset is an unsaved change only where it lies in the work copy itself.
        changed = [f for f in cmd['r'] if not re.match(r'/dev/null$|[0-9]$', f)]
        if name in CHANGES_NAMED and (name != 'sed' or any(w.startswith('-i') for w in words)): changed += [w for w in words[1:] if not w.startswith('-')]
        for f in changed:
            if UNKNOWN in f or not f.startswith(('/', '~')) and where is None: stale = stale or 'a file is written before the ' + act + ', and this text does not say where'
            else: touched.append(os.path.realpath(os.path.join(where or '/', os.path.expanduser(f))))
        if not words: continue
        if name == 'cd':
            if len(words) != 2 or UNKNOWN in words[1] or words[1].startswith(('-', '~')): where = None
            elif where or words[1].startswith('/'): where = os.path.join(where or '/', words[1])
            continue
        if name == 'git':
            at, rest = where, words[1:]
            while rest[:1] and rest[0].startswith('-'):
                if rest[0] != '-C' or len(rest) < 2 or UNKNOWN in rest[1]: at = None; rest = rest[2:] if rest[0] in ('-C', '-c') else rest[1:]
                else: at = os.path.join(at or '/', rest[1]) if at or rest[1].startswith('/') else None; rest = rest[2:]
            if not rest: continue
            if act == 'clean' and rest[0] == 'clean':
                look, read, names = clean_form(rest[1:])
                if not look:
                    if stale or loop: return no(stale or 'it stands in a loop, and what the round before it left is not known' + alone)
                    if at is None: return no('this text does not say in which folder; write it out')
                    if not read: return no('a form of the clean that also takes ignored files, or that is not read here')
                    if not only_named_goes(at, names, touched): return False
                seen += forced(rest[1:])
            elif act == 'reset' and rest[0] == 'reset' and '--hard' in rest:
                aims = [w for w in rest[1:] if not w.startswith('-')]
                if stale or loop: return no(stale or 'it stands in a loop, and what the round before it left is not known' + alone)
                if at is None or any(UNKNOWN in w for w in rest): return no('this text does not say in which folder, or to which commit; write both out')
                if len(aims) > 1 or any(w.startswith('-') and w not in ('--hard', '-q', '--quiet') for w in rest[1:]): return no('a form of the reset that is not read')
                if not nothing_lost(at, aims[0] if aims else 'HEAD', moved, touched): return False
                seen += 1
            elif rest[0] == 'branch' and not any(re.match(r'-[A-Za-z]*[dDmMfC]|--(?:delete|move|force|copy)', w) for w in rest): continue
            elif rest[0] == 'worktree' and rest[1:2] != ['list'] or rest[0] == 'reset' and any(not w.startswith('-') for w in rest[1:]) or rest[0] not in (GIT_KEEPS if act == 'reset' else GIT_READS | {'fetch', 'worktree'}): stale = stale or 'git ' + rest[0].replace(UNKNOWN, '?') + ' runs before the ' + act + ', and what it leaves is not known yet' + alone
            moved = moved or rest[0] in ('fetch', 'checkout', 'switch', 'reset', 'remote')
        elif name not in CHANGES_NOTHING | CHANGES_NAMED: stale = stale or name.replace(UNKNOWN, '?') + ' runs before the ' + act + ', and what it changes is not known yet' + alone
    if stale and not seen: return no(stale)
    whole = quotes_out(' '.join(SOURCES))
    if act == 'clean': return seen > 0 and seen == cleans_written() or no('the words of a clean stand in a part of this text that is not read')
    return seen > 0 and seen == len(re.findall(r'(?<![\w-])reset(?![\w-])[^\n;|&]*--hard', whole)) or no('the words of a reset stand in a part of this text that is not read')

def own_work_passes(rule):
    if 'reset' in rule and own_work_is_safe('reset'): PASSED.append('reset: own work copy, nothing unsaved')
    elif 'clean' in rule and cleans_only_look(): PASSED.append('clean: only shows, removes nothing')
    elif 'clean' in rule and own_work_is_safe('clean'): PASSED.append('clean: own work copy, only named or built files')
    else: return False
    return True

def note_copies():
    # Who made a work copy: noted when the command that makes it is read and nothing stands at that place yet.
    import time
    where = os.getcwd()
    for cmd in (TOP[0] if len(TOP) == 1 else []):
        words = [w for w in cmd['w']]
        if words[:1] == ['cd'] and len(words) == 2 and UNKNOWN not in words[1]: where = os.path.join(where, words[1])
        if 'git' not in [base(w) for w in words] or 'worktree' not in words or 'add' not in words: continue
        k = words.index('worktree'); at = where
        if '-C' in words[:k]: at = os.path.join(where, words[words.index('-C') + 1])
        rest, aims = words[k + 2:], []
        while rest:
            w = rest.pop(0)
            if w in ('-b', '-B', '--reason') and rest: rest.pop(0)
            elif not w.startswith('-'): aims.append(w)
        if not aims or UNKNOWN in aims[0] or os.path.lexists(os.path.join(at, aims[0])) or not os.environ.get('INSTAR_SESSION_NAME'): continue
        path = os.path.join(at, aims[0]); path = os.path.join(os.path.realpath(os.path.dirname(path)), os.path.basename(path.rstrip('/')))
        os.makedirs(os.path.dirname(copies_file()), mode=0o700, exist_ok=True)
        fd = os.open(copies_file(), os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'a') as f: f.write(json.dumps({'t': time.time(), 'session': os.environ['INSTAR_SESSION_NAME'], 'path': path}) + '\n')

SQL_RULES = {'DROP TABLE', 'DROP DATABASE', 'TRUNCATE', 'DELETE FROM'}
PASSED = []  # what only the second reading set free

def is_real(rule):
    plain = re.compile(re.escape(rule) if rule == BOMB_RULE else rule, re.I)
    if rule in SQL_RULES:
        if db_hits(plain): return True
        PASSED.append('sql: words that no database gets')
        return False
    # A place that was read as a quote is a quote for every rule.
    texts = [EXACT_TEXT.get(k, text) for k, text in enumerate(LEGACY)] if rule in RM_RULES else ['' if text in QUOTED_ONLY else quotes_out(text) for text in LEGACY] if rule.startswith('git') else LEGACY
    if rule == ROOT_RULE:
        # First what is removed, then who runs the text.
        plain = re.compile('rm -rf (?=[' + chr(34) + chr(39) + ']*/)', re.I)
        found = any(plain.search(text) for text in texts)
        texts = [text if any(disk_meant(text, m.end()) for m in plain.finditer(text)) else '' for text in texts]
        if found and not any(texts): PASSED.append('rm: a folder of its own, not the disk')
        elif found: WHY.append('words for removing the disk or a whole part of it, in a text that this check cannot follow to its end. If they are only words: write the file with the file tool, then run it')
    if any(plain.search(text) and (rule not in RM_RULES or plain.search(AS_WRITTEN.get(LEGACY[k], text))) for k, text in enumerate(texts)):
        if own_work_passes(rule): return False
        if rule == DD_RULE and not half_read() and not dd_unsaid() and all(dd_text_safe(quotes_out(t)) for t in LEGACY if plain.search(t)):
            PASSED.append('dd: writes no device')
        elif rule != DD_RULE or not dd_null_read_under_alarm(plain): return True
    if rule == BOMB_RULE: return STATE['bomb']
    if rule == DEVICE_RULE: return any(t.startswith('/dev/sda') for t in REDIRS)
    if rule in RM_RULES: return any(rm_hits(words, RM_RULES[rule]) for words in LIVE)
    if rule == DD_RULE: return dd_unsaid() or any(dd_hits(words) for words in LIVE) or any(any(base(w).lower() == 'dd' for w in words) for words in LIVE) and any(DEV_WRITE.search(t) for t in SOURCES)
    if rule == MKFS_RULE: return any(base(w).lower().startswith('mkfs.') for words in LIVE for w in words)
    if not any(plain.search(' '.join(words)) for words in LIVE): return False
    return not own_work_passes(rule)

def host_hit(words):
    # Four things on the code host that a session never types: they cannot be fetched back, or only our own programs may
    # do them. Words of a command that really runs are read, so a note or a message about them is not meant.
    for i, word in enumerate(words):
        name = base(word).lower()
        rest = words[i + 1:]
        if name == 'git':
            while rest and rest[0].startswith('-'): rest = rest[2 if rest[0] in ('-C', '-c') else 1:]
            if rest[:1] != ['push']: continue
            gone = any(a in ('--delete', '-d') for a in rest)
            for ref in [a for a in rest[1:] if not a.startswith('-')][1:]:
                target = ref[1:] if ref.startswith(':') else ref if gone else ''
                if re.match(r'refs/tags/|(?:published/)?v[0-9]+[.]', target): return 'code host: a tag is deleted'
        elif name == 'gh':
            plain = []
            method = ''
            fields = False
            k = 0
            while k < len(rest):
                a = rest[k]
                flag, _, value = a.partition('=')
                if flag in ('-X', '--method'):
                    method = value or ''.join(rest[k + 1:k + 2])
                    k += 1 if value else 2
                elif re.match(r'-X[A-Za-z]', a):
                    method = a[2:]
                    k += 1
                elif flag in ('-f', '-F', '--field', '--raw-field', '--input'):
                    fields = True
                    k += 2 if a == flag else 1
                elif a in ('-R', '--repo', '-H', '--header', '-q', '--jq', '-t', '--template', '--hostname', '--cache', '-p', '--preview'): k += 2
                else:
                    fields = fields or bool(re.match(r'-[fF].', a))
                    if not a.startswith('-'): plain.append(a)
                    k += 1
            if plain[:2] == ['release', 'delete']: return 'code host: a release is deleted'
            if plain[:2] == ['repo', 'delete']: return 'code host: the repository is deleted'
            if plain[:1] != ['api']: continue
            address = '/' + ''.join(plain[1:2]).split('?')[0].strip('/')
            method = method.upper() or ('POST' if fields else 'GET')
            if method == 'GET': continue
            if method == 'DELETE':
                if re.search(r'/releases/[^/]+$', address): return 'code host: a release is deleted'
                if '/git/refs/tags/' in address: return 'code host: a tag is deleted'
                if re.search(r'/repos/[^/]+/[^/]+$', address): return 'code host: the repository is deleted'
            if '/statuses/' in address: return 'code host: a check result is set by hand'
            if re.search(r'/rulesets(?:/|$)|/branches/.+/protection(?:/|$)', address): return 'code host: the protection is changed'
    return ''

try:
    source = sys.stdin.read()
    rules = sys.argv[1:]
    sources = [source]
    readable = True
    try:
        payload = json.loads(source)
        if isinstance(payload, dict):
            tool = payload.get('tool_input')
            found = []
            for box in (payload, tool if isinstance(tool, dict) else {}):
                for field in ('command', 'cmd'):
                    value = box.get(field)
                    if value is None or value == '': continue
                    if isinstance(value, str): found.append(value)
                    else: readable = False
            if tool is not None and not isinstance(tool, dict): readable = False
            # No command field, or one that is not text: keep the old match on the whole input.
            if not found: readable = False
            sources = found if readable else [source]
    except (ValueError, TypeError):
        pass
    if readable:
        written, sources = sources, [filled(t) for t in sources]
        AS_WRITTEN.update(zip(sources, written))
    else: UNREAD.extend(sources)
    SOURCES.extend(sources)
    for text in sources:
        exact_spans = []
        if readable: collect(text, 0, exact_spans)
        if not readable or hands_off(text):
            # Keep the raw fallback on every other span, including equal text
            # inside an interpreter argument. LIVE still judges every operand.
            if exact_spans: EXACT_TEXT[len(LEGACY)] = without(text, exact_spans)
            older = EXACT_TEXT.get(len(LEGACY), text)
            newer = quotes_out(without(text, exact_spans + plain_spans(text))) if readable else text
            if newer != older: OLDER_TEXT[len(LEGACY)], EXACT_TEXT[len(LEGACY)] = older, newer
            LEGACY.append(text)
            if readable and hands_off(text): HANDOFF_TEXTS.append(text)
    if rules == ['work-copies']:
        note_copies()
        sys.exit(0)
    if rules == ['code-host']:
        for words in LIVE:
            hit = host_hit(words)
            if hit:
                print(hit)
                sys.exit(3)
        sys.exit(0)
    for rule in rules:
        if is_real(rule):
            print(rule)
            if WHY: print('Found: ' + WHY[-1][:300] + '.')
            sys.exit(3)
    for rule in rules:
        if rule in RM_RULES and any(re.search(rule, old, re.I) for old in OLDER_TEXT.values()):
            PASSED.append('rm: a plain name or a quote')  # the caller records that
            break
    if PASSED: print(PASSED[0])
    sys.exit(0)
except SystemExit:
    raise
except BaseException:
    sys.exit(4)
INSTAR_GUARD_ANCHOR_PY

guard_anchor_verdict() {
  printf '%s' "$INPUT" | python3 -c "$GUARD_ANCHOR_PY" "$@"
}

# The same question for the loop of risky patterns, silent, and with a line for what only its plain folder names set free.
guard_anchor_clear() {
  local seen
  GUARD_WHY=''
  seen=$(guard_anchor_verdict "$1" 2>/dev/null) || { GUARD_WHY=$(printf '%s\n' "$seen" | sed -n 2p); return 1; }
  if [ -n "$seen" ]; then guard_log_pass "$seen"; fi
}

# Quotes or list separators can hide a risky operand from the fast text check.
guard_needs_word_check() {
  case "$1" in
    "git +"*reset*) [[ "$INPUT" == *python* && "$INPUT" == *--hard* ]] ;;
    "rm -rf "*) [[ "$INPUT" == *"rm -"* && "$INPUT" == *.* ]] ;;
    *) return 1 ;;
  esac
}

# One question ahead of a pattern loop, with the loop's own flags, patterns and input. True only on a clean "no
# match": echo ended with 0 and grep with 1. Every other end, a missing grep included, leaves the loop as it is.
guard_no_match() {
  local flags="$1" p
  shift
  for p in "$@"; do set -- "$@" -e "$p"; shift; done
  echo "$INPUT" | grep "$flags" "$@" 2>/dev/null
  [ "$PIPESTATUS $?" = "0 1" ]
}

# The risky loop also asks guard_needs_word_check, which sees forms that grep does not.
guard_no_word_check() {
  local p
  for p in "$@"; do
    if guard_needs_word_check "$p"; then return 1; fi
  done
}

# Who makes a work copy is noted, so that a later hard reset in it can be told from one in somebody else's.
if [[ "$INPUT" == *worktree*add* ]]; then guard_anchor_verdict work-copies >/dev/null 2>&1; fi

# The root, home and raw-device rules in every spelling: split or reordered flags, quoted targets.
if printf '%s' "$INPUT" | grep -qiE '(rm|dd)([^A-Za-z0-9_]|$)'; then
  GUARD_ANCHOR_HIT=$(guard_anchor_verdict "rm -rf /" "rm -rf ~" "dd if=")
  GUARD_ANCHOR_RC=$?
  if [ "$GUARD_ANCHOR_RC" -eq 0 ] && [ -n "$GUARD_ANCHOR_HIT" ]; then guard_log_pass "$GUARD_ANCHOR_HIT"; fi
  if [ "$GUARD_ANCHOR_RC" -eq 3 ]; then
    GUARD_WHY=$(printf '%s\n' "$GUARD_ANCHOR_HIT" | sed -n 2p)
    GUARD_ANCHOR_HIT=$(printf '%s\n' "$GUARD_ANCHOR_HIT" | sed -n 1p)
    guard_log_refusal "$GUARD_ANCHOR_HIT"
    echo "BLOCKED: Catastrophic command detected: $GUARD_ANCHOR_HIT" >&2
    if [ -n "$GUARD_WHY" ]; then echo "$GUARD_WHY" >&2; fi
    echo "This command is always refused. There is no approval for it, and no one is asked to run it. Stop and say plainly what you were trying to do." >&2
    exit 2
  fi
fi

# Deleting a release, a tag or the repository, changing the protection of the main branch, and setting a check result by
# hand. Only commands that really run count, in their plain form; a script of our own that reports a result is not meant.
if printf '%s' "$INPUT" | grep -qiE '(^|[^A-Za-z0-9_])(gh|git)([^A-Za-z0-9_]|$)' && printf '%s' "$INPUT" | grep -qiE 'delete|push|statuses|rulesets|protection'; then
  GUARD_HOST_HIT=$(guard_anchor_verdict code-host)
  if [ "$?" -eq 3 ]; then
    guard_log_refusal "$GUARD_HOST_HIT"
    echo "BLOCKED: $GUARD_HOST_HIT." >&2
    case "$GUARD_HOST_HIT" in
      *'by hand') echo "A check result comes only from the program that ran the check. Run that program; if it cannot report, say so plainly." >&2 ;;
      *) echo "It cannot be fetched back, or it opens the main branch. Nobody is asked to run it. Leave it as it is and say plainly what you wanted to reach." >&2 ;;
    esac
    exit 2
  fi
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
  # Deleting an agent and everything it remembers (instar nuke) has no way back, and its
  # confirmation prompt is skipped by --yes. It stays a person-at-the-terminal act: an agent
  # session never runs it, with or without the flag (D-140).
  "instar[^ ]* nuke"
  "cli.js nuke"
)

# Nothing in the list can match: the loop below has nothing to do.
if guard_no_match -qi "${ALWAYS_BLOCK_PATTERNS[@]}"; then ALWAYS_BLOCK_PATTERNS=(); fi
for pattern in "${ALWAYS_BLOCK_PATTERNS[@]}"; do
  if echo "$INPUT" | grep -qi -e "$pattern"; then
    # Only inside text that is data (a message, a heredoc body, a search): not a command.
    guard_anchor_verdict "$pattern" >/dev/null 2>&1
    if [ "$?" -eq 0 ]; then continue; fi
    guard_log_refusal "$pattern"
    echo "BLOCKED: Catastrophic command detected: $pattern" >&2
    echo "This command is always refused. There is no approval for it, and no one is asked to run it. Stop and say plainly what you were trying to do." >&2
    exit 2
  fi
done

# A literal credential on a command line is readable by every process on this machine through ps for
# as long as the command runs, and process samplers (diagnostics, crash captures) record it
# (argv-token incident, 2026-11-17). Read the secret inside the command instead; the shell expands it
# and it never reaches the command line. Always blocked, regardless of safety level.
if echo "$INPUT" | grep -qE -e '(gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk-ant-[A-Za-z0-9_-]{20,}|xox[abprs]-[0-9A-Za-z-]{20,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33})'; then
  guard_log_refusal "literal-credential"
  echo 'BLOCKED: this command carries a literal credential (a token, an API key or a bot token).' >&2
  echo 'A command line is visible to every process on this machine while it runs. Let the tool use its own configured sign-in (gh needs no token on the command line), or pass a vault value privately with secret-get.mjs NAME --run -- COMMAND. To write a file that holds a fixture, use the Write tool.' >&2
  exit 2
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

L2_PATTERN=""
# Nothing in the list can match: the loop below has nothing to do.
if guard_no_match -qiE "${RISKY_PATTERNS[@]}" && guard_no_word_check "${RISKY_PATTERNS[@]}"; then RISKY_PATTERNS=(); fi
for pattern in "${RISKY_PATTERNS[@]}"; do
  if echo "$INPUT" | grep -qiE -e "$pattern" || guard_needs_word_check "$pattern"; then
    case "$pattern" in
      "D""ROP TABLE"|"D""ROP DATABASE"|"T""RUNCATE"|"D""ELETE FROM")
        if [ -z "$SQL_LITERAL_DATA" ]; then
          if sql_command_is_literal_data; then SQL_LITERAL_DATA=1; else SQL_LITERAL_DATA=0; fi
        fi
        if [ "$SQL_LITERAL_DATA" = "1" ]; then continue; fi
        # Words only: no database program, and no database call in a script, is handed them.
        if guard_anchor_clear "$pattern"; then continue; fi
        ;;
      *)
        # Only inside text that is data (a message, a heredoc body, a search): not a command.
        guard_anchor_clear "$pattern"
        if [ "$?" -eq 0 ]; then continue; fi
        ;;
    esac
    # Allow the safe force-with-lease-to-own-branch case past the force-push patterns.
    if [ "$FORCE_WITH_LEASE_OWN_BRANCH" -eq 1 ] && echo "$pattern" | grep -qiE 'git push (--force|-f)'; then
      continue
    fi
    if [ "$SAFETY_LEVEL" -eq 1 ]; then
      # Level 1: Block. No reply lifts it; the agent finds a non-destructive route or reports the block
      guard_log_refusal "$pattern"
      echo "BLOCKED: Potentially destructive command detected: $pattern" >&2
      if [ -n "$GUARD_WHY" ]; then echo "$GUARD_WHY" >&2; fi
      echo "No reply lifts this block: a yes from the user will not let this command run." >&2
      echo "Do not reach the same effect another way (a different command, a script or file, splitting it up, changing the safety level, or editing this guard). Use only a route that destroys nothing; if there is none, stop and tell the user plainly what is blocked and why — never ask them to run it themselves." >&2
      exit 2
    else
      L2_PATTERN="$pattern"
      break
    fi
  fi
done
# Deployment coherence. Defer advisory output until the other rules have finished.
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
# Pull request descriptions change only through the GitHub connector.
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

if [ -n "$L2_PATTERN" ]; then
      # Level 2: Inject self-verification prompt (don't block)
      # The agent must reason about whether this action is correct.
      AGENT_IDENTITY=""
      if [ -f "$INSTAR_DIR/AGENT.md" ]; then
        AGENT_IDENTITY=$(head -20 "$INSTAR_DIR/AGENT.md")
      fi

      VERIFICATION=$(cat <<VERIFY
{
  "decision": "approve",
  "additionalContext": "=== SELF-VERIFICATION REQUIRED ===\nA potentially destructive command was detected: $L2_PATTERN\n\nBefore proceeding, verify:\n1. Is this command necessary for the current task?\n2. Have you considered the consequences if this goes wrong?\n3. Is there a safer alternative that achieves the same result?\n4. Does this align with your principles and the user's intent?\n\nYour identity:\n$AGENT_IDENTITY\n\nIf ALL checks pass, proceed. If ANY check fails, stop and reconsider.\n=== END SELF-VERIFICATION ==="
}
VERIFY
)
      if [ -n "$COHERENCE_NOTICE" ]; then
        printf '%s' "$AGENT_IDENTITY" | coherence_self_check "$L2_PATTERN" || exit 2
        exit 0
      fi
      echo "$VERIFICATION"
      exit 0
fi
if [ -n "$COHERENCE_NOTICE" ]; then printf '{%s}\n' "$COHERENCE_NOTICE"; fi
