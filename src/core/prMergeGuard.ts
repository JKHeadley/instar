import { PYTHON_INERT } from './dangerousCommandAnchor.js';

// Shared by fresh installation and update. Keep shell escaping identical in both.
// Governed by: Verify the State, Not Its Symbol; Migration Parity.
export const PR_MERGE_GUARD = `# github does not hold the letters gh side by side, so a merge by the web interface is named here on its own.
case "$INPUT" in *[Gg][Hh]*|*[Gg][Ii][Tt][Hh][Uu][Bb]*[Mm][Ee][Rr][Gg][Ee]*|*[Mm][Ee][Rr][Gg][Ee]*[Gg][Ii][Tt][Hh][Uu][Bb]*|*[Oo]ctokit*[Mm]erge*) DCG_MERGE_SCAN=1 ;; esac
if [ -n "\${DCG_MERGE_SCAN:-}" ]; then
  # Fail closed (gap-fix 2026-12-07): any command that mentions both gh and merge is parsed. Within the supported command
  # form (a plain 'gh pr merge' in the command text), a merge goes ahead only when its program, arguments, PR, repository,
  # host and environment are all established, and its checks were read successfully (gh exit 0) and all pass. --auto
  # needs the same explicit target and is left to GitHub, which merges once the repository's required checks pass.
  # Any failed lookup, and any landing the parser cannot pin down, is refused; a text without a readable landing goes on.
  # Out of reach of a command-text guard: a merge
  # run indirectly (a script file, a renamed gh), and the window between this checks read and the merge of the head.
  # One metadata line per merge-gate decision (no command text), so refusals and admissions can be counted. A failed
  # write never changes the decision.
  dcg_note() {
    { printf '{"t":"%s","event":"%s"}\\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" >> "$INSTAR_DIR/logs/dangerous-command-guard.jsonl"; } 2>/dev/null || true
  }
  MERGE_TARGETS=$(python3 - "$INPUT" <<'INSTAR_MERGE_PY'
import os, re, shlex, sys
GHW = re.compile(r'(?<![A-Za-z0-9_.-])gh(?![A-Za-z0-9_-])', re.I)
MRW = re.compile(r'(?<![A-Za-z0-9_-])merge(?![A-Za-z0-9_-])', re.I)
SEPC = set(';&|()\\n')
VALUE_FLAGS = {'-b', '--body', '-F', '--body-file', '-t', '--subject', '-A', '--author-email', '--match-head-commit'}
BOOL_FLAGS = {'--auto', '--disable-auto', '-d', '--delete-branch', '-m', '--merge', '-r', '--rebase', '-s', '--squash'}
BOOL_SHORT = set('dmrs')
REPO_RE = re.compile(r'\\A(?:github\\.com/)?([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)\\Z', re.I)
URL_RE = re.compile(r'\\Ahttps://github\\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/pull/([0-9]+)/?\\Z', re.I)
UNSAFE = re.compile(r'[$\`*?\\[\\]{}~\\\\]')
ASSIGN = re.compile(r'\\A[A-Za-z_][A-Za-z0-9_]*(\\[[^]]*\\])?\\+?=')
RESERVED = {'!', '{', '}', 'if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until', 'for', 'in', 'case', 'esac', 'select', 'function', 'coproc', 'time'}
WRAPPERS = {'command', 'builtin', 'exec', 'env', 'sudo', 'doas', 'su', 'nohup', 'nice', 'timeout', 'gtimeout', 'xargs',
            'eval', 'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'source', '.', 'watch', 'parallel', 'script',
            'unbuffer', 'stdbuf', 'ionice', 'caffeinate', 'arch', 'chronic', 'flock', 'find', 'ssh', 'tmux', 'screen',
            'osascript', 'expect', 'make', 'npx', 'npm', 'pnpm', 'yarn', 'bunx', 'with-heavy-turn.sh'}
STATE = {'source', '.', 'export', 'unset', 'set', 'declare', 'typeset', 'local', 'readonly', 'alias', 'unalias', 'hash', 'shopt', 'enable', 'trap'}
INERT = {'echo', 'printf', 'grep', 'egrep', 'fgrep', 'rg'}
RUNNERS = {'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'python', 'python3', 'node', 'perl', 'ruby', 'osascript', 'eval', 'source', '.'}
PR_TEXT = {'create', 'edit', 'comment', 'review', 'list', 'view', 'checks', 'status', 'diff', 'close', 'reopen', 'ready', 'checkout', 'lock', 'unlock'}
HEREDOC = re.compile(r'(?<![<\\\\])<{2}(?!<)-?[ \\t]*([\\x27\\x22])([A-Za-z_][A-Za-z0-9_]*)\\1(?=[ \\t;&|<>\\x29\\r\\n])[^\\n]*\\n')

HD_GH_TEXT = {'create', 'edit', 'comment', 'review', 'close', 'reopen'}

def hd_reader_ok(words, subst):
    # An allowlist of commands that only read a heredoc as text: never gh api, an alias, an extension or git -c.
    w = [x.lower() for x in words]
    if not w:
        return False
    if w[0] in ('cat', 'tee'):
        return not subst
    if w[0] in ('echo', 'printf'):
        return subst
    if w[0] == 'git':
        return len(w) > 1 and w[1] in ('commit', 'tag') and not any(x.startswith('-c') or '!' in x for x in w)
    if w[0] == 'gh':
        return len(w) > 2 and w[1] in ('pr', 'issue') and w[2] in HD_GH_TEXT
    return False

def strip_quoted_heredocs(text):
    # A quoted-marker heredoc (marker in quotes) is never expanded. Its body is data only when an allowlisted text reader
    # reads it AND that reader is the only simple command in the input, with no redirection to a file: then nothing can
    # run the body later in the same command. Otherwise every body line stays in and is checked as a command.
    out = strip_candidates(text)
    if out == text:
        return text
    try:
        lx = shlex.shlex(out.strip(), posix=True, punctuation_chars=';&|()<>\\n')
        lx.whitespace = ' \\t\\r'
        lx.whitespace_split = True
        lx.commenters = ''
        toks = list(lx)
    except ValueError:
        return text
    for t in toks:
        if t and set(t) <= set(';&|()<>\\n') and (set(t) & set(';&|()>\\n')):
            return text
    return out

def balanced(t):
    try:
        lx = shlex.shlex(t, posix=True, punctuation_chars=';&|()<>')
        lx.whitespace_split = True
        lx.commenters = ''
        return [x for x in lx]
    except ValueError:
        return None

def strip_candidates(text):
    # The exemption accepts only two whole-input shapes, read line by line the way bash 3.2 reads a quoted heredoc
    # (round 9: emulating bash's parser case by case kept missing cases, so anything else is checked as commands):
    #   A) line 1 is \`READER... <<'M'\`, the last line is exactly M, and nothing follows it;
    #   B) line 1 is \`READER... "$(cat <<'M'\`, the next-to-last line is exactly M, the last line is exactly )" .
    # No carriage return or backslash-newline anywhere, exactly one << in the input, no metacharacter or expansion
    # before the operator, the reader allowlisted, and no body line starting with M (bash 3.2 also ends a body at
    # \`M)\` inside a substitution). In shape B the body may not hold ( ) ' " \` $ or a backslash, because bash 3.2
    # scans a substitution for its closing parenthesis.
    if '\\r' in text or '\\\\\\n' in text or text.count('<' * 2) != 1:
        return text
    lines = text.split('\\n')
    if lines and lines[-1] == '':
        lines = lines[:-1]
    if len(lines) < 2:
        return text
    head = lines[0]
    hm = re.match(r"\\A(?P<pre>[^\\n]*?)(?P<sub>\\x22\\$\\x28cat[ \\t]+)?<{2}\\x27(?P<m>[A-Za-z_][A-Za-z0-9_]*)\\x27\\Z", head)
    if not hm:
        return text
    pre, mk, in_sub = hm.group('pre'), hm.group('m'), hm.group('sub') is not None
    if re.search(r'[$\`\\\\#;&|<>()\\x27\\x22]', pre.replace(chr(34), '').replace(chr(39), '')) or re.search(r'[$\`\\\\#;&|<>()]', pre):
        return text
    words = balanced(pre)
    if words is None or not hd_reader_ok(words, in_sub):
        return text
    if in_sub:
        if len(lines) < 3 or lines[-2] != mk or lines[-1] != ')' + chr(34):
            return text
        body = lines[1:-2]
        if any(re.search(r'[()\\x27\\x22\`$\\\\]', b) for b in body):
            return text
    else:
        if lines[-1] != mk:
            return text
        body = lines[1:-1]
    if any(b.startswith(mk) for b in body):
        return text
    return pre + ('\\x22DCG_HEREDOC_DATA\\x22' if in_sub else "<<'" + mk + "'\\n")

GH_NO_RUN = {'auth', 'config', 'secret', 'variable', 'ssh-key', 'gpg-key', 'org', 'ruleset', 'attestation', 'completion', 'help', 'codespace', 'cs'}
GH_TEXT_OK = {'pr', 'issue', 'search', 'run', 'repo', 'release', 'label', 'browse', 'status', 'gist', 'project', 'cache', 'workflow'}

ASKED = sys.argv[1]

def refuse(why):
    print(('REFUSE\\t' if names_landing(ASKED) else 'PASS\\t') + why)
    sys.exit(0)

ANYHD = re.compile(r'(?<!<)<{2}(?!<)-?[ \\t]*([\\x27\\x22]?)([A-Za-z_][A-Za-z0-9_]*)\\1')
SQ, DQ, LP, RP = chr(39), chr(34), chr(40), chr(41)
OPS = sorted([';;&', ';;', ';&', '&>>', '<<<', '<<-', '&&', '||', '|&', '>>', '>|', '>&', '&>', '<<', '<>', '<&',
              ';', '&', '|', LP, RP, '<', '>', '\\n'], key=len, reverse=True)

def split_ops(toks):
    # shlex glues neighbouring punctuation into one token, a semicolon or and-and directly followed by a redirect,
    # which hid the separator and let the next command join the previous one (round 11). Split each punctuation-only
    # token into the operators bash reads.
    out = []
    for t in toks:
        if t and set(t) <= set(';&|()<>\\n'):
            i = 0
            while i < len(t):
                op = next(o for o in OPS if t.startswith(o, i))
                out.append(op)
                i += len(op)
        else:
            out.append(t)
    return out

OPEN_BODIES = set()  # bodies behind an unquoted marker: the shell runs a substitution in them

def excise_heredocs(text):
    # Remove every heredoc body before tokenizing, as bash reads it. Round 11: apostrophes in a body made shlex swallow a
    # real command between two heredocs. One quote-aware scan finds each unquoted << operator outside a comment, and at
    # the end of that line takes the following lines up to the marker as its body. Returns the text without bodies plus
    # each body with whether it is data, or None when the input cannot be read that way.
    out, found, pending = [], [], []
    i, n, quote, word_start, seg_start = 0, len(text), None, True, 0
    while i < n:
        c = text[i]
        if quote == SQ:
            quote = None if c == SQ else quote
            out.append(c); i += 1; continue
        if quote in (DQ, '$' + SQ):
            if c == '\\\\' and i + 1 < n:
                out.append(text[i:i + 2]); i += 2; continue
            if c == quote[-1]:
                quote = None
            out.append(c); i += 1; continue
        if c == '\\\\' and i + 1 < n:
            out.append(text[i:i + 2]); i += 2; word_start = False; continue
        if c in (SQ, DQ):
            quote = c; out.append(c); i += 1; word_start = False; continue
        if text.startswith('$' + SQ, i):
            quote = '$' + SQ; out.append(quote); i += 2; word_start = False; continue
        if c == '#' and word_start:
            j = text.find('\\n', i)
            j = n if j < 0 else j
            out.append(text[i:j]); i = j; continue
        if text.startswith('<<', i) and not text.startswith('<<<', i):
            j = i + 2
            dash = j < n and text[j] == '-'
            j += dash
            while j < n and text[j] in ' \\t':
                j += 1
            k, word, quoted, q = j, [], False, None
            while k < n:
                ch = text[k]
                if q:
                    if ch == q:
                        q = None
                    else:
                        word.append(ch)
                    k += 1; continue
                if ch in (SQ, DQ):
                    q, quoted = ch, True; k += 1; continue
                if ch == '\\\\' and k + 1 < n:
                    quoted = True; word.append(text[k + 1]); k += 2; continue
                if ch in ' \\t\\n;&|()<>':
                    break
                if ch in '$\`':
                    return None
                word.append(ch); k += 1
            if q or not word:
                return None
            pending.append({'mk': ''.join(word), 'quoted': quoted, 'dash': dash, 'hs': i, 'he': k, 'seg': seg_start,
                            'end': None, 'sep': ''})
            out.append(text[i:k]); i = k; word_start = True; continue
        if c in ';&|()\\n':
            for p in pending:
                if p['end'] is None:
                    p['end'], p['sep'] = i, c
            seg_start = i + 1
        if c == '\\n':
            out.append('\\n'); i += 1
            for p in pending:
                body = []
                while True:
                    if i >= n:
                        return None
                    j = text.find('\\n', i)
                    j = n if j < 0 else j
                    line = text[i:j]
                    i = j + 1 if j < n else n
                    if (line.lstrip('\\t') if p['dash'] else line) == p['mk']:
                        break
                    body.append(line)
                p['body'] = body
                found.append(p)
            if pending: seg_start = i  # the next command starts behind the attached text
            pending, word_start = [], True
            continue
        word_start = c in ' \\t;&|()<>'
        out.append(c); i += 1
    if quote or pending:
        return None
    # A text reader only prints its body; it can still run if something captures that output: a pipe, a redirect to a
    # file, a group or subshell piped on a later line, a substitution, a function or a coprocess (round 12 smoke). So no
    # body is data unless the rest of the command, outside every body, has none of those.
    main = ''.join(out)
    captured = bool(re.search('[|>{}\`' + LP + RP + ']', main) or re.search(r'(?<![A-Za-z0-9_-])(coproc|function)(?![A-Za-z0-9_-])', main))
    result = []
    for p in found:
        segment = text[p['seg']:p['hs']] + ' ' + text[p['he']:p['end']]
        words = balanced(segment)
        body_text = '\\n'.join(p['body'])
        data = (not captured and p['sep'] != '|' and not re.search('[<>\`]|[$]' + chr(92) + LP, segment)
                and (p['quoted'] or not re.search('[$]' + chr(92) + LP + '|\`', body_text))
                and words is not None and bool(words) and words[0].lower() != 'tee' and hd_reader_ok(words, False))
        if not p['quoted']: OPEN_BODIES.add(body_text)
        result.append((data, p['body'], segment))
    return main, result

# 26 Dec 2026: the question is asked the other way round. The check of a landing starts only where a landing is written, and
# from there on it is as strict as before. Until now every text with the name gh was refused until it was proven harmless, and in
# five hours 14 of 15 refusals hit reads, notes and messages. A landing is written where
#  - the action behind pr is merge, is filled in at run time, or is missing while something else supplies words;
#  - gh gets its first word at run time, or a word it does not know beside the word merge;
#  - a shell is handed a text that cannot be read here;
#  - an api address or mutation lands, or a call that can write takes its address or operation from elsewhere.
# Writes that could change main or its protection without that word stay with the old check too: every mutation, every write by
# api outside issues, pull requests, labels and runs, an approval, and every writing gh command not named in WRITES_PASS.
# The words are read twice: with quotes dropped, as a shell joins them, and with quotes, commas and brackets as gaps, as a list
# of arguments in a script. The body of a heredoc that only fills a .md or .txt file which nothing in the command runs is text.
FIRST = GH_TEXT_OK | GH_NO_RUN | {'version', 'agent-task', 'preview'}
WRITES = set('add approve archive clear create delete delete-asset deploy-key disable edit enable fork import install login logout refresh remove'
             ' rename run set setup-git switch sync token transfer unarchive upgrade upload'.split())
WRITES_PASS = {'issue': {'create', 'edit'}, 'label': {'create', 'edit'}, 'search': WRITES, 'status': WRITES, 'browse': WRITES, 'help': WRITES, 'version': WRITES}
API_PASS = re.compile(r'/?repos/(?:[^/]+/[^/]+|[$\\x7b][^/]+)/(?:(?:issues|pulls|labels)(?:/|\\Z)|actions/runs/[^/]+/(?:rerun|rerun-failed-jobs|cancel)\\Z)')
LANDS = re.compile(r'/merges?(?![A-Za-z0-9_-])|merge-upstream|mergePullRequest|PullRequestAutoMerge|mergeBranch', re.I)
FEEDS = re.compile(r'(?<![A-Za-z0-9_-])(?:xargs|parallel|eval)(?![A-Za-z0-9_-])')
UNREAD = re.compile(r'(?<![A-Za-z0-9_-])(?:eval|(?:sh|bash|zsh|dash|ksh)[ \\t]+-[a-z]*c)[ \\t]+[\\x22\\x27]?[$\\x60\\x7b]')
SHELLS = r'(?<![A-Za-z0-9_-])(?:sh|bash|zsh|dash|ksh|fish|source|chmod|exec)(?![A-Za-z0-9_-])'

def runs_file(path):
    # Matches a simple command that runs this file, hands it on, or starts a shell with something that cannot be read here.
    name = re.escape(path.rsplit('/', 1)[-1])
    return (SHELLS + r'[^\\n;|&]*(?:' + name + r'|[$*?<])|(?:\\A|\\s)[.][ \\t]+\\S*' + name + r'|\\A\\s*[^\\s>]*' + name + r'|\\x28[^\\x29]*' + name
        + r'|(?<![A-Za-z0-9_-])(?:cp|mv|ln|install|tee|python3?|node|perl|ruby)[ \\t]+(?:-\\S+[ \\t]+)*\\S*' + name)

def only_read(path, main, inert=False):
    # Every other use of a text file must be on this short list: read by a plain reader, or given to a reply script or to git or gh as text.
    name = re.escape(path.rsplit('/', 1)[-1])
    if re.search(SHELLS + r'[^\\n;|&]*[$*?<]|[|]&?[ \\t]*(?:\\S*/)?' + SHELLS, main) or (not goes_nowhere(main) if inert else re.search(name + r'[^\\n;&|]*[|]', main)):
        return False
    uses = [p for p in re.split(r'[\\n;|&]', main) if re.search(name, p) and not re.match(r'\\s*cat[ \\t]*>>?[^>]*<<', p)]
    reader = r'\\s*(?:(?:cat|cmp|cut|diff|grep|head|ls|shasum|tail|wc)[ \\t]|(?:bash[ \\t]+)?[^\\s\\x28\\x60>]*-reply[.]sh[ \\t]|git[ \\t]+commit[ \\t]|gh[ \\t]+(?:pr|issue)[ \\t]+(?:create|comment|edit|review)[ \\t])[^>\\x60\\x28]*\\Z'
    ran = r'\\s*(?:nice[ \\t]+(?:-n[ \\t]*\\d+[ \\t]+)?)?(?:\\S*/)?python3?[ \\t]+(?:-[IBEsu]+[ \\t]+)*[^\\s>\\x60\\x28]*' + name + r'(?:[ \\t][^>\\x60\\x28]*)?\\Z'
    return all(re.match(reader, p) or inert and re.match(ran, p) for p in uses)

def text_bodies_out(text):
    # Leaves out each body that only fills a text file which is only read.
    cut = excise_heredocs(text)
    if cut is None or not cut[1]:
        return text
    main, bodies = cut
    keep = [main]
    for is_data, body, reader in bodies:
        m = re.match(r'\\s*cat[ \\t]*>>?[ \\t]*\\x22?([A-Za-z0-9_./$\\x7b\\x7d-]+[.](?:md|txt))\\x22?\\s*\\Z', reader)
        joined = '\\n'.join(body)
        if m and not re.search(r'[$]\\x28|\\x60', joined) and not FEEDS.search(main):
            is_data = is_data or only_read(m.group(1), main)
        if not is_data:
            keep.append(joined)
    return '\\n'.join(keep)

def dynamic(word):
    return bool(re.search(r'[$\\x60*?\\x7b\\x5b%+]', word))

def action(words):
    # The first word that is no option, no value of one and no number.
    k = 0
    while k < len(words):
        w = words[k]
        if w[:1] == '-':
            k += 2 if '=' not in w and words[k + 1:k + 2] not in ([], ['merge']) and (w in ('-R', '--repo') or not dynamic(words[k + 1])) else 1
        elif w.isdigit():
            k += 1
        else:
            return w
    return ''

VALUED = {'-X', '--method', '-f', '-F', '--field', '--raw-field', '--input', '-H', '--header', '-q', '--jq', '-t', '--template',
          '--hostname', '--cache', '-p', '--preview'}

def api_lands(call):
    # call: the text behind the word api up to the end of the command, quotes kept.
    words = re.findall(r'(?:[^\\s\\x22\\x27]|\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27)+', call)
    if any(w[:1] in ('$', '\\x60') for w in words):
        return True  # an open variable or substitution can bring options of its own
    plain = [w.replace(SQ, '').replace(DQ, '') for w in words]
    graphql = 'graphql' in plain
    if not graphql and not any(re.match(r'-(?:X|f|F)|--(?:method|field|raw-field|input)', w) for w in plain):
        return False
    if re.search(r'mutation|approve', call, re.I):
        return True
    if graphql:
        query = [w.split('query=', 1)[1] for w in plain if 'query=' in w]
        return not query or any(q[:1] in ('@', '$', '\\x60', '') for q in query)
    k = 0
    while k < len(plain) and plain[k][:1] == '-':
        k += 2 if plain[k] in VALUED else 1
    address = plain[k].split('?')[0] if k < len(plain) else ''
    return not API_PASS.match(address) or dynamic(address.rsplit('/', 1)[-1])

CALLER = r'(?:(?<![A-Za-z0-9_-])gh|[$]\\x7b?[A-Za-z_][A-Za-z0-9_]*\\x7d?)[\\x22\\x27]?\\s+(?:-\\S+\\s+(?:[^\\s-]\\S*\\s+)?)*?'

def readings(text):
    # The words of a text, read twice, and its calls, read twice (see above).
    listed = re.sub(r'([,\\x5b(])\\s*\\n\\s*', r'\\1 ', text)
    # In a list of arguments a bare name behind a comma is a variable of the script.
    listed = re.sub(r'([\\x22\\x27](?:gh|pr)[\\x22\\x27]\\s*(?:\\x5d\\s*[+]|,))\\s*(?=[*A-Za-z_])', r'\\1 $', listed)
    # The same call as a list of arguments in a script: commas go, a bare name is one unknown word, a starred one is open.
    called = re.sub(r'([\\x22\\x27]\\s*,\\s*)\\x5b', r'\\1', listed)
    called = re.sub(r'(?<=[\\x22\\x27])\\s*,\\s*(?=[A-Za-z_][A-Za-z0-9_.]*\\s*[,\\x5d])', ' VAR ', called)
    called = re.sub(r'(?<=[\\x22\\x27])\\s*,\\s*[*]', ' $', called)
    called = re.sub(r'(?<![A-Za-z0-9_])f?([\\x22\\x27])([^\\s\\x22\\x27$][^\\s\\x22\\x27]*)\\1\\s*,?', r'\\2 ', called)
    return (re.sub(r'[\\x22\\x27\\x5c]', '', text), re.sub(r'[\\x22\\x27\\x5c,\\x5b\\x5d]', ' ', listed)), (text, called)

def may_land(text):
    text = text_bodies_out(text.replace('\\\\\\n', ' '))
    if re.search(r'(?<![A-Za-z0-9_.$\\x7b-])gh[ \\t]+[$\\x60]', re.sub(r'[\\x22\\x27\\x5c]', '', text), re.I):
        return 'open'
    if LANDS.search(text) or UNREAD.search(text):
        return 'yes'
    if len(re.findall(r'(?<![A-Za-z0-9_.-])(?:gh|pr|api)(?![A-Za-z0-9_-])', text, re.I)) > 1000:
        return 'yes'  # too many places to read in the time a check has
    elsewhere = bool(FEEDS.search(text) or MRW.search(text))
    joined_words, shown_calls = readings(text)
    for joined in joined_words:
        for m in re.finditer(r'(?<![A-Za-z0-9_./-])pr(?![A-Za-z0-9_./=-])', joined):
            rest = re.split(r'[;|&\\n)]', joined[m.end():m.end() + 400], maxsplit=1)[0]
            word = action(rest.split())
            if re.fullmatch(r'\\W*merge\\W*', word, re.I):
                return 'yes'
            if not re.search(CALLER + r'\\Z', joined[max(0, m.start() - 200):m.start()], re.I):
                continue
            if re.search(r'[$\\x60\\x7b%]', word) or word[:1] == '+':
                return 'open'
            if word.lower() == 'review' and re.search(r'\\s(?:-a|--approve)(?![A-Za-z0-9_-])', rest):
                return 'yes'
            if re.match(r'\\)[A-Za-z]', joined[m.end() + len(rest):]) or (not word and elsewhere):
                return 'yes'
        named = set(re.findall(r'(?:\\A|[\\n;|&(])\\s{0,20}[$]\\x7b?(gh)(?![A-Za-z0-9_])', joined, re.I))
        for part in re.split(r'[;\\n]', joined):
            last = list(GHW.finditer(part))[-1:]
            if last:
                named.update(re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)=', part[:last[0].start()]))
        tool = r'(?<![A-Za-z0-9_.$\\x7b-])gh(?![A-Za-z0-9_-]|\\s*=)' + ''.join(r'|[$]\\x7b?' + n + r'(?![A-Za-z0-9_])\\x7d?' for n in sorted(named))
        for m in re.finditer(tool, joined, re.I):
            rest = re.split(r'[;|&\\n)]', joined[m.end():m.end() + 400], maxsplit=1)[0]
            words = rest.split()
            while words and words[0][:1] == '-':
                words = words[2 if words[0] in ('-R', '--repo') else 1:]
            if dynamic(rest[:1]) or (words and words[0][:1] == '$') or (not words and elsewhere):
                return 'yes'
            group = words[0].lower() if words else 'pr'
            if group == 'alias' and action(words[1:]).lower() in ('set', 'import'):
                return 'yes'
            if group in ('pr', 'api'):
                continue
            if group not in FIRST:
                if dynamic(words[0]) or any(re.search('merge', w, re.I) for w in words):
                    return 'yes'
                continue
            verb = action(words[1:]).lower()
            if verb[:1] == '$' or verb in WRITES and verb not in WRITES_PASS.get(group, ()):
                return 'yes'
    for shown in shown_calls:
        for m in re.finditer(CALLER + r'[\\x22\\x27]?api(?=[\\s\\x22\\x27])', shown, re.I):
            call = re.match(r'(?:[^;|&\\n)\\x22\\x27]|\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27)*', shown[m.end():m.end() + 9000]).group()
            if len(call) > 8000 or api_lands(call):
                return 'yes'
    return ''

def by_web(text):
    # The landing address or mutation used by another program than gh, which the check behind this one cannot judge.
    text = text_bodies_out(text.replace('\\\\\\n', ' '))
    library = r'octokit|(?:from|import)\\s+(?:github3?|ghapi|gidgethub|agithub)(?![A-Za-z0-9_-])|pygithub'
    if re.search(library, text, re.I) and re.search(r'[.]merge\\s*\\x28|merge_pull_request|pulls[.]merge', text):
        return True
    return bool(re.search(library + r'|(?<![A-Za-z0-9_-])(?:curl|wget|urllib|requests[.]|fetch\\x28|httpx|http[.]client|axios|https?[.]request)', text, re.I)
        and (re.search(r'/pulls/[^/\\s]+/merge(?![A-Za-z0-9_-])', text) and re.search(r'(?<![A-Za-z])put(?![A-Za-z])', text, re.I)
             or re.search(r'mergePullRequest|PullRequestAutoMerge', text)))

def built(text):
    # A command put together from parts and then run: its words cannot be followed, so both names anywhere in the text are enough.
    text = text_bodies_out(text.replace('\\\\\\n', ' '))
    if not (re.search(r'(?<![A-Za-z0-9_.-])gh(?![A-Za-z0-9_-])', text, re.I) and re.search(r'(?<![A-Za-z0-9_-])merge(?![A-Za-z0-9_-])', text, re.I)):
        return False
    if re.search(r'(?<![A-Za-z0-9_-])(?:eval|(?:sh|bash|zsh|dash|ksh)[ \\t]+-[a-z]*c)[ \\t][^\\n;|&]{0,2000}[$\\x60]', text):
        return True
    names = sorted(set(re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)[+]?=', text)))[:200]
    return bool(names) and bool(re.search(r'(?:\\A|[\\n;|&(]|(?<![A-Za-z0-9_-])(?:do|then|else|exec|command))\\s{0,20}\\x22?[$]\\x7b?(?:' + '|'.join(names) + r')(?![A-Za-z0-9_])', text))

def runs_later(text):
    # A landing kept as text and then run by the same command: from a variable, or from a file that echo or printf fills.
    held = r'(?<![A-Za-z0-9_./-])pr\\s[^\\x22\\x27\\n]{0,400}merge'
    names = set(re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)=[\\x22\\x27][^\\x22\\x27\\n]{0,200}?' + held, text))
    if names and re.search(r'(?:[\\n;|&(]|(?<![A-Za-z0-9_-])(?:do|then|else|eval|exec|command))\\s{0,20}\\x22?[$]\\x7b?(?:' + '|'.join(sorted(names)) + r')(?![A-Za-z0-9_])', text):
        return True
    parts = re.split(r'[\\n;|&]', text)
    files = set(m.group(1) for p in parts for m in re.finditer(r'(?:echo|printf)\\s.{0,400}?' + held + r'[^\\n>]{0,400}>>?[ \\t]{0,20}([A-Za-z0-9_./-]+)', p))
    if len(files) > 20 or any(re.search(runs_file(f), p) for f in files for p in parts if not re.match(r'\\s*(?:echo|printf)\\s', p)):
        return True
    return False

# 29 Dec 2026: a refusal needs a landing that can be read. Whatever the checks below cannot follow is asked one more question:
# do the words of a landing stand anywhere in this text? If not, the command goes on and is recorded by its form.
MERGEISH = re.compile(r'(?<![A-Za-z0-9_])(?<![A-Za-z0-9_]-)mer[^A-Za-z0-9\\n]{0,4}ge(?![A-Za-z0-9_-])', re.I)
ONLY_MERGE = re.compile(r'(?<![A-Za-z0-9_-])--(?:squash|admin|match-head-commit)(?![A-Za-z0-9_-])')  # options that only a landing has
XARGS_GH = re.compile(r'(?<![A-Za-z0-9_-])(?:xargs|parallel)(?![A-Za-z0-9_-])[^;|&\\n]{0,300}\\sgh(?:\\s+pr)?\\s*(?:[;|&\\n]|\\Z)')
${PYTHON_INERT}
FILLS = re.compile(r'\\s*(?:cat[ \\t]*>>?|tee(?:[ \\t]+-a)?)[ \\t]*\\x22?([A-Za-z0-9_./$\\x7b\\x7d-]+[.](?:md|txt|json|jsonl|csv|tsv|html|log|py|js|mjs|cjs|ts|tsx|mts|sh|sql|swift|diff|patch|ya?ml))\\x22?(?:[ \\t]*>[ \\t]*/dev/null)?\\s*\\Z')

def goes_nowhere(main):
    # What a Python text prints reaches the reader only: nothing captures or redirects it, alone or in a group, and its own line pipes it into plain readers at most.
    main = re.sub(r'\\x27[^\\x27]*\\x27|\\x22[^\\x22$\\x60]*\\x22', 'Q', main).replace('\\\\\\n', ' ')
    if FEEDS.search(main) or re.search(r'(?<![A-Za-z0-9_-])(?:exec|coproc|mkfifo|function|script)(?![A-Za-z0-9_-])|[<>]\\x28|\\x28\\s*\\x29|[\\x29\\x7d]\\s*(?:[0-9]?>|[|](?![|]))|(?<![A-Za-z0-9_-])(?:done|fi|esac)\\s*(?:[0-9]?>|[|](?![|]))', main):
        return False
    if re.search(r'(?:[$]\\x28|\\x60)[^\\x29\\x60]*(?<![A-Za-z0-9_-])python', main):
        return False
    for line in re.findall(r'(?<![A-Za-z0-9_-])python[^\\n;]*', main.replace('||', ';').replace('&&', ';')):
        line = re.sub(r'2>&1|[0-9]?>[ \\t]*/dev/null', '', line)
        for kept in re.findall(r'[|][ \\t]*tee[ \\t]+([A-Za-z0-9_./-]+[.](?:txt|log|md|json))(?=\\s|\\Z)', line):
            if only_read(kept, main.replace('tee ' + kept, 'cat')): line = line.replace('tee ' + kept, 'cat')
        if '>' in line or re.search(r'[|](?!&?[ \\t]*(?:cat|cut|grep|head|jq|sort|tail|uniq|wc)(?![A-Za-z0-9_-]))', line):
            return False
    return True

def python_text(body, main):
    # A Python text that only reads, prints or writes text: a landing named in it is only a word.
    files = python_inert(body)
    if files is None:
        return False
    return goes_nowhere(main) and all(only_read(f, main) for f in files)

SCRIPT = re.compile(r'\\s*(?:nice\\s+(?:-n\\s*\\d+\\s+)?)?(?:(?:bash|sh|zsh)\\s+)?((?:[A-Za-z0-9_.~-]*/)*[A-Za-z0-9_.-]+[.]sh)(?=\\s|\\Z)')

def for_a_script(main):
    # Quoted words handed to a script file are its data, like the text of a letter; one that is written, copied or changed in this same command is not trusted so.
    out, start, i, quote, begun = [], 0, 0, None, 0
    spans = []
    while i <= len(main):
        c = main[i:i + 1]
        if quote:
            if c == chr(92) and quote == DQ:
                i += 2
                continue
            if c == quote:
                spans.append((begun, i))
                quote = None
        elif c == chr(92):
            i += 2
            continue
        elif c and c in (SQ, DQ):
            quote, begun = c, i + 1
        elif not c or c in ';|&\\n()':
            m = SCRIPT.match(main[start:i])
            piece, at = main[start:i], start
            if m and len(re.findall(re.escape(m.group(1).rsplit('/', 1)[-1]), main)) == len(re.findall(r'(?:bash|sh|zsh)?\\s*(?<![A-Za-z0-9_.-])' + re.escape(m.group(1)) + r'(?=\\s)', main)) and not re.search(r'>\\s*\\S*' + re.escape(m.group(1).rsplit('/', 1)[-1]), main):
                piece, last = '', start
                for a, b in spans:
                    if a > start and not re.search(r'[$]\\x28|\\x60', re.sub(r'[$]\\x28date(?: -u)? [+][%A-Za-z0-9:.,/_-]+\\x29', '', main[a:b])):
                        piece += main[last:a] + 'WORDS'
                        last = b
                piece += main[last:i]
            out.append(piece + c)
            start, spans = i + 1, []
        i += 1
    return main if quote else ''.join(out)

def written_out(text):
    # Leaves out each body that only fills a file which is only read, or that is a Python text which starts nothing.
    cut = excise_heredocs(text)
    if cut is None:
        return text
    main, bodies = cut
    calm = for_a_script(main)
    keep = [calm]
    for is_data, body, reader in bodies:
        joined = '\\n'.join(body)
        m = FILLS.match(reader)
        runs = joined in OPEN_BODIES and re.search(r'[$]\\x28|\\x60', joined)
        if not is_data and not runs and m and not FEEDS.search(main):
            written = python_inert(joined) if m.group(1).endswith('.py') else None
            is_data = only_read(m.group(1), main, written is not None and all(only_read(f, main) for f in written))
        if not is_data and not runs and re.fullmatch(r'\\s*(?:\\S*/)?python3?(?:[ \\t]+-[A-Za-z]*)*\\s*', reader):
            is_data = python_text(joined, main)
        letter = SCRIPT.match(reader)
        if not is_data and not runs and letter and not re.search(r'(?:>|(?<![A-Za-z0-9_-])(?:cp|mv|ln|sed|install|tee)(?![A-Za-z0-9_-])[^;|&\\n]*)\\s*\\S*' + re.escape(letter.group(1).rsplit('/', 1)[-1]), main):
            is_data = True
        if not is_data:
            keep.append(joined)
    return '\\n'.join(keep)

def handed_over(text):
    # The words that a variable in command position, eval or a shell with -c would run, with every value the text gives them.
    values = {}
    for n, v in re.findall(r'(?<![A-Za-z0-9_])([A-Za-z_][A-Za-z0-9_]*)[+]?=((?:\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27|\\x28[^\\x29]*\\x29|[^\\s;&|\\x22\\x27])*)', text):
        values.setdefault(n, []).append(v)
    runs = re.findall(r'(?:(?:\\A|[\\n;|&(])\\s{0,20}|(?<![A-Za-z0-9_-])(?:do|then|else|exec|command|env)\\s{1,20})(\\x22?[$]\\x7b?[A-Za-z_][^\\n;|&]{0,2000})', text)
    runs += re.findall(r'(?<![A-Za-z0-9_-])(?:eval|(?:sh|bash|zsh|dash|ksh)[ \\t]+-[a-z]*c)[ \\t]([^\\n]{0,2000})', text)
    for run in runs[:200]:
        seen = set()
        while True:
            names = set(re.findall(r'[$]\\x7b?([A-Za-z_][A-Za-z0-9_]*)', run)) - seen
            if not names or len(run) > 20000:
                break
            seen |= names
            run += ' ' + ' '.join(v for n in sorted(names) for v in values.get(n, []))
        yield run

# Acts on the code host that stay refused beside a part that cannot be read, as long as the act itself can be read:
# a repository or release removed, its settings or keys changed, a check result or an approval set, main written directly.
HOST_ACT = re.compile(r'(?<![A-Za-z0-9_./-])(?:repo[ \\t]+(?:delete|archive|unarchive|edit|rename|sync|deploy-key[ \\t]+(?:add|delete))|release[ \\t]+delete(?:-asset)?|ruleset[ \\t]+(?:delete|edit))(?![A-Za-z0-9_/-])', re.I)
HOST_CHANGE = re.compile(r'(?:create[C]ommitOnBranch|(?:update|delete)Refs?|mergeBranch|(?:create|delete|update|archive|unarchive)Repository(?:Ruleset)?|(?:create|update|delete)BranchProtectionRule|(?:add|submit|update)PullRequestReview|(?:create|update)Check(?:Run|Suite)|(?:create|delete)DeployKey)(?![A-Za-z0-9_])')
HOST_PATH = re.compile(r'repos/[^/\\s]+/[^/\\s]+(?:/(?:rulesets|branches/\\S+/protection|statuses|check-(?:runs|suites)|keys|releases/\\d|git/refs/tags|git/refs/heads/(?:main|master)(?![\\w./-]))\\S*)?(?=\\s|$)', re.I)
HOST_WRITE = re.compile(r'(?<![\\w-])(?:-[XfF]|--(?:method|field|raw-field|input)(?![\\w-]))(?![ =]*GET(?!\\w))')

def names_host_act(text):
    text = re.sub(r'([,\\x5b(])\\s*\\n\\s*', r'\\1 ', text.replace('\\\\\\n', ' '))
    if HOST_CHANGE.search(text) and re.search(r'(?<![A-Za-z0-9_])mutation(?![A-Za-z0-9_])', text):
        return True
    # Each command of the text, to its end; once more with separators inside quotes taken as words.
    inside = re.sub(r'\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27', lambda q: re.sub(r'[;|&\\n]', ' ', q.group()), text)
    for one in (text, inside):
        for call in re.split(r'[;|&\\n]', re.sub(r'[\\x22\\x27,\\[\\]]+', ' ', one)):
            if HOST_ACT.search(call): return True
            if not re.search(r'(?<![A-Za-z0-9_./-])api(?=\\s)', call) or not HOST_WRITE.search(call): continue
            if re.search(r'/pulls/[^/\\s]+/[$\\x60]', call) and re.search(r'(?<![\\w-])(?:-X|--method)[ =]*PUT(?!\\w)', call): return True
            if HOST_PATH.search(call) or re.search(r'/reviews(?!\\S)', call) and re.search(r'APPROVE', call): return True
            if re.search(r'/contents/\\S', call) and not re.search(r'(?<!\\w)branch=(?!(?:main|master)(?!\\S))[\\w./-]+', call): return True
    return False

def names_landing(text):
    text = text.replace('\\\\\\n', ' ')
    if by_web(text):
        return True
    text = written_out(text)
    if names_host_act(text):
        return True
    # A search pattern without the name of the tool is a word that is looked for.
    text = re.sub(r'(?<![A-Za-z0-9_-])((?:grep|egrep|rg)(?:[ \\t]+-[A-Za-z0-9]+)*)[ \\t]+\\x27(?![^\\x27]*(?<![A-Za-z0-9_-])(?:gh|pr|api)(?![A-Za-z0-9_-]))[^\\x27\\n;&]*\\x27', r'\\1 PATTERN', text)
    bare = re.sub(r'[$]\\x28[^\\x28\\x29]*\\x29|\\x60[^\\x60]*\\x60', '', text)  # what a substitution stands between, joined
    word = bool(MERGEISH.search(text) or MERGEISH.search(bare) or ONLY_MERGE.search(text))
    lands = bool(LANDS.search(text))
    if not word and not lands:
        return False
    if len(re.findall(r'(?<![A-Za-z0-9_.-])(?:gh|pr|api)(?![A-Za-z0-9_-])', text, re.I)) > 1000:
        return True  # too many places to read in the time a check has, and the words of a landing are there
    if word and XARGS_GH.search(text):
        return True
    joined, shown = readings(text)
    for one in joined + (re.sub(r'[\\x22\\x27\\x5c]', '', bare),):
        for m in re.finditer(r'(?<![A-Za-z0-9_./-])pr(?![A-Za-z0-9_./=-])', one):
            rest = re.split(r'[;|&\\n)]', one[m.end():m.end() + 400], maxsplit=1)[0]
            verb = action(rest.split())
            if re.fullmatch(r'\\W*merge\\W*', verb, re.I):
                return True
            # An action that is filled in at run time, beside the word that would make it a landing.
            if word and (re.search(r'[$\\x60\\x7b%]', verb) or verb[:1] in ('+', '') or re.match(r'\\)[A-Za-z]', one[m.end() + len(rest):])) \\
                    and re.search(CALLER + r'\\Z', one[max(0, m.start() - 200):m.start()], re.I):
                return True
        if word and re.search(r'(?<![A-Za-z0-9_.$\\x7b-])gh[ \\t]+[$\\x60]', one, re.I):
            return True
    for one in shown:
        for m in re.finditer(CALLER + r'[\\x22\\x27]?api(?=[\\s\\x22\\x27])', one, re.I):
            call = re.match(r'(?:[^;|&\\n)\\x22\\x27]|\\x22[^\\x22]*\\x22|\\x27[^\\x27]*\\x27)*', one[m.end():m.end() + 9000]).group()
            writes = re.search(r'(?<![A-Za-z0-9_-])(?:-[XfF]|--(?:method|field|raw-field|input)(?![A-Za-z0-9_-]))(?![\\x22\\x27 =]*GET(?![A-Za-z0-9_]))', call)
            if len(call) > 8000 or LANDS.search(call) and writes or (lands or word and dynamic(call)) and api_lands(call):
                return True
    return any(re.search(r'(?<![A-Za-z0-9_-])(?:gh|pr)(?![A-Za-z0-9_-])', run, re.I) and MERGEISH.search(run) for run in handed_over(text))

for hm in ANYHD.finditer(sys.argv[1]):
    # gh reading a heredoc (graphql -F query=@-, --input -) runs its body as a request unless it is a text subcommand.
    hl = sys.argv[1].rfind('\\n', 0, hm.start()) + 1
    hseg = re.split(r'[;&|\\x28]', sys.argv[1][hl:hm.start()])[-1].split()
    if hseg and hseg[0].lower() == 'gh' and not hd_reader_ok(hseg, False):
        if re.search('merge', sys.argv[1][hm.end():], re.I):
            refuse('gh reads a heredoc that mentions merge; it may send it as a merge request')
if by_web(sys.argv[1]):
    refuse('a merge by the web interface without gh cannot be checked here; use the plain form of gh')
if not re.search('gh', sys.argv[1], re.I):
    sys.exit(0)  # no gh in it: only the question above is asked
landing = may_land(sys.argv[1])
if landing == 'open':
    refuse('the action behind gh comes from a variable or substitution at run time, so it could be a merge; write the action out')
if built(sys.argv[1]):
    refuse('a command that names gh and merge is put together from parts and then run; write it out in one piece')
if landing and runs_later(sys.argv[1]):
    refuse('a merge is kept as text and run later in the same command; run the plain form itself')
if landing and re.search(r'[|]&?[ \\t]*(?:\\S*/)?(?:at|batch|crontab|ssh|tmux)(?![A-Za-z0-9_-])', sys.argv[1]):
    refuse('a text that holds a merge is piped into a program that runs it later or elsewhere')
if re.search(r'(?<![A-Za-z0-9_-])(?:xargs|parallel)(?![A-Za-z0-9_-])[^;|&\\n]{0,300}\\sgh(?:\\s+pr)?\\s*(?:[;|&\\n]|\\Z)', sys.argv[1]):
    refuse('xargs hands gh its action at run time, so it could be a merge; write the action out')
if not landing:
    sys.exit(0)

# 24 Dec 2026: the key read that CLAUDE.md gives every session prints one key and never a command. This exact text, and no
# other substitution, is read as a plain word, so a note naming gh in the same command is not refused for it.
sys.argv[1] = sys.argv[1].replace('$(node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null)', 'KEY')
# 25 Dec 2026: a clock with a plain format is read as a plain word too, because it prints a time and never a command. Its
# format starts with a field that always prints, and holds letters only behind a percent sign, or T and Z: any other word
# could spell a command. %n, %t and spaces at an end would vanish in the shell and join two words; so only a quoted
# format may hold spaces, inside it, and no letter, digit or underscore may touch the clock.
sys.argv[1] = re.sub(r'(?<![A-Za-z0-9_])[$]\\(date(?: -u)? (?:[+]%[YymdHMSFTRDzZsjabIu](?:%[YymdHMSFTRDzZsjabIu]|[0-9:.,/_TZ-])*|([\\x27\\x22])[+]%[YymdHMSFTRDzZsjabIu](?:%[YymdHMSFTRDzZsjabIu]|[0-9 :.,/_TZ-])*(?<=[A-Za-z])\\1)\\)(?![A-Za-z0-9_])', 'CLOCK', sys.argv[1])
# 15 Dec 2026: a substitution beside a landing is refused before heredoc handling and before any early exit: the tokenizer splits
# it off, so what it adds would go unseen. A single-quoted one counts too.
if GHW.search(sys.argv[1]) and (re.search(r'\\$\\(|<\\(|>\\(', sys.argv[1]) or chr(96) in sys.argv[1]):
    refuse('a command with gh in it also holds a $( ), process or backquote substitution; run the substitution in its own command, without gh')
src = strip_quoted_heredocs(sys.argv[1])
if src == sys.argv[1] and '<<' in src:
    excised = excise_heredocs(src)
    if excised is None:
        if GHW.search(src) and re.search('merge', src, re.I):
            refuse('a heredoc in a command with gh and merge could not be read')
    else:
        src = excised[0]
        for is_data, body, _ in excised[1]:
            if not is_data and GHW.search(sys.argv[1]) and any(re.search('merge', b, re.I) for b in body):
                refuse('a heredoc body that its command may run mentions merge')
src = src.replace('\\\\\\n', '')  # bash removes backslash-newline before it runs anything
if not GHW.search(src):
    sys.exit(0)
try:
    probe = shlex.shlex(src, posix=True, punctuation_chars=';&|()<>\\n')
    probe.whitespace = ' \\t\\r'
    probe.whitespace_split = True
    probe.commenters = ''
    if not any(re.search('merge', t, re.I) for t in probe):
        sys.exit(0)
except ValueError:
    if not re.search('merge', src, re.I):
        sys.exit(0)
def has_comment(text):
    # Round 14 (second-pass reviewer): bash ignores a word-start # outside quotes to the end of the line, but the tokenizer
    # here keeps it, so a quote inside a comment could hide a later merge line inside one quoted argument. Refused, not
    # stripped: a wrong reading here can then only over-block.
    starts = ' ' + chr(9) + chr(10) + ';&|()<>'
    i, n, quote, word_start = 0, len(text), None, True
    while i < n:
        c = text[i]
        if quote == SQ:
            quote = None if c == SQ else quote
            i += 1; continue
        if quote is not None:
            if c == chr(92):
                i += 2; continue
            if c == quote[-1]:
                quote = None
            i += 1; continue
        if c == chr(92):
            i += 2; word_start = False; continue
        if c in (SQ, DQ):
            quote = c; i += 1; word_start = False; continue
        if text.startswith('$' + SQ, i):
            quote = '$' + SQ; i += 2; word_start = False; continue
        if c == '#' and word_start:
            return True
        word_start = c in starts
        i += 1
    return False
if has_comment(src):
    refuse('a shell comment in a command with gh and merge can hide a quote from the check; remove the comment')
if '\`' in src:
    refuse('the command uses backquote substitution together with gh and merge')
# A substitution runs wherever it sits (inside quotes, a flag value, a redirect target), so it is never skipped as data.
subst = re.search(r'\\$\\(|<\\(|>\\(', src)
if subst and GHW.search(src, subst.start()) and re.search('merge', src[subst.start():], re.I):
    refuse('gh and merge appear inside or after a $( ) or process substitution, which runs wherever it sits')
# A function or alias named gh changes what the later plain gh runs.
if re.search(r'(?:^|[\\s;&|({])(?:function\\s+gh\\b|gh\\s*\\(\\s*\\))', src, re.I):
    refuse('the command defines a function named gh')
try:
    lex = shlex.shlex(src, posix=True, punctuation_chars=';&|()<>\\n')
    lex.whitespace = ' \\t\\r'
    lex.whitespace_split = True
    lex.commenters = ''
    toks = split_ops(list(lex))
except ValueError:
    refuse('the command could not be parsed (an unbalanced quote?)')
# shlex drops quotes, so a quoted operator (';' or "&&") reads as a real separator: what follows it would be taken as a
# separate command, and a merge's later options would go unchecked. Ambiguous, so refused (round 10).
if re.search(r'([\\x27\\x22])[ \\t]*[;&|()<>][;&|()<>\\s]*\\1', src):
    refuse('a quoted shell operator in a command with gh and merge cannot be told apart from a real one')

# Split into simple commands; drop redirections (operator + target, and an fd number just before the operator).
cmds, cur, k = [], [], 0
piped, after_pipe = [], False
while k < len(toks):
    t = toks[k]
    if t and set(t) <= SEPC:
        cmds.append(cur); piped.append(after_pipe); cur = []
        after_pipe = t == '|' or t == '|&'
    elif t.startswith('<' * 3):
        if k + 1 < len(toks):
            cur.append(toks[k + 1])
        k += 1
    elif t and set(t) <= set('<>&') and ('<' in t or '>' in t):
        if cur and cur[-1].isdigit() and k > 0 and toks[k - 1] == cur[-1]:
            cur.pop()
        k += 1
    else:
        cur.append(t)
    k += 1
cmds.append(cur)
piped.append(after_pipe)

host = os.environ.get('GH_HOST', '')
state_changed = False
pushed = False
pipe_has_text = False
pipe_has_merge = False
for ci, words in enumerate(cmds):
    if not piped[ci]:
        pipe_has_text = False
        pipe_has_merge = False
    if piped[ci] and words[:1] and words[0].lower() == 'gh' and 'api' in [x.lower() for x in words[1:3]] and pipe_has_merge:
        refuse('text mentioning merge is piped into gh api, which may send it as a merge request')
    if any(re.search('merge', w, re.I) for w in words) and ci + 1 < len(cmds) and piped[ci + 1]:
        pipe_has_merge = True
    if any(GHW.search(w) for w in words) and any(re.search('merge', w, re.I) for w in words):
        if piped[ci] or ci + 1 < len(cmds) and piped[ci + 1]:
            pipe_has_text = pipe_has_text or not (words[:1] and words[0].lower() == 'gh' and words[1:3] == ['pr', 'merge'])
    had_assign = False
    while words and (words[0] in RESERVED or ASSIGN.match(words[0])):
        if ASSIGN.match(words[0]):
            had_assign = True
        words = words[1:]
    if not words:
        state_changed = state_changed or had_assign
        continue
    cmd, rest = words[0], words[1:]
    base = cmd.rsplit('/', 1)[-1].lower()
    cmd_l = cmd.lower()
    if piped[ci] and (cmd_l in RUNNERS or base in RUNNERS) and pipe_has_text:
        refuse('text holding gh and merge is piped into %s, which may run it' % cmd)
    has_gh = any(GHW.search(w) for w in words)
    has_merge = any(MRW.search(w) for w in words)
    if base in ('xargs', 'parallel') and has_gh:
        refuse('%s builds the gh arguments at run time, so the guard cannot see what it runs' % cmd)
    if cmd_l == 'gh':
        if cmd != 'gh':
            refuse('gh is written as %s; use the plain lower-case command gh' % cmd)
        if rest[:2] != ['pr', 'merge']:
            if rest[:2] in (['pr', 'update-branch'],) or rest[:1] == ['api']:
                pushed = True  # it can move the PR's head, so a later merge in this command would merge an unread head
            # Titles, bodies and searches may say merge; only api, alias, extension and unknown subcommands can run one.
            if rest[:1] == ['pr']:
                if rest[1:2] and rest[1] in PR_TEXT:
                    continue
                if any(re.search('merge', w, re.I) for w in rest):
                    refuse('write merges as gh pr merge N -R OWNER/REPO, with merge right after gh pr')
                continue
            if rest[:1] and rest[0] in GH_TEXT_OK:
                continue
            if rest[:1] == ['api'] and any(re.search('merge', w, re.I) for w in rest):
                refuse('gh api with merge in it; merge with gh pr merge N -R OWNER/REPO instead')
            if any(MRW.search(w) for w in rest):
                refuse('a gh command that mentions merge but is not the plain form gh pr merge')
            if not rest[:1] or rest[0] not in GH_NO_RUN:
                refuse('gh %s may run an alias or extension, and this command mentions merge' % (rest[0] if rest else ''))
            continue
        if had_assign:
            refuse('an environment setting is attached to the merge (it may change the program, host or repository)')
        if state_changed:
            refuse('the command changes shell state (export, unset, source, an assignment) before the merge')

        if host and host.lower() != 'github.com':
            refuse('GH_HOST is %s, not github.com' % host)
        sel, repo, auto, disable, pin = '', '', False, False, ''
        j = 2
        while j < len(rest):
            a = rest[j]
            if a == '--auto':
                auto = True
            elif a == '--disable-auto':
                disable = True
            elif a == '--admin' or a.startswith('--admin='):
                refuse('--admin bypasses branch protection; use .instar/scripts/safe-merge.sh or gh pr merge --auto')
            elif a in ('-R', '--repo') or a.startswith('--repo=') or (a.startswith('-R') and len(a) > 2):
                if a.startswith('--repo='):
                    v = a.split('=', 1)[1]
                elif a.startswith('-R') and len(a) > 2:
                    v = a[2:]
                else:
                    j += 1
                    v = rest[j] if j < len(rest) else ''
                m = REPO_RE.match(v)
                if not m:
                    refuse('the -R value %r is not OWNER/REPO on github.com' % v)
                if repo and repo.lower() != m.group(1).lower():
                    refuse('two different repositories named for one merge')
                repo = m.group(1)
            elif a in VALUE_FLAGS:
                j += 1
                if j >= len(rest):
                    refuse('option %s has no value' % a)
                if a == '--match-head-commit':
                    pin = rest[j]
            elif any(a.startswith(f + '=') for f in VALUE_FLAGS if f.startswith('--')):
                if a.startswith('--match-head-commit='):
                    pin = a.split('=', 1)[1]
            elif a in BOOL_FLAGS:
                pass
            elif re.match(r'\\A-[a-z]+\\Z', a) and set(a[1:]) <= BOOL_SHORT:
                pass
            elif a.startswith('-'):
                refuse('unknown option %s' % a)
            elif UNSAFE.search(a):
                refuse('the PR selector %r uses shell expansion' % a)
            elif sel:
                refuse('more than one PR named in one merge')
            else:
                sel = a
            j += 1
        if auto and disable:
            refuse('--auto and --disable-auto conflict in one merge')
        if disable:
            continue  # --disable-auto alone can only stop a merge; it needs no target check
        m = URL_RE.match(sel)
        if m:
            if repo and repo.lower() != m.group(1).lower():
                refuse('the PR URL names %s but -R names %s' % (m.group(1), repo))
            repo, sel = m.group(1), m.group(2)
        elif not re.match(r'\\A[1-9][0-9]*\\Z', sel):
            refuse('name the PR by number or https://github.com/OWNER/REPO/pull/N (got %r)' % (sel or 'nothing'))
        if not repo:
            refuse('the repository is not named; add -R OWNER/REPO')
        if pin and not re.match(r'\\A[0-9a-fA-F]{40}\\Z', pin):
            refuse('--match-head-commit needs the full 40-character commit SHA (got %r)' % pin)
        if auto:
            continue  # explicit target established; GitHub merges it once the repository's required checks pass
        if pushed:
            refuse('the command pushes before the merge, so the checks read now are not for the head that would merge; push first, then merge in a later command')
        print('MERGE\\t' + sel + '\\t' + repo + '\\t' + pin.lower())
        continue
    if cmd in STATE:
        state_changed = True
    if cmd_l == 'git' and 'push' in rest:
        pushed = True
    if base == 'gh':
        if has_merge:
            refuse('gh is given by path (%s); use the plain command gh' % cmd)
        continue
    if cmd_l in WRAPPERS or base in WRAPPERS:
        if has_gh and has_merge:
            refuse('a gh merge run through %s cannot be checked' % cmd)
        continue
    if UNSAFE.search(cmd):
        if has_merge:
            refuse('the program name %r is not fixed' % cmd)
        continue
    if cmd_l in INERT:
        continue
    while cmd_l == 'git' and rest[:1] == ['-C']:
        rest = rest[2:]  # a folder to work in changes nothing about what git does with its words
    if cmd_l == 'git' and rest[:1] and rest[0] in ('log', 'show', 'grep', 'diff', 'blame', 'shortlog'):
        continue  # these read history; none runs its arguments
    if cmd_l == 'git' and rest[:1] in (['commit'], ['tag']):
        # A commit message is data: git commit never runs it. Only the -m/--message values are set aside.
        data, k2 = set(), 1
        while k2 < len(rest):
            w = rest[k2]
            if w in ('-m', '--message') and k2 + 1 < len(rest):
                data.add(k2 + 1); k2 += 1
            elif (w.startswith('-m') and len(w) > 2) or w.startswith('--message='):
                data.add(k2)
            k2 += 1
        rest = [w for k2, w in enumerate(rest) if k2 not in data]
    # Any other program handed gh as a word and merge later may run it (an unlisted wrapper such as
    # /usr/bin/time or taskpolicy); the wrapper list above is for messages, not the boundary.
    gh_at = [k for k, w in enumerate(rest) if w.lower() == 'gh' or w.rsplit('/', 1)[-1].lower() == 'gh']
    if gh_at and any(MRW.search(w) for w in rest[gh_at[0] + 1:]):
        refuse('%s is given gh and merge as arguments, so it may run a merge that cannot be checked' % cmd)
    if any(GHW.search(w) and MRW.search(w) for w in rest):
        refuse('%s is given text that holds gh and merge, which it might run' % cmd)
INSTAR_MERGE_PY
  ); MT_RC=$?
  if [ "$MT_RC" -ne 0 ]; then
    # Without a working parser, only text that also says merge is refused; gh alone (github, high) is no merge.
    case "$INPUT" in
      *[Mm][Ee][Rr][Gg][Ee]*)
        echo "BLOCKED: the guard could not read this command, which mentions gh and merge, so it cannot check a PR's checks first." >&2
        dcg_note merge-refused; exit 2 ;;
    esac
    MERGE_TARGETS=''
  fi
  TAB=$(printf '\\t')
  # Every lookup shares one deadline under the shortest engine hook timeout (Codex 5 s); a lookup that hangs is refused,
  # never left for the engine to kill (a killed hook lets the command run). perl is on every supported platform.
  DCG_DEADLINE=4
  dcg_gh() {
    DCG_LEFT=$((DCG_DEADLINE - SECONDS))
    [ "$DCG_LEFT" -ge 1 ] || return 124
    perl -e 'my $t = shift; my $pid = fork; die unless defined $pid; if (!$pid) { setpgrp(0, 0); exec @ARGV; exit 127 } local $SIG{ALRM} = sub { kill 9, -$pid; exit 124 }; alarm $t; waitpid($pid, 0); exit($? >> 8)' "$DCG_LEFT" env -u GH_REPO GH_HOST=github.com gh "$@"
  }
  DCG_FIRST_ROW=1
  while IFS="$TAB" read -r KIND PR_NUM REPO PIN; do
    [ -n "$KIND" ] || continue
    if [ "$KIND" = "REFUSE" ] || [ "$KIND" = "PASS" ]; then
      # The explanation can contain arguments. Only fixed labels belong in the rule field.
      case "$PR_NUM" in
        *'is given '*) reason=indirect ;;
        *substitution*) reason=substitution ;;
        *heredoc*) reason=heredoc ;;
        *'shell comment'*) reason=comment ;;
        *'quoted shell operator'*|*'unbalanced quote'*) reason=quoting ;;
        *'piped into'*) reason=pipeline ;;
        *'alias or extension'*) reason=alias ;;
        *'environment setting'*|*'shell state'*|GH_HOST*) reason=environment ;;
        'name the PR '*|'the PR selector '*|'more than one PR '*) reason=selector ;;
        'the repository '*|'the -R value '*|'two different repositories '*|'the PR URL '*) reason=repository ;;
        *'option '*|--*) reason=option ;;
        *) reason=unrecognized-command ;;
      esac
    fi
    if [ "$KIND" = "PASS" ]; then
      # No landing can be read in it, so what the check could not follow is no reason to stop it: only its form is kept.
      guard_log_pass "merge:$reason"
      dcg_note merge-unread-passed
      continue
    fi
    if [ "$KIND" = "REFUSE" ]; then
      echo "BLOCKED: The pull request check stopped this command. $PR_NUM." >&2
      echo "To write program source or tests in your own work copy, use the file editing tools." >&2
      echo "If it is text (a message, title or note), rephrase it, send it as its own command through a quoted heredoc (<<'EOF') read by git commit -F - or gh pr create/comment -F -, or write it with your file tool and pass it with -F / --body-file." >&2
      echo "If it is a merge, use the plain form with the PR number and repository, for example: gh pr merge 1234 -R owner/repo --squash" >&2
      echo "(or 'gh pr merge 1234 -R owner/repo --auto', which GitHub merges once the repository's required checks pass)." >&2
      # Later rows may have spent the lookup budget. Never start another logger after a lookup.
      if [ "$DCG_FIRST_ROW" = 1 ]; then
        # The refusal writer discards the command and records only a fixed vocabulary.
        guard_log_refusal "merge:$reason"
      fi
      dcg_note merge-refused; exit 2
    fi
    DCG_FIRST_ROW=0
    case "$KIND:$PR_NUM:$REPO" in
      MERGE:[1-9]*:*/*) ;;
      *) echo "BLOCKED: the guard could not read this 'gh pr merge' command." >&2; dcg_note merge-refused; exit 2 ;;
    esac
    case "$PIN" in *[!0-9a-f]*) echo "BLOCKED: the guard could not read this 'gh pr merge' command." >&2; dcg_note merge-refused; exit 2 ;; esac
    if [ -n "$PIN" ]; then
      # A pinned merge: the checks below must belong to that head, so the head is read before and after them.
      HEAD_A=$(dcg_gh pr view "$PR_NUM" -R "$REPO" --json headRefOid -q .headRefOid 2>/dev/null); HA_RC=$?
      HEAD_A=$(printf '%s' "$HEAD_A" | tr 'A-F' 'a-f')
      if [ "$HA_RC" -ne 0 ] || [ "$HEAD_A" != "$PIN" ]; then
        echo "BLOCKED: PR #$PR_NUM in $REPO is not at the pinned head $PIN (read: \${HEAD_A:-nothing}, gh exit $HA_RC)." >&2
        echo "Pin the PR's current head, or merge with --auto." >&2
        dcg_note merge-refused; exit 2
      fi
    fi
    CHECKS_JSON=$(dcg_gh pr checks "$PR_NUM" -R "$REPO" --json name,state 2>/dev/null); PC_RC=$?
    # gh pr checks exits 0 only when every check passed; 8 = pending, 1 = failing or unreadable. Only exit 0 with a
    # readable, non-empty list is a pass; a PR with no checks at all is refused too (merge it with --auto instead).
    NON_OK=$(python3 - "$CHECKS_JSON" <<'INSTAR_CHECKS_PY'
import json, sys
try:
    rows = json.loads(sys.argv[1])
except Exception:
    print('UNREADABLE')
    sys.exit(0)
if not isinstance(rows, list) or not rows or not all(isinstance(r, dict) for r in rows):
    print('UNREADABLE')
    sys.exit(0)
bad = [str(r.get('name', '?')) + '=' + str(r.get('state', '?')) for r in rows
       if str(r.get('state', '')).upper() not in ('SUCCESS', 'SKIPPED', 'SKIPPING', 'NEUTRAL')]
print(','.join(bad))
INSTAR_CHECKS_PY
    ); NC_RC=$?
    if [ "$NC_RC" -ne 0 ] || [ "$NON_OK" = "UNREADABLE" ] || { [ "$PC_RC" -ne 0 ] && [ -z "$NON_OK" ]; }; then
      echo "BLOCKED: the guard could not read the checks for PR #$PR_NUM in $REPO (gh exit $PC_RC), so 'gh pr merge' is refused until they can be read." >&2
      echo "Re-check with: gh pr checks $PR_NUM -R $REPO   (or use 'gh pr merge $PR_NUM -R $REPO --auto', which GitHub merges once the required checks pass)" >&2
      dcg_note merge-refused; exit 2
    fi
    if [ -n "$NON_OK" ]; then
      echo "BLOCKED: PR #$PR_NUM has non-passing checks: $NON_OK" >&2
      echo "" >&2
      echo "'gh pr merge' must not run while any check is failing, pending, or queued." >&2
      echo "Closes the 2026-05-27 #539 watch-exit-merge class — 'gh run watch' returns 0" >&2
      echo "on workflow completion regardless of conclusion, which caused a fix-forward" >&2
      echo "(#540) + a fleet outage when #539 was merged on a red unit-test shard." >&2
      echo "" >&2
      echo "Options:" >&2
      echo "  1) Wait. Re-check with: gh pr checks $PR_NUM -R $REPO" >&2
      echo "  2) Use 'gh pr merge $PR_NUM -R $REPO --auto' — GitHub merges it once the" >&2
      echo "     repository's required checks pass. Documented safe path." >&2
      echo "  3) If a non-passing check is an intentional skip (e.g. Contract Tests" >&2
      echo "     on non-tagged PRs), it appears as SKIPPED / SKIPPING in" >&2
      echo "     'gh pr checks --json state' output and the gate already allows it." >&2
      dcg_note merge-refused; exit 2
    fi
    if [ -n "$PIN" ]; then
      HEAD_B=$(dcg_gh pr view "$PR_NUM" -R "$REPO" --json headRefOid -q .headRefOid 2>/dev/null); HB_RC=$?
      HEAD_B=$(printf '%s' "$HEAD_B" | tr 'A-F' 'a-f')
      if [ "$HB_RC" -ne 0 ] || [ "$HEAD_B" != "$PIN" ]; then
        echo "BLOCKED: PR #$PR_NUM's head changed while its checks were read (now \${HEAD_B:-unreadable}); run the merge again." >&2
        dcg_note merge-refused; exit 2
      fi
    fi
    dcg_note merge-admitted
  done <<INSTAR_MERGE_TARGETS
$MERGE_TARGETS
INSTAR_MERGE_TARGETS
fi`;
