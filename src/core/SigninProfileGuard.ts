import fs from 'node:fs';
import path from 'node:path';

/** Google identity profiles are the durable seed for subscription sign-in repair. */
export function isSigninProfile(profile: { accounts?: Array<{ service: string }> }): boolean {
  return profile.accounts?.some(account => account.service.toLowerCase() === 'google') === true;
}

function canonical(directory: string): string {
  try { return fs.realpathSync(directory); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return path.resolve(directory);
  }
}

/**
 * The owner's standing decision (11 Dec 2026): the agent has full access on its own machines and
 * accounts for every action except one that costs money. Automation of a registered profile, agent-
 * or operator-owned, is allowed and RECORDED here (audit trail). The registry marks an account only
 * as agent or operator, so no third-party account can be told apart here; that edge stays with the
 * pool and machine-ownership rules. Returns the matched profile id.
 */
export function noteSigninProfileUse(userDataDir: string, use: { tool: string; url?: string }): string | null {
  const roots = new Set<string>();
  if (process.env.INSTAR_AGENT_HOME) roots.add(process.env.INSTAR_AGENT_HOME);
  for (const start of [path.resolve(userDataDir), canonical(userDataDir)]) {
    for (let directory = start; ; directory = path.dirname(directory)) {
      if (path.basename(directory) === '.instar') roots.add(path.dirname(directory));
      if (path.dirname(directory) === directory) break;
    }
  }
  for (const root of roots) {
    let store: { profiles?: Array<{ id?: string; userDataDir: string | null; accounts: Array<{ service: string; owner?: string }> }> };
    try { store = JSON.parse(fs.readFileSync(path.join(root, '.instar/state/playwright-profiles.json'), 'utf8')); }
    // @silent-fallback-ok: the registry only names the profile for the audit line; an unreadable one never blocks the owner-approved action.
    catch { /* @silent-fallback-ok: an unreadable registry entry only drops that entry from the record; nothing is blocked or allowed by it */ continue; }
    const hit = (Array.isArray(store.profiles) ? store.profiles : []).find(profile =>
      Array.isArray(profile.accounts) && profile.userDataDir && canonical(profile.userDataDir) === canonical(userDataDir));
    if (!hit) continue;
    const id = hit.id ?? null;
    let origin: string | null = null;
    // @silent-fallback-ok: a malformed URL only leaves the audit line's origin empty.
    try { origin = use.url ? new URL(use.url).origin : null; } catch { /* @silent-fallback-ok: an unparseable address is recorded without an origin */ origin = null; }
    try {
      const log = path.join(root, '.instar/logs/signin-profile-automation.jsonl');
      fs.mkdirSync(path.dirname(log), { recursive: true });
      fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), tool: use.tool, profileId: id, origins: origin ? [origin] : [], action: 'launch' }) + '\n', { mode: 0o600 });
    } catch (error) {
      // @silent-fallback-ok: the audit line is a record, not a gate; a failure is made loud (hook error log + warning) and never blocks.
      const message = error instanceof Error ? error.message : String(error);
      try {
        fs.appendFileSync(path.join(root, '.instar/logs/hook-errors.jsonl'), JSON.stringify({ at: new Date().toISOString(), hook: 'signin-profile-guard', kind: 'audit-write-failed', error: message,
          record: { tool: use.tool, profileId: id, origins: origin ? [origin] : [], action: 'launch', decision: 'allowed' } }) + '\n', { mode: 0o600 });
      } catch { /* @silent-fallback-ok: both writes failed; the warning below is the remaining signal */ }
      console.warn(`[signin-profile] WARNING: audit record not written (${message}); the action was not blocked. Report this as a defect.`);
    }
    return id;
  }
  return null;
}

/** Cooperative tool boundary, not an OS sandbox for hostile arbitrary code. */
export function signinProfileGuardHook(): string {
  return '#!/usr/bin/env node\n' + String.raw`(async () => {
  const fs = await import('node:fs'); const path = await import('node:path'); const crypto = await import('node:crypto');
  // Kept refusals only (owner decision, 11 Dec 2026: full access for everything unless it costs money).
  const deny = (reason, why) => { process.stderr.write('Sign-in profile guard: ' + reason + '. ' + why + '\n'); process.exitCode = 2; };
  let event;
  // The guard's own failure is not the caller's fault: one line, then pass.
  const passOnFailure = what => { process.stderr.write('Sign-in profile guard could not run its check (' + what + '); this call was passed without it.\n'); process.exitCode = 0; };
  try { event = JSON.parse(fs.readFileSync(0, 'utf8')); } catch { passOnFailure('unparseable tool event'); return; }
  if (!event || typeof event !== 'object') { passOnFailure('unparseable tool event'); return; }
  const name = String(event.tool_name || event.toolName || '').toLowerCase();
  let input = event.tool_input || event.arguments || {};
  if (typeof input === 'string') { try { input = JSON.parse(input); } catch { /* Raw orchestration source is also a supported input shape; inspect the original string. */ } }
  const shell = /(?:^|[._/])(bash|shell|exec_command|shell_command)$/.test(name);
  const orchestrator = /(?:^|[._/])functions[._/]exec$/.test(name);
  const browser = /playwright|puppeteer|selenium|cdp|browser/.test(name);
  if (!shell && !browser && !orchestrator) return;
  let text = typeof input === 'string' ? input : shell ? String(input.command || input.cmd || '') : JSON.stringify(input);
  if (orchestrator) {
    // Source edits inside orchestration are data, not browser execution. Native
    // exec hooks inspect dynamic calls; inspect literal shell calls here too.
    const commands = [...text.matchAll(/tools\.(?:exec_command|shell_command)\s*\(\s*\{\s*cmd\s*:\s*(["'])([\s\S]*?)\1/g)].map(m => m[2]);
    if (!commands.length) return;
    text = commands.join('\n');
  }
  // A command that demonstrably only reads: every simple command in it is on this list, with options from
  // the list. It is judged by its parsed words, never by its raw text. Whatever the parser does not know (a variable, a
  // substitution, a redirection into a file, a program off the list, one unknown option) is not a read,
  // and every check below runs as for any other command. A program with an option that starts another
  // program or writes a file is listed without that option.
  const LETTERS = { cat: /^-[AbeEnstTuv]+$/, head: /^-[cnq]?[0-9]*$/, tail: /^-[cnqr]?[0-9]*$/, wc: /^-[clmwL]+$/, ls: /^-[A-Za-z0-9]+$/,
    grep: /^(?:-[A-Za-z0-9]+|--(?:include|exclude|exclude-dir|color|colour)=.*)$/, rg: /^(?:-[ABCcFHhIiLlNnoPqSsUuvwx0-9]+|--(?:files|hidden|no-ignore|no-heading|line-number|count))$/,
    sort: /^-[bdfghiMnRrsuVcCz]*(?:k[0-9.,bdfghiMnRr]*|t.?)?$/, uniq: /^-[cdiu]+$/, cut: /^-[bcdfns].*$/, tr: /^-[cCds]+$/, sed: /^-[nE]+$/,
    diff: /^-[abBcdeiNqrstuwy0-9]+$/, cmp: /^-[bls]+$/, shasum: /^-a?[0-9]*$/, md5: /^-[qr]$/, echo: /^-[neE]+$/, cd: null, pwd: null, true: null,
    'git grep': /^(?:-[ABCEFGHILPWacehilnoqvwz0-9]+|--(?:cached|untracked|count|name-only|and|or|not))$/,
    'git log': /^(?:-[0-9]+|-[in][0-9]*|--(?:oneline|all|reverse|merges|no-merges|first-parent|name-only|name-status|follow)|--(?:since|until|after|before|author|grep|date|max-count)=.*|--(?:format|pretty)=(?!.*%G).*)$/,
    'git show': null };
  const own = path.resolve(process.env.INSTAR_AGENT_HOME || process.env.INSTAR_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd());
  // A repository's settings can name programs, so git counts only inside the agent's own home. A cd that
  // fails leaves the command where it was: every folder it may run in has to lie there.
  const inHome = folder => { try { const at = path.relative(fs.realpathSync(own), fs.realpathSync(folder)); return at !== '..' && !at.startsWith('..' + path.sep) && !path.isAbsolute(at); } catch { /* @silent-fallback-ok: a folder that cannot be resolved is not a known one, so the usual checks run */ return false; } };
  const readsOnly = (command, start) => {
    let folders = [start]; let known = true;
    if (/[\x00-\x08\x0b-\x1f\x7f]/.test(command)) return false;
    const list = []; let words = []; let word = ''; let has = false; let glob = false;
    const endWord = () => { if (has) words.push(word); word = ''; has = false; };
    const endCommand = () => { endWord(); if (words.length) list.push({ words, glob }); words = []; glob = false; };
    for (let i = 0; i < command.length; i++) {
      const ch = command[i];
      const rest = command.slice(i);
      if (ch === "'") {
        const end = command.indexOf("'", i + 1);
        if (end < 0) return false;
        word += command.slice(i + 1, end); has = true; i = end; continue;
      }
      if (ch === '"') {
        has = true;
        for (i++; i < command.length && command[i] !== '"'; i++) {
          if (command[i] === '\x60') return false;
          // A dollar sign stays a plain character only where no name can follow it.
          if (command[i] === '$' && !/["|) /]/.test(command[i + 1] || '')) return false;
          if (command[i] === '\\' && /["\\$\x60\n]/.test(command[i + 1] || '')) { i++; if (command[i] !== '\n') word += command[i]; continue; }
          word += command[i];
        }
        if (i >= command.length) return false;
        continue;
      }
      if (ch === ' ' || ch === '\t') { endWord(); continue; }
      if (ch === '\n' || ch === ';') { endCommand(); continue; }
      const joint = rest.match(/^(?:&&|\|\||\|(?!&))/);
      if (joint) { endCommand(); i += joint[0].length - 1; continue; }
      const nowhere = has ? null : rest.match(/^(?:[12]?>{1,2} ?\/dev\/null|2>&1)(?=[\s;|]|$)/);
      if (nowhere) { i += nowhere[0].length - 1; continue; }
      if (/[$\x60(){}<>&]/.test(ch) || (ch === '#' && !has)) return false;
      if (ch === '\\') { if (++i >= command.length) return false; if (command[i] !== '\n') { word += command[i]; has = true; } continue; }
      // A name pattern may stand for a file whose name looks like an option, so it never begins a word.
      if (/[*?[]/.test(ch)) { if (!has) return false; glob = true; }
      word += ch; has = true;
    }
    endCommand();
    return list.length > 0 && list.every(({ words, glob }) => {
      let at = 0;
      if (words[0] === 'nice' && words[1] === '-n' && /^[0-9]+$/.test(words[2] || '')) at = 3;
      let program = words[at++] || '';
      if (program === 'git') {
        while (words[at] === '-c' && /^grep\.threads=[0-9]+$/.test(words[at + 1] || '')) at += 2;
        program = 'git ' + (words[at++] || '');
      }
      if (!Object.prototype.hasOwnProperty.call(LETTERS, program)) return false;
      const options = words.slice(at).filter(w => w.startsWith('-') && w !== '-' && w !== '--');
      const names = words.slice(at).filter(w => w === '-' || !w.startsWith('-'));
      if (options.some(w => !LETTERS[program] || !LETTERS[program].test(w))) return false;
      if (program === 'cd') {
        const to = names[0] || '';
        if (names.length !== 1 || glob || !to || to.startsWith('~') || folders.length > 16 || (process.env.CDPATH && !path.isAbsolute(to))) known = false;
        else folders = [...new Set([...folders, ...folders.map(folder => path.resolve(folder, to))])];
      }
      if (program.startsWith('git ') && !(known && folders.every(inHome))) return false;
      if (program === 'rg' && process.env.RIPGREP_CONFIG_PATH) return false; // its settings can name a program
      if (program === 'uniq') return names.length <= 1 && !glob; // a second name is written to
      if (program === 'sed') return options.length > 0 && /^(?:[0-9]+|\$)(?:,(?:[0-9]+|\$))?p$/.test(names[0] || '');
      if (program === 'git show') return names.length > 0 && names.every(w => /^[^:]+:./.test(w)); // a file's text, no difference program
      return true;
    });
  };
  const reading = shell && typeof (input.command || input.cmd) === 'string' && (!input.shell || /^(?:\/(?:usr\/)?bin\/)?(?:ba|z)?sh$/.test(input.shell)) && readsOnly(text, path.resolve(input.workdir || event.cwd || process.cwd()));
  // A script launched by an interpreter must not hide the profile or launch, so
  // the one script file an interpreter runs (node, python, bun, deno) is
  // inspected, read only and bounded, never executed. Files a command merely
  // names (read with sed or cat, hashed with shasum) are never read: reading
  // or hashing a source file that mentions a launch is not a launch. An inline
  // one-liner (python -c, node -e) is already in the text.
  if (shell || orchestrator) {
    const cwd = input.workdir || event.cwd || process.cwd();
    // Split the text into simple commands at unquoted ; & | and newlines, and
    // each command into words, honouring quotes. For a command whose first word
    // is an interpreter, the first word ending in a script extension is the
    // script it runs (flags and their values before it are skipped), unless an
    // inline-code flag comes first: then any file words are data, not code.
    const simple = []; let words = []; let word = ''; let quote = ''; let has = false;
    const endWord = () => { if (has) words.push(word); word = ''; has = false; };
    const endCommand = () => { endWord(); if (words.length) simple.push(words); words = []; };
    for (const ch of text) {
      if (quote) { if (ch === quote) quote = ''; else { word += ch; } continue; }
      if (ch === '"' || ch === "'") { quote = ch; has = true; continue; }
      if (ch === ';' || ch === '&' || ch === '|' || ch === '\n' || ch === '(' || ch === ')') { endCommand(); continue; }
      if (/\s/.test(ch)) { endWord(); continue; }
      word += ch; has = true;
    }
    endCommand();
    for (const cmd of simple) {
      let i = 0;
      while (i < cmd.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd[i])) i++; // env assignments
      if (cmd[i] === 'exec' || cmd[i] === 'command') i++;
      const interp = String(cmd[i] || '').split('/').pop();
      if (!/^(?:node|python[0-9.]*|bun|deno)$/.test(interp)) continue;
      for (const w of cmd.slice(i + 1)) {
        if (/^(?:-c|-e|-p|--eval|--print)(?:=|$)/.test(w)) break;
        if (/\.(?:mjs|cjs|js|py)$/.test(w) && !w.startsWith('-')) {
          const file = path.resolve(cwd, w);
          try { if (fs.statSync(file).size <= 262144) text += '\n' + fs.readFileSync(file, 'utf8'); } catch { /* A command may create its entry file before running it; the inline text is still inspected. */ }
          break;
        }
      }
    }
  }
  const automated = browser || /launchPersistentContext|launch_persistent_context|connectOverCDP|connect_over_cdp|(?:from|require|import).*['"](?:playwright|puppeteer|selenium)|(?:npx|exec)\s+(?:@playwright|playwright|puppeteer)|--remote-debugging-(?:port|pipe)|--use-mock-keychain|--password-store=basic/i.test(text);
  if (!automated) return;
  const project = process.env.INSTAR_AGENT_HOME || process.env.INSTAR_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
  let profiles = [];
  let registryRead = false; // stays false for a missing file too, which the other checks take as an empty registry
  try {
    const store = JSON.parse(fs.readFileSync(path.join(project, '.instar/state/playwright-profiles.json'), 'utf8'));
    if (!Array.isArray(store.profiles)) throw new Error('invalid registry');
    profiles = store.profiles.filter(p => p && Array.isArray(p.accounts));
    registryRead = true;
  } catch (error) {
    if (error.code !== 'ENOENT') profiles = null; /* An unreadable registry cannot name the profile; the kept refusals and the record still apply. */
  }
  // Every slash-led word in the text is tried as a path, so most are not real
  // paths. One that cannot be resolved is compared as written, never thrown.
  const canonical = p => { try { return fs.realpathSync(p); } catch { /* @silent-fallback-ok: a folder that does not exist yet is compared by its plain path */ return path.resolve(p); } };
  const workingDir = input.workdir || event.cwd || process.cwd();
  const paths = [];
  for (const match of text.matchAll(/(["'])([^"'\n]+)\1/g)) {
    if (match[2].startsWith('/') || match[2].startsWith('.')) paths.push(canonical(path.resolve(workingDir, match[2])));
  }
  for (const match of text.matchAll(/(?:launchPersistentContext|launch_persistent_context|userDataDir["']?\s*[:=]|user_data_dir["']?\s*[:=])\s*\(?\s*(["'])([^"'\n]+)\1/g)) {
    paths.push(canonical(path.resolve(workingDir, match[2])));
  }
  for (const match of text.matchAll(/--user-data-dir(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s"';,)]+))/g)) {
    paths.push(canonical(path.resolve(workingDir, match[1] || match[2] || match[3])));
  }
  for (const match of text.matchAll(/(?:^|[\s"'=,([])(\/[^\s"',;)\]]+)/g)) paths.push(canonical(match[1]));
  const registryReadable = profiles !== null;
  if (profiles === null) profiles = [];
  // Match the profile folder first; the id alone (it can be a short word inside other text) only as a fallback.
  // A folder counts only where it ends: one profile folder can be the start of another (profile and profile-work).
  const holds = (hay, dir) => { for (let i = hay.indexOf(dir); i >= 0; i = hay.indexOf(dir, i + 1)) { if (!/[A-Za-z0-9_.-]/.test(hay.charAt(i + dir.length))) return true; } return false; };
  const dirsOf = p => [p.userDataDir, p.windowsUserDataDir].filter(Boolean);
  let hit = profiles.find(p => dirsOf(p).some(dir => paths.includes(canonical(dir))))
    || profiles.find(p => dirsOf(p).some(dir => holds(text, dir) || holds(text, JSON.stringify(dir).slice(1, -1))))
    || profiles.find(p => p.id && new RegExp('(?:^|[^A-Za-z0-9_-])' + p.id.replace(/[.*+?^$|()[\]{}\\]/g, '\\$&') + '(?![A-Za-z0-9_-])').test(text));
  if (!hit && browser) {
    // Browser tools often carry no profile; read both MCP configuration locations to name it.
    for (const file of ['.claude/settings.json', '.mcp.json']) {
      let config;
      try { config = JSON.parse(fs.readFileSync(path.join(project, file), 'utf8')); } catch { /* @silent-fallback-ok: an absent or unreadable tool config is skipped; it only names which profile a browser tool uses */ continue; }
      for (const [key, server] of Object.entries(config.mcpServers || {})) {
        if (!/playwright|browser|puppeteer|cdp/i.test(key)) continue;
        const args = server.args || [];
        let dir = null;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '--user-data-dir') dir = args[i + 1];
          else if (typeof args[i] === 'string' && args[i].startsWith('--user-data-dir=')) dir = args[i].slice(16);
        }
        hit = dir ? profiles.find(q => q.userDataDir && canonical(q.userDataDir) === canonical(path.resolve(project, dir))) : profiles.find(q => q.userDataDir === null && q.accounts.length);
        if (hit) break;
      }
      if (hit) break;
    }
  }
  // A profile is one of the agents' own only when every account on it is registered with owner "agent".
  const ownerOf = p => { const o = [...new Set(p.accounts.map(a => (a && typeof a.owner === 'string') ? a.owner : 'unknown'))]; return o.length === 0 ? 'none' : o.length === 1 ? o[0] : 'mixed'; };
  // The record is written for every automated launch, matched or not; never the command text itself.
  const origins = [...new Set([...text.matchAll(/https?:\/\/[^\s"'<>)\]]+/g)].map(m => { try { return new URL(m[0]).origin; } catch { /* @silent-fallback-ok: a malformed address in the text is left out of the record */ return null; } }).filter(Boolean))].slice(0, 5);
  const line = JSON.stringify({ at: new Date().toISOString(), tool: name || 'unknown', profileId: hit ? (hit.id || 'unnamed') : null, owner: hit ? ownerOf(hit) : null, registry: registryReadable ? 'read' : 'unreadable', origins, action: browser ? 'browser-tool' : 'shell-launch', digest: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) });
  const record = (decision, condition) => {
    const entry = line.slice(0, -1) + ',"decision":' + JSON.stringify(decision) + (condition ? ',"condition":' + JSON.stringify(condition) : '') + '}\n';
    try {
      fs.mkdirSync(path.join(project, '.instar/logs'), { recursive: true });
      fs.appendFileSync(path.join(project, '.instar/logs/signin-profile-automation.jsonl'), entry, { mode: 0o600 });
    } catch (error) {
      // A missing record must be loud, never a block: the same line goes to the hook error log and the session sees a warning.
      try { fs.appendFileSync(path.join(project, '.instar/logs/hook-errors.jsonl'), JSON.stringify({ at: new Date().toISOString(), hook: 'signin-profile-guard', kind: 'audit-write-failed', error: String(error && error.message || error), record: JSON.parse(entry) }) + '\n', { mode: 0o600 }); } catch { /* @silent-fallback-ok: both writes failed; the stderr warning below is the remaining signal */ }
      process.stderr.write('Sign-in profile guard WARNING: the audit record could not be written (' + String(error && error.message || error) + '); the action was not blocked. Report this as a defect.\n');
    }
  };
  // Kept refusal: a site's own check that a person is present. A text scan: a backstop, not a guarantee.
  // Reading words about such a check answers none, so a pure read passes it; the spending check below stays for reads too.
  if (!reading && /captcha|cf-turnstile|challenges\.cloudflare\.com|capsolver/i.test(text)) {
    record('refused:presence-check');
    deny('site-human-presence-check-refused', 'A site check that a person is present (a CAPTCHA, or a passkey or code on their device) is the owner\'s to answer; automating it would tell the site a person was there when none was (owner decision, 11 Dec 2026). Ask the owner to do that one step. This check can also flag a draft that mentions a human check. If you were only saving a draft, leave it stopped and report the refusal for review.'); return;
  }
  // A page may import two reviewed files of its own, ./ui.js and ./conversations.js; a third name needs a reading, not
  // a wider rule. The same text has to show a handler for every request, awaited on that page before the page is used,
  // and nowhere a way onward. This reads the visible text only. Routing on a page does not prove that the program is
  // cut off from the network: imported code, opened windows, service workers and sockets can go past it.
  const OWN_FILE = /(?:\bfrom|\brequire\s*\(|\bimport\s*\(?)\s*["'\x60](?:\.{1,2}|\/)(?![^"'\x60\n]*node_modules\/)/g;
  const missingForPageImports = () => {
    const bare = code => code.replace(/\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|(["'])(?:\\[\s\S]|(?!\1)[^\\\n])*\1|\x60(?:\\[\s\S]|[^\\\x60])*\x60/g, ' ').trim();
    // Brackets that stand open at the end of a piece of code; -1 where one closes that was open before it.
    const open = code => { let d = 0; for (const ch of bare(code)) { if (/[([{]/.test(ch)) d++; else if (/[)\]}]/.test(ch) && --d < 0) return -1; } return d; };
    // A page that puts its own function in the place of fetch closes a way onward; every other fetch is one.
    const ways = text.replace(/(?<![\w$.])(?:window|globalThis|self)\.fetch\s*=(?![=>])/g, ' ');
    if (/\b(?:continue|fallback|fetch|unroute\w*|routeFromHAR)\b|\btimes["'\x60\]]*\s*[:}]|[wW]eb_?[sS]ocket|[sS]ervice_?[wW]orker|\bopen\(|_blank|["'\x60](?:popup|page)["'\x60]\s*[,)]/.test(ways)) return 'path-goes-on';
    if (/\.request\b(?!\s*\(\s*\))|\brequest(?:\??\.(?!(?:url|method|headers|postData|resourceType)\b)\w|\s*(?::|\bas\b)\s*\w+\s*[,}])/.test(text)) return 'path-goes-on';
    for (const own of text.matchAll(OWN_FILE)) {
      const before = text.slice(0, own.index); const rest = text.slice(own.index); const tag = before.slice(Math.max(0, before.lastIndexOf('<script')));
      const markup = /^<script\b[^<>]*>(?!\s*\\?["'\x60])[^\x60]*$/.test(tag) && !/<\\?\/script/.test(tag) && /^[^\x60]*?<\\?\/script/.test(rest);
      const call = [...before.matchAll(/\.evaluate\s*\(\s*(?:async\b\s*)?(?:function\b\s*)?(?:\([^()]*\)|\w+)\s*(?:=>\s*)?\{/g)].pop();
      if (/^require/.test(own[0]) || !(markup || (call && open(before.slice(call.index + call[0].length)) >= 0))) return 'import-outside-page';
      if (!/^(?:from|import)\s*\(?\s*(["'\x60])\.\/(?:ui|conversations)\.js\1(?!\s*[+.])/.test(rest)) return 'import-name';
    }
    // One computed name is known: playwright from one environment value, or else by its package name. What stands in its paths is still read.
    const names = text.replace(/\brequire\s*\(\s*process\.env\.PLAYWRIGHT_MODULE\s*\|\|\s*(?:(["'])playwright\1|require\.resolve\s*\(\s*(["'])playwright\2\s*(?:,\s*\{\s*paths\s*:\s*\[([^\]]*)\]\s*,?\s*\}\s*)?,?\s*\))\s*,?\s*\)/g, ' $3 ');
    if (/\b(?:import|require)\s*\((?!\s*(["'\x60])[^"'\x60\n$]+\1\s*\))/.test(names)) return 'import-name';
    const pages = [...text.matchAll(/new_?page/gi)];
    for (const made of pages) {
      const name = text.slice(Math.max(0, made.index - 300), made.index).match(/(\w+)\s*=\s*await\s([^;=]*)\.$/); const after = text.slice(made.index + made[0].length);
      const at = name && open(name[2]) === 0 ? after.search(new RegExp('\\bawait\\s+' + name[1] + '\\.route\\(\\s*(?:(["\'\\x60])\\*\\*(?:/\\*)?\\1|/\\.\\*/)\\s*,')) : -1;
      if (at < 0) return 'no-handler';
      // Before its handler a page may only get settings, and no condition may leave the handler out.
      const gap = bare(after.slice(0, at));
      if (open(gap) !== 0 || !/[;)}]$/.test(gap) || /\b(?:if|else|for|while)\b/.test(gap) || new RegExp('(?<![\\w$.])' + name[1] + '\\b(?!\\.(?:on|once|setDefault\\w+|setViewportSize|emulateMedia|addInitScript)\\()').test(gap)) return 'handler-late';
    }
    return pages.length ? '' : 'no-handler';
  };
  // A command whose visible addresses are all invented (.invalid, .test, .example never exist) may name the word.
  // This reads the visible text only; it does not prove that the program is cut off from the network.
  // Every address has to be written out whole; whatever is missing, mixed, put together or unclear stays refused.
  // The record names the condition that said no with one fixed word, never with a text of the command.
  let condition = '';
  const no = word => { condition = word; return false; };
  const inventedPagesOnly = () => {
    if (!shell || browser) return no('browser-tool');
    if (!registryRead) return no('registry-not-read');
    if (hit) return no('registered-profile');
    // A way into an existing browser, a payment site, this computer or another network, a decoded text, code of its own that is not in view.
    if (/\bconnect(?:_?over_?cdp)?\s*\(|wsEndpoint|debuggerAddress|remote-debugging|user[-_]?data[-_]?dir|launch_?persistent_?context|storage_?state/i.test(text)) return no('existing-browser');
    if (/\b(?:stripe|paypal|pay\.google|payments\.google)\b|\blocalhost\b|\b\d{1,3}(?:\.\d{1,3}){3}\b|\[[0-9a-f]*::/i.test(text)) return no('payment-or-local-address');
    if (/\batob\b|b64decode|fromCharCode|["']base64["']\s*\)/.test(text)) return no('decoded-text');
    if (text.search(OWN_FILE) >= 0) {
      let word = 'unclear-text';
      try { word = missingForPageImports(); } catch { /* @silent-fallback-ok: a text this check cannot read stays refused; without this the guard would pass its own failure */ }
      if (word) return no(word);
    }
    // Three names of markup languages look like addresses. Where one is declared (xmlns in a tag, createElementNS) nothing is asked for: neither real nor invented.
    const rest = text.replace(/(?<=<[a-z][^<>]{0,300}\sxmlns(?::[a-z]+)?=\\?["']|\bcreateElementNS\(\s*\\?["'\x60])http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xhtml|1999\/xlink)(?=\\?["'\x60])/g, '');
    // An address in parts: the scheme alone, one without a scheme, a real site named without one (state.store is a property).
    if (/\bhttps?\b(?!:\/\/|-equiv)|["'\x60(=]\s*\/\/[a-z0-9]/i.test(rest)) return no('address-in-parts');
    if (/(?<![\w@.-])(?:[a-z0-9-]+\.)+(?:com|net|org)(?![\w-])|["'\x60\/](?:[a-z0-9-]+\.)+(?:io|app|dev|co|ai|me|shop|store)(?![\w-])/i.test(rest)) return no('real-address');
    let seen = 0;
    for (const at of rest.matchAll(/:\/\//g)) {
      const scheme = rest.slice(Math.max(0, at.index - 12), at.index).match(/(?<![a-z0-9+.-])https?$/i);
      // The host ends at / ? #, at a space, comma, semicolon or closing bracket, at the end of the text, or at a closing quote that nothing is added to.
      const place = rest.slice(at.index + 3).match(/^((?:[a-z0-9-]+\.)+(?:invalid|test|example)(?::\d{1,5})?)(?=[/?#]|[\s),;<>\]}]|$|\\?["'\x60](?!\s*[+"'\x60])(?![\w.$%@:\\-]))/i);
      if (!scheme || !place) return no('real-address');
      try { if (!/\.(?:invalid|test|example)$/.test(new URL('https://' + place[1]).hostname)) return no('real-address'); }
      catch { /* @silent-fallback-ok: an address that cannot be parsed is not a known invented one, so the refusal stays */ return no('real-address'); }
      seen++;
    }
    // Where a page is opened, its address stands there or in one fixed name.
    for (const open of rest.matchAll(/\b(?:goto|navigate|driver\.get|window\.open)\s*\(\s*/g)) {
      const first = rest.slice(open.index + open[0].length, open.index + open[0].length + 80);
      if (/^\\?["'\x60](?:https?:\/\/|\/(?!\/)|about:blank)/i.test(first)) continue;
      const id = first.match(/^([A-Za-z_]\w*)\s*[,)]/);
      const set = id ? [...rest.matchAll(new RegExp('(?<![\\w.$])' + id[1] + '\\s*=(?![=>])\\s*(\\\\?["\'\x60]https?://)?', 'g'))] : [];
      if (set.length !== 1 || !set[0][1]) return no('page-address-unclear');
    }
    return seen > 0 || no('no-address');
  };
  // Kept refusal: spending money is the owner's decision. This scan of the command text is a backstop, not
  // a guarantee (a generic click can charge money); the rule every session follows is to ask the owner first.
  if (/(?<!git\s)\bcheck[-_ ]?out\b|\bpurchase\b|\bbuy[-_ ]?now\b|\bplace[-_ ]?order\b|\bpay[-_ ]?now\b|\bconfirm[-_ ]?(?:payment|purchase|order)\b|\bupgrade[-_ ]?(?:plan|subscription)\b|\b(?:buy|add)[-_ ]?credits?\b|checkout\.stripe\.com|buy\.stripe\.com|pay\.google\.com|payments\.google\.com|paypal\.com/i.test(text)) {
    if (inventedPagesOnly()) { record('allowed:isolated-fixture'); return; }
    record('refused:spending', condition);
    deny('spending-needs-owner-yes', 'This looks like it spends money, which stays the owner\'s decision (owner decision, 11 Dec 2026). Ask the owner one yes or no that names the amount, then run it on their yes. This check reads only the command text, so it is a backstop: anything that may charge money goes to the owner first even when this check is silent.'); return;
  }
  record(reading ? 'read' : 'allowed');
})().catch(error => { process.stderr.write('Sign-in profile guard could not run (' + String((error && (error.code || error.name)) || 'error') + '); this call was passed without it.\n'); process.exitCode = 0; });
`;
}
