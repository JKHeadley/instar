#!/usr/bin/env node
// FIXTURE — generated, not hand-written. This is PostUpdateMigrator.getScopeCoherenceCheckpointHook()
// as of commit b46f7ba309 (PR 4136, the per-session counter with the blocking Stop body), rendered with
// port 4042 (new PostUpdateMigrator({ port: 4042, ... }).getHookContent('scope-coherence-checkpoint')).
// Used by the rollback tests of docs/specs/scope-checkpoint-signal-only.md; tests repoint its port.
// Scope Coherence Checkpoint — Stop hook (Claude Code and Codex; on Codex it is inert, since no collector writes a Codex session's file)
// The structural zoom-out. Forces agents to step back and check the big picture
// when they've been deep in implementation without reading design docs.
//
// The 232nd Lesson: Implementation depth narrows scope.
// "See code -> wire it -> declare done" vs "read spec -> understand scope -> build right thing"
//
// Per session (docs/specs/scope-coherence-per-session.md): reads only this
// session's count, writes only its own <key>.checkpoint.json, and blocks only
// after recording the prompt. Cooldowns older than the collector's resetAt are
// ignored.
//
// ESM-SAFE: dynamic `await import(...)` inside an async IIFE so this runs in
// both CJS and ESM host package types.

(async () => {

  const fs = await import('node:fs');
  const path = await import('node:path');
  const crypto = await import('node:crypto');
  const SCOPE_RULES = {"rules":{"implementationTools":["Edit","Write"],"scopeDocPatterns":["docs/","specs/","SPEC","PROPOSAL","DESIGN","ARCHITECTURE","README",".instar/AGENT.md",".instar/USER.md",".claude/context/",".claude/grounding/","CLAUDE.md"],"scopeDocExtensions":[".md",".txt",".rst"],"queryPrefixes":["git status","git log","git diff","ls ","cat ","grep ","echo ","which ","head ","tail ","wc ","pwd","date"],"groundingSkills":["grounding","dawn","reflect","introspect","session-bootstrap"]},"limits":{"depthThreshold":20,"cooldownMinutes":30,"minSessionAgeMinutes":5,"scopeCheckReduction":10,"bashMinLength":10,"maxDocsRead":20,"maxPathChars":512,"maxFileBytes":4096,"maxIdBytes":1024,"keyHexChars":32,"docBasenameChars":100,"idleSweepMs":172800000,"tmpMaxAgeMs":3600000,"orphanCheckpointMaxAgeMs":3600000,"peerIdleMs":604800000,"legacyMaxAgeMs":604800000,"sessionCap":1000,"sweepBatch":50,"summaryCap":200,"sweepIntervalMs":3600000}};
  const RULES = SCOPE_RULES.rules;
  const LIMITS = SCOPE_RULES.limits;
  // The agent home's .instar first (a worktree session's CLAUDE_PROJECT_DIR is the worktree,
  // where files would be unswept), the same way the session-start hook's CB_STATE_ROOT does.
  const INSTAR_DIR = (() => {
    const home = process.env.INSTAR_AGENT_HOME;
    if (home) {
      try { if (fs.statSync(path.join(home, '.instar')).isDirectory()) return path.join(home, '.instar'); } catch {}
    }
    return path.join(process.env.CLAUDE_PROJECT_DIR || '.', '.instar');
  })();

  function validId(id) {
    return typeof id === 'string' && id.length > 0 && Buffer.byteLength(id, 'utf8') <= LIMITS.maxIdBytes;
  }
  // Hook session_id first (per process); INSTAR_SESSION_ID only when the input has none.
  function resolveId(input) {
    const h = input && input.session_id;
    const env = process.env.INSTAR_SESSION_ID || '';
    const chosen = (typeof h === 'string' && h.length > 0) ? h : (env.length > 0 ? env : null);
    return chosen !== null && validId(chosen) ? chosen : null;
  }
  function keyOf(id) {
    return crypto.createHash('sha256').update(Buffer.from(id, 'utf8')).digest('hex').slice(0, LIMITS.keyHexChars);
  }
  // Missing identity file -> 'local'; unreadable file or invalid id -> null (write nothing).
  function machineDir() {
    let raw;
    try { raw = fs.readFileSync(path.join(INSTAR_DIR, 'machine', 'identity.json'), 'utf-8'); }
    catch (e) { return e && e.code === 'ENOENT' ? 'local' : null; }
    try {
      const id = JSON.parse(raw).machineId;
      return (typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) && id !== 'local') ? id : null;
    } catch { return null; }
  }
  function scopeFile(dir, key, suffix) {
    return path.join(INSTAR_DIR, 'state', 'scope-coherence', dir, key + suffix);
  }
  function readJson(f) {
    try { return JSON.parse(fs.readFileSync(f, 'utf-8')); } catch { return null; }
  }
  // Whole-file write through an exclusively created temporary file, then rename.
  function writeAtomic(f, v) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp-' + process.pid + '-' + crypto.randomBytes(6).toString('hex');
    const fd = fs.openSync(tmp, 'wx', 0o644);
    try { fs.writeSync(fd, JSON.stringify(v, null, 2)); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, f);
  }
  // Test-only seam: inert unless the test runner (VITEST) is in the environment.
  function testPause() {
    const ms = process.env.VITEST ? Number(process.env.INSTAR_SCOPE_TEST_PAUSE_MS || 0) : 0;
    return ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve();
  }

  const http = await import('node:http');
  const DEPTH_THRESHOLD = LIMITS.depthThreshold;
  const COOLDOWN_MS = LIMITS.cooldownMinutes * 60 * 1000;
  const MIN_AGE_MS = LIMITS.minSessionAgeMinutes * 60 * 1000;

  function fetchActiveJob() {
    return new Promise((resolve) => {
      const req = http.get('http://localhost:4042/context/active-job', { timeout: 2000 }, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch { resolve(null); }
        });
      });
      req.on('error', () => resolve(null));
      req.on('timeout', () => { req.destroy(); resolve(null); });
    });
  }

  let data = '';
  try {
    for await (const chunk of process.stdin) data += chunk;
  } catch { process.exit(0); }

  try {
    // ALLOW = empty stdout + exit 0. We deliberately do NOT emit
    // {decision:'approve'} on the allow paths: codex's Stop-hook contract treats
    // any non-empty stdout that isn't a recognized block decision as invalid
    // ('hook returned invalid stop hook JSON output'). Claude treats empty ==
    // approve. Only the BLOCK path writes JSON. Sibling of #604.
    let _input = {};
    try { _input = JSON.parse(data); } catch {}
    if (_input && _input.stop_hook_active) {
      // Re-entry guard: never re-block a correction continuation. (allow = empty)
      process.exit(0);
      return;
    }

    // Never block headless/job sessions — no human to dismiss the block.
    // INSTAR_SESSION_ID is set for all server-spawned sessions.
    if (process.env.INSTAR_SESSION_ID && !process.env.TERM_PROGRAM) {
      process.exit(0);
      return;
    }

    const id = resolveId(_input);
    const dir = id ? machineDir() : null;
    if (!id || !dir) { process.exit(0); return; }
    const key = keyOf(id);
    const countFile = scopeFile(dir, key, '.json');
    const cpFile = scopeFile(dir, key, '.checkpoint.json');
    const state = readJson(countFile);
    if (!state) { process.exit(0); return; }
    const cp = readJson(cpFile) || {};
    // A cooldown recorded before the latest reset no longer applies.
    const staleCp = state.resetAt && cp.lastCheckpointPrompt
      && Date.parse(cp.lastCheckpointPrompt) < Date.parse(state.resetAt);
    const lastPrompt = staleCp ? null : (cp.lastCheckpointPrompt || null);
    const dismissed = staleCp ? 0 : (Number(cp.checkpointsDismissed) || 0);

    const now = Date.now();
    const depth = state.implementationDepth || 0;
    if (depth < DEPTH_THRESHOLD) { process.exit(0); return; }
    if (lastPrompt && now - new Date(lastPrompt).getTime() < COOLDOWN_MS) { process.exit(0); return; }
    if (state.sessionStart && now - new Date(state.sessionStart).getTime() < MIN_AGE_MS) { process.exit(0); return; }

    // Fetch active job context from server
    const jobData = await fetchActiveJob();
    const docsRead = state.sessionDocsRead || [];

    let jobContext = '';
    if (jobData && jobData.active && jobData.job) {
      jobContext = '\nYou are running the **' + jobData.job.name + '** job.\n' +
        'Scope: ' + (jobData.job.description || 'No description') + '\n' +
        'Are you still within the job\'s boundaries?\n';
    }

    let docsContext = '';
    if (docsRead.length > 0) {
      const recent = docsRead.slice(-5).map(d => String(d).split('/').pop().slice(0, LIMITS.docBasenameChars));
      docsContext = '\nDocs read this session: ' + recent.join(', ');
    } else {
      docsContext = '\nNo design docs, specs, or proposals have been read since your first edit.';
    }

    let escalation = '';
    if (dismissed >= 3) {
      escalation = '\n\nYou\'ve dismissed ' + dismissed + ' scope checkpoints. ' +
        'Dismissing scope checks during deep implementation is how scope collapse happens.';
    }

    const reason = 'SCOPE COHERENCE CHECK\n\n' +
      'You\'ve been deep in implementation for ' + depth + ' actions without reading design documents.\n' +
      'Implementation depth narrows perception.\n' +
      jobContext +
      '\nStep back and ask yourself:\n' +
      '\n1. WHO AM I? What role am I filling right now?\n' +
      '2. WHAT AM I WORKING ON? What\'s the full scope? Is there a spec or proposal?\n' +
      '3. BIG PICTURE — How does this fit into the larger system?\n' +
      '4. HIGHER-LEVEL ELEMENTS — What architectural or cross-system aspects am I missing?\n' +
      '5. COMPLETENESS — Am I considering all elements, or have I collapsed the scope?\n' +
      docsContext + escalation +
      '\n\nOptions: Read the relevant spec/proposal, confirm scope awareness, or /grounding';

    // Record the prompt BEFORE blocking; a failed write allows (empty stdout).
    try {
      writeAtomic(cpFile, { lastCheckpointPrompt: new Date().toISOString(), checkpointsDismissed: dismissed + 1 });
    } catch { process.exit(0); return; }

    process.stdout.write(JSON.stringify({ decision: 'block', reason: reason }));
  } catch {
    // On any error, allow (empty stdout) — never emit approve-JSON (codex-unsafe).
  }
  process.exit(0);
})();

