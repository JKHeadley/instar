/**
 * One look before the check programs (PreToolUse, matcher `*`).
 *
 * Every check used to be a registration of its own, so each tool call started every check program
 * only for nearly all of them to exit at their first line. This one program reads the call once and
 * starts a check, unchanged and with the same input, only when that check's own first gate can pass.
 *
 * The rule for a condition below: it may be true too often, never false when the check would act.
 * It repeats only the FIRST gate of its check, more loosely. A check without a condition, a call
 * that cannot be read and a condition that throws all start the check.
 *
 * Not behind the look, on purpose: `dangerous-command-guard.sh` (acts on any command) and
 * `telegram-origin-guard.js` (the engine's own record must name it as the program that ran).
 */
export const PRETOOL_LOOK_FILENAME = 'pretool-look.js';

/** The checks behind the look, by the matcher each was registered under. */
export const PRETOOL_LOOK_CHECKS: Readonly<Record<'Bash' | '*', readonly string[]>> = {
  Bash: ['grounding-before-messaging.sh', 'deferral-detector.js', 'self-stop-guard.js', 'external-communication-guard.js',
    'post-action-reflection.js', 'pr-hand-lease-guard.js', 'doorway-scan-guard.js', 'slopcheck-guard.js'],
  '*': ['signin-profile-guard.js', 'standdown-guard.js', 'fold-marker-guard.js'],
};

const SOURCE = String.raw`#!/usr/bin/env node
// One look before the check programs. Source and rules: src/core/PreToolLook.ts in instar.
(async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const checks = __CHECKS__;
  const env = process.env;
  const home = env.INSTAR_AGENT_HOME || env.CLAUDE_PROJECT_DIR || '.';
  const state = (...p) => path.join(home, '.instar', 'state', ...p);
  // Only "there is no such file" proves absence; any other error throws, and the check starts.
  const readOrNull = file => { try { return fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  let tool = null; let cmd = null;
  try {
    const event = JSON.parse(raw.toString('utf8'));
    if (typeof event.tool_name === 'string' && event.tool_name) tool = event.tool_name;
    if (tool === 'Bash' && typeof event.tool_input.command === 'string' && event.tool_input.command) cmd = event.tool_input.command;
  } catch { /* @silent-fallback-ok: an unreadable call starts every check, below */ }

  // May this check act on this command? (c = the command, never empty)
  const mayAct = {
    'grounding-before-messaging.sh': c => !!env.TOOL_INPUT || /telegram-reply|send-email|send-message|\/message|\/reply/.test(c),
    'deferral-detector.js': c => /telegram-reply|send-email|send-message|\/telegram\/reply|slack/i.test(c),
    'self-stop-guard.js': c => /telegram-reply|send-email|send-message|\/telegram\/(?:reply|post-update)|slack/i.test(c),
    'external-communication-guard.js': c => !/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(c) &&
      (/telegram-reply|send-email|sendgrid|mailgun|amazonaws|slack|gh\s+(?:issue|pr|api)/i.test(c) || (/curl/i.test(c) && /-x|-d/i.test(c))),
    'post-action-reflection.js': c => !!(env.INSTAR_SESSION_ID && env.INSTAR_JOB_SLUG) ||
      /git\s+(?:commit|push)|npm\s+publish|\/deploy|instar\s+server\s+restart/i.test(c),
    'pr-hand-lease-guard.js': c => /git/.test(c) && /push/.test(c),
    'doorway-scan-guard.js': () => env.INSTAR_JOB_SLUG === 'doorway-scan',
    'slopcheck-guard.js': c => /(?:npm|yarn|pip3?|cargo)\s+(?:i|install|add)\s/i.test(c),
    'signin-profile-guard.js': c => {
      if (tool !== 'Bash') return /bash|shell|exec|playwright|puppeteer|selenium|cdp|browser/i.test(tool);
      const t = c + '\n' + c.replace(/["']/g, '');
      return /launch_?persistent_?context|connect_?over_?cdp|playwright|puppeteer|selenium|--remote-debugging|--use-mock-keychain|--password-store/i.test(t) ||
        (/node|python|bun|deno/.test(t) && /\.(?:mjs|cjs|js|py)/.test(t)); // it reads the script an interpreter runs
    },
    'standdown-guard.js': () => {
      if (!env.INSTAR_SESSION_NAME || ['Read', 'Glob', 'Grep', 'TodoWrite'].includes(tool)) return false;
      const listed = readOrNull(state('standdown-active.json'));
      return listed !== null && (listed.includes(env.INSTAR_SESSION_NAME) || listed.includes('\\'));
    },
    'fold-marker-guard.js': () => /^[A-Za-z0-9_-]{1,128}$/.test(env.INSTAR_SESSION_ID || '') &&
      readOrNull(state('context-layers', '_fold-markers', env.INSTAR_SESSION_ID + '.json')) !== null,
  };
  const needed = (file, matcher) => {
    if (tool === null) return true;
    if (matcher === 'Bash' && tool !== 'Bash') return false;
    if (tool === 'Bash' && cmd === null) return true;
    try { return mayAct[file](cmd); } catch { return true; } // @silent-fallback-ok: in doubt the check starts
  };
  const start = [];
  for (const matcher of Object.keys(checks)) for (const file of checks[matcher]) if (needed(file, matcher)) start.push(file);
  if (!start.length) return;

  const { spawn } = await import('node:child_process');
  const dir = path.dirname(process.argv[1]);
  // No time limit is added here: each check keeps its own, and the engine's limit covers the whole.
  const run = file => new Promise(resolve => {
    const script = path.join(dir, file);
    const child = file.endsWith('.sh') ? spawn('bash', [script, env.TOOL_INPUT || '']) : spawn(process.execPath, [script]);
    const out = []; const err = [];
    child.stdout.on('data', d => out.push(d));
    child.stderr.on('data', d => err.push(d));
    child.stdin.on('error', () => { /* a check may exit before it reads its input */ });
    child.on('error', e => resolve({ code: 1, out: '', err: file + ': ' + e.message + '\n' }));
    child.on('close', code => resolve({ code: code === null ? 1 : code, out: Buffer.concat(out).toString('utf8'), err: Buffer.concat(err).toString('utf8') }));
    child.stdin.end(raw);
  });
  const results = await Promise.all(start.map(run));

  // A refusal by any check is the refusal of the call.
  const refused = results.filter(r => r.code === 2);
  if (refused.length) { process.stderr.write(refused.map(r => r.err).join('')); process.exitCode = 2; return; }
  process.stderr.write(results.map(r => r.err).join(''));
  const outs = results.filter(r => r.code === 0 && r.out.trim()).map(r => r.out);
  if (outs.length) process.stdout.write(merge(outs));
  else if (results.some(r => r.code !== 0)) process.exitCode = 1; // a broken check stays visible

  // One answer passes as it is. Of several JSON answers the strictest is kept, with every added context.
  function merge(texts) {
    const answers = [];
    for (const text of texts) {
      try { const o = JSON.parse(text); if (o && typeof o === 'object') answers.push({ o, text }); } catch { /* plain text: no decision in it */ }
    }
    if (!answers.length) return texts.join('');
    if (answers.length === 1) return answers[0].text;
    const own = o => o.hookSpecificOutput || {};
    const rank = o => {
      const d = own(o).permissionDecision || o.decision;
      return d === 'deny' || d === 'block' || o.continue === false ? 2 : d === 'ask' ? 1 : 0;
    };
    const all = answers.map(a => a.o);
    const kept = { ...all.reduce((a, b) => (rank(b) > rank(a) ? b : a)) };
    const top = all.map(o => o.additionalContext).filter(Boolean).join('\n\n');
    const inner = all.map(o => own(o).additionalContext).filter(Boolean).join('\n\n');
    if (top) kept.additionalContext = top;
    if (inner) kept.hookSpecificOutput = { hookEventName: 'PreToolUse', ...own(kept), additionalContext: inner };
    return JSON.stringify(kept);
  }
})();
`;

export function preToolLookHook(): string {
  return SOURCE.replace('__CHECKS__', () => JSON.stringify(PRETOOL_LOOK_CHECKS));
}
