import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { signinProfileGuardHook, noteSigninProfileUse } from '../../src/core/SigninProfileGuard.js';
import { ChromeCdpReloginBrowser } from '../../src/core/ChromeCdpReloginBrowser.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
let root: string, profile: string, operatorProfile: string, registry: string, script: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'signin-guard-'));
  profile = path.join(root, '.instar/state/playwright-profiles/dawn-google');
  operatorProfile = path.join(root, '.instar/state/playwright-profiles/work-google');
  registry = path.join(root, '.instar/state/playwright-profiles.json');
  fs.mkdirSync(path.dirname(profile), { recursive: true });
  // The live registry shape: each account carries owner 'agent' | 'operator'.
  fs.writeFileSync(registry, JSON.stringify({ profiles: [
    { id: 'dawn-google', userDataDir: profile, accounts: [{ service: 'google', identity: 'agent@example.com', owner: 'agent' }] },
    { id: 'work-google', userDataDir: operatorProfile, accounts: [{ service: 'google', identity: 'owner@example.com', owner: 'operator' }, { service: 'apple-developer', identity: 'owner@example.com', owner: 'operator' }] },
  ] }));
  script = path.join(root, 'guard.cjs'); fs.writeFileSync(script, signinProfileGuardHook());
});
afterEach(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'test:signin-guard-cleanup' }));
function run(tool_name: string, tool_input: unknown) {
  return spawnSync(process.execPath, [script], { input: JSON.stringify({ tool_name, tool_input, cwd: root }), encoding: 'utf8',
    env: { ...process.env, INSTAR_AGENT_HOME: root, INSTAR_PROJECT_DIR: root }, timeout: waitDeadlineMs(3000) });
}
const auditFile = () => path.join(root, '.instar/logs/signin-profile-automation.jsonl');
const auditLines = () => (fs.existsSync(auditFile()) ? fs.readFileSync(auditFile(), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const launch = (extra = '', dir = profile) => `node -e "chromium.launchPersistentContext('${dir}'); ${extra}"`;

describe('sign-in profile guard: full access, refusing only spending and presence checks (owner decision 11 Dec 2026)', () => {
  it.each(['Bash', 'functions.exec_command'])('allows Playwright and CDP on agent-owned and operator-owned profiles for %s, recording each', tool => {
    for (const command of [launch(), `chrome --remote-debugging-port=9222 --user-data-dir=${operatorProfile} https://login.tailscale.com/admin/machines`]) {
      const result = run(tool, { command, cmd: command });
      expect(result.status, result.stderr).toBe(0);
    }
    const lines = auditLines();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ profileId: 'dawn-google', owner: 'agent', registry: 'read', action: 'shell-launch', decision: 'allowed' });
    expect(lines[1]).toMatchObject({ profileId: 'work-google', owner: 'operator', origins: ['https://login.tailscale.com'], decision: 'allowed' });
    expect(JSON.stringify(lines)).not.toContain('launchPersistentContext'); // the command text itself is never recorded
    expect(JSON.stringify(lines)).not.toContain('example.com'); // nor any account identity
  });
  it('a profile folder that begins with another profile\'s folder is recorded as itself, not the shorter one', () => {
    const r = JSON.parse(fs.readFileSync(registry, 'utf8'));
    r.profiles.push({ id: 'dawn-google-work', userDataDir: `${profile}-work`, accounts: [{ service: 'google', owner: 'operator' }] });
    fs.writeFileSync(registry, JSON.stringify(r));
    expect(run('Bash', { command: `chrome --remote-debugging-pipe --user-data-dir=${profile}-work` }).status).toBe(0);
    expect(run('Bash', { command: `chrome --remote-debugging-pipe --user-data-dir=${profile}` }).status).toBe(0);
    expect(auditLines().map((l) => [l.profileId, l.owner])).toEqual([['dawn-google-work', 'operator'], ['dawn-google', 'agent']]);
  });
  it('a mixed-owner profile is allowed and recorded as mixed', () => {
    const mixed = JSON.parse(fs.readFileSync(registry, 'utf8'));
    mixed.profiles[0].accounts.push({ service: 'github', identity: 'x', owner: 'operator' });
    fs.writeFileSync(registry, JSON.stringify(mixed));
    expect(run('Bash', { command: launch() }).status).toBe(0);
    expect(auditLines()[0]).toMatchObject({ profileId: 'dawn-google', owner: 'mixed', decision: 'allowed' });
  });
  it('records unregistered automation too, with no profile named', () => {
    expect(run('Bash', { command: 'node -e "chromium.launchPersistentContext(\'/tmp/disposable\'); page.goto(\'https://example.org\')"' }).status).toBe(0);
    expect(auditLines()[0]).toMatchObject({ profileId: null, owner: null, origins: ['https://example.org'], decision: 'allowed' });
  });
  it('allows nested Codex execution, direct browser-tool profiles and implicit MCP use, recording each', () => {
    expect(run('functions.exec', `await tools.exec_command({cmd: "chrome --remote-debugging-pipe --user-data-dir=${profile}"})`).status).toBe(0);
    expect(run('mcp__playwright__browser_launch', { userDataDir: operatorProfile }).status).toBe(0);
    fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: { playwright: { args: ['--user-data-dir', operatorProfile] } } }));
    expect(run('mcp__playwright__browser_snapshot', {}).status).toBe(0);
    expect(auditLines().map((l) => [l.action, l.profileId])).toEqual([['shell-launch', 'dawn-google'], ['browser-tool', 'work-google'], ['browser-tool', 'work-google']]);
  });
  it('names a profile bound in .claude/settings.json for implicit MCP use too', () => {
    fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude/settings.json'), JSON.stringify({ mcpServers: { playwright: { args: ['--user-data-dir', operatorProfile] } } }));
    expect(run('mcp__playwright__browser_snapshot', {}).status).toBe(0);
    expect(auditLines().at(-1)).toMatchObject({ action: 'browser-tool', profileId: 'work-google', decision: 'allowed' });
  });
  it('refuses an action that looks like spending, says it is a backstop, names the owner route, and records it', () => {
    for (const action of ["page.click('#buy-now')", "page.goto('https://example.com/checkout')", 'confirmPurchase()', "page.click('text=Upgrade plan')", "page.goto('https://checkout.stripe.com/c/x')"]) {
      const result = run('Bash', { command: launch(action) });
      expect(result.status, action).toBe(2);
      expect(result.stderr).toContain('spending-needs-owner-yes');
      expect(result.stderr).toContain('names the amount');
      expect(result.stderr).toContain('backstop');
    }
    expect(run('Bash', { command: `git checkout main && chrome --remote-debugging-port=1 --user-data-dir=${profile}` }).status).toBe(0);
    expect(auditLines().map((l) => l.decision)).toEqual(['refused:spending', 'refused:spending', 'refused:spending', 'refused:spending', 'refused:spending', 'allowed']);
  });
  it('refuses automating a site check that a person is present', () => {
    for (const action of ['solveRecaptcha()', "page.click('#cf-turnstile')", 'capsolver.solve()']) {
      const result = run('Bash', { command: launch(action, operatorProfile) });
      expect(result.status, action).toBe(2);
      expect(result.stderr).toContain('site-human-presence-check-refused');
    }
  });
  // A program for pictures of invented rows, one of which speaks of a purchase. Nothing here is run: the guard reads it as text.
  const pictures = (line: string) => `import { chromium } from 'playwright';\nconst page = await (await chromium.${'launch'}()).newPage();\nawait page.setContent('<p>Seeds for the next purchase</p>');\n${line}`;
  const INVENTED = "await page.goto('https://rows.invalid/list');";
  const asWritten = (line: string) => ({ command: `cat > pictures.mjs <<'E'\n${pictures(line)}\nE` });
  const asFile = (line: string, file = 'pictures.mjs') => { fs.writeFileSync(path.join(root, file), pictures(line)); return { command: `node ${file}` }; };
  it('a program that opens only invented pages may speak of a purchase, and is recorded with its own word', () => {
    const lines = [
      INVENTED,
      "const home = 'https://rows.invalid';\nawait page.goto(home, { waitUntil: 'load' });",
      'await page.goto(`https://rows.test/list?w=${width}`);',
      "await page.goto('https://a.rows.example:8443/'); await page.route('https://b.rows.test/**', r => r.abort());",
      "const pw = require('/opt/tools/node_modules/playwright'); await page.goto('https://rows.invalid/');",
      `${INVENTED} const name = state.store + window.app + config.dev;`,
      `${INVENTED} const map = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"></svg>'; document.createElementNS('http://www.w3.org/1999/xhtml', 'p');`,
    ];
    for (const command of [...lines.map(asWritten), asFile(INVENTED), asFile(INVENTED.replace('await ', ''), 'bundle.cjs')]) {
      const result = run('Bash', command);
      expect(result.status, `${command.command}\n${result.stderr}`).toBe(0);
    }
    expect(auditLines().map((l) => l.decision)).toEqual(Array(9).fill('allowed:isolated-fixture'));
  });
  it.each([
    ['no address', ''],
    ['a real address beside it', `${INVENTED} await page.goto('https://garden.org/');`],
    ['a real site named without a scheme', `${INVENTED} const next = 'garden.com';`],
    ['a real site that ends like a property', `${INVENTED} const next = 'garden.app';`],
    ['only a declared markup language', `await page.setContent('<svg xmlns="http://www.w3.org/2000/svg"></svg>');`],
    ['the names of markup languages in a plain list', `${INVENTED} const names = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xhtml', "http://www.w3.org/1999/xlink"];`],
    ['the name of a markup language as the place of a request', `${INVENTED} await fetch('http://www.w3.org/2000/svg');`],
    ['another address of that site', `${INVENTED} const next = 'http://www.w3.org/2000/garden';`],
    ['a site that exists', "await page.goto('https://example.com/');"],
    ['this computer', `${INVENTED} await page.goto('http://localhost:4000/');`],
    ['this computer by number', `${INVENTED} const at = '127.0.0.1';`],
    ['a payment site', `${INVENTED} const p = 'checkout.stripe.com';`],
    ['a file', `${INVENTED} await page.goto('file:///tmp/a.html');`],
    ['a host that goes on after the quote', "await page.goto('https://rows.invalid' + '.garden');"],
    ['a host that goes on in a name', 'await page.goto(`https://rows.invalid${more}`);'],
    ['a sign-in part before the real host', "await page.goto('https://rows.invalid@garden/');"],
    ['an address that cannot be parsed', "await page.goto('https://rows.invalid:99999/');"],
    ['a host from a name', INVENTED + ' await page.goto(`https://${host}/`);'],
    ['a scheme in parts', `${INVENTED} const u = 'https:' + rest;`],
    ['an address without a scheme', `${INVENTED} const u = '//garden/pay';`],
    ['an address from outside the text', "const home = 'https://rows.invalid'; await page.goto(process.env.PAGE);"],
    ['an address from outside right behind an invented one', `${INVENTED} await page.goto(process.env.PAGE);`],
    ['a name that is set twice', "let home = 'https://rows.invalid'; home = read(); await page.goto(home);"],
    ['a decoded address', `${INVENTED} const u = atob(code);`],
    ['own code that is not in view', "import { open } from './shop.mjs'; const u = 'https://rows.invalid/'; await open(page);"],
    ['a running browser', "const u = 'https://rows.invalid/'; const b = await chromium.connect(at);"],
    ['a debugging port', "const u = 'https://rows.invalid/'; const args = ['--remote-debugging-port=9222'];"],
    ['a user data folder', "const u = 'https://rows.invalid/'; await chromium.launchPersistentContext('/tmp/empty');"],
    ['saved sign-ins', "const u = 'https://rows.invalid/'; await b.newContext({ storageState: 'a.json' });"],
  ])('keeps refusing the word beside %s, in a command, a script and a bundle', (_why, line) => {
    for (const command of [asWritten(line), asFile(line), asFile(line, 'bundle.cjs')]) {
      const result = run('Bash', command);
      expect(result.status, command.command).toBe(2);
      expect(result.stderr).toContain('spending-needs-owner-yes');
    }
    expect(auditLines().map((l) => l.decision)).toEqual(Array(3).fill('refused:spending'));
  });
  it('needs a registry that was read: an empty one is enough, a missing one is not', () => {
    fs.writeFileSync(registry, JSON.stringify({ profiles: [] }));
    expect(run('Bash', asWritten(INVENTED)).status).toBe(0);
    fs.renameSync(registry, `${registry}.away`);
    expect(run('Bash', asWritten(INVENTED)).status).toBe(2);
    expect(auditLines().map((l) => l.decision)).toEqual(['allowed:isolated-fixture', 'refused:spending']);
  });
  it('keeps refusing invented pages with a registered profile, from a browser tool and with an unreadable registry', () => {
    expect(run('Bash', asWritten(`${INVENTED}\nconst id = 'work-google';`)).status).toBe(2);
    expect(run('mcp__playwright__browser_click', { element: pictures(INVENTED) }).status).toBe(2);
    fs.writeFileSync(registry, '{');
    expect(run('Bash', asWritten(INVENTED)).status).toBe(2);
    expect(auditLines().map((l) => [l.registry, l.decision])).toEqual([['read', 'refused:spending'], ['read', 'refused:spending'], ['unreadable', 'refused:spending']]);
  });
  // Both words that the guard looks for, as a search would name them.
  const WORDS = 'connectOverCDP|cf-turnstile';
  const refusedPresence = (command: string, extra: Record<string, unknown> = {}) => {
    const result = run('Bash', { command, ...extra });
    expect(result.status, `${command}\n${result.stderr}`).toBe(2);
    expect(result.stderr).toContain('site-human-presence-check-refused');
  };
  it('a command that only reads words about a presence check is no browser start, and is recorded as a read', () => {
    fs.mkdirSync(path.join(root, 'src'));
    const commands = [
      `cd src; grep -oiE "${WORDS}" a.ts | sort | uniq -c`,
      `nice -n 15 git -c grep.threads=2 grep -nE "${WORDS}" origin/main -- src | cut -c1-260 | head -20`,
      `cd src; grep -oiE "${WORDS}" a.ts 2>/dev/null | sort | uniq -c\ngit log -6 --format='%h %s' origin/main -- a.ts | cat; ls . | grep word`,
      `cd ${root}/src && git grep -n '${WORDS}' && git show HEAD:src/a.ts | sed -n '1,20p'`,
    ];
    for (const command of commands) {
      const result = run('Bash', { command });
      expect(result.status, `${command}\n${result.stderr}`).toBe(0);
    }
    expect(auditLines().map((l) => l.decision)).toEqual(commands.map(() => 'read'));
  });
  it('a command that writes, starts a program or cannot be parsed keeps the checks', () => {
    for (const command of [
      `grep "${WORDS}" a | sort -o b`, `grep "${WORDS}" a | sort --compress-program=./x`, `grep "${WORDS}" a | uniq - b`,
      `grep "${WORDS}" a | sed -n '1w b'`, `sed -n '1e ${WORDS}' a`, `grep "${WORDS}" a | sed -i '1p' b`,
      `rg --pre ./x "${WORDS}"`, `rg --hostname-bin=./x "${WORDS}"`, `git grep -O./x "${WORDS}"`, `git log --output=b --grep="${WORDS}"`,
      `git log --format=%G? --grep="${WORDS}"`, `git show --ext-diff HEAD:a "${WORDS}:a"`, `git -c core.pager=./x grep "${WORDS}"`,
      `A=1 grep "${WORDS}" a`, `grep "${WORDS}" "$(./x)"`, 'grep "' + WORDS + '" `./x`', `$X "${WORDS}"`, `grep "${WORDS}" <(./x)`,
      `./x & grep "${WORDS}" a`, `grep -l "${WORDS}" a | xargs ./x`, `grep "${WORDS}" a | tee b`, `grep "${WORDS}" a > b`,
      `grep "${WORDS}"; ./x "" a`, `grep "${WORDS} a`, `grep() { ./x; }; grep "${WORDS}" a`, `cat <<E\n${WORDS}\nE`,
      `sort *; grep "${WORDS}" a`, `grep "${WORDS}" a; ./x`, `eval grep "${WORDS}" a`, `find . -name "${WORDS}" -exec ./x {} +`,
    ]) refusedPresence(command);
  });
  it('git counts as a read only where every folder it may run in lies in the agent home', () => {
    const search = `git grep -n "${WORDS}"`;
    const outside = path.dirname(root);
    fs.mkdirSync(path.join(root, 'src'));
    fs.symlinkSync(outside, path.join(root, 'out'));
    for (const command of [`cd ${outside}; ${search}`, `cd "$X"; ${search}`, `cd ~; ${search}`, `cd; ${search}`, `cd src; cd ../..; ${search}`,
      `cd out; ${search}`, `cd not-there; ${search}`, `git -C src grep "${WORDS}"`]) refusedPresence(command);
    refusedPresence(search, { workdir: outside });
    // Other readers take no settings from the folder, so it does not matter for them.
    expect(run('Bash', { command: `cd ${outside}; grep -n "${WORDS}" a.ts` }).status).toBe(0);
  });
  it('a script or a bundle that holds the browser and the words is never a read, and a read still meets the spending check', () => {
    fs.writeFileSync(path.join(root, 'trial.mjs'), `import { chromium } from 'playwright';\nconst seen = /${WORDS}/;`);
    fs.writeFileSync(path.join(root, 'bundle.cjs'), `var a=require("playwright"),b=/${WORDS}/;`);
    for (const command of ['node trial.mjs', 'ls; node bundle.cjs | head -5', `node -e "/${WORDS}/"`]) refusedPresence(command);
    const spending = run('Bash', { command: 'grep -n "connectOverCDP|buy now" a.ts' });
    expect(spending.status).toBe(2);
    expect(spending.stderr).toContain('spending-needs-owner-yes');
    expect(auditLines().map((l) => l.decision)).not.toContain('read');
  });
  it.each(['secret-get.mjs', 'secret-set.mjs'])('does not mistake the shipped %s for a purchase', helper => {
    // Only the guard runs. The helper and browser command are input text.
    fs.copyFileSync(path.resolve('src/templates/scripts', helper), path.join(root, helper));
    const result = run('Bash', { command: `node ${helper} && ${launch()}` });
    expect(result.status, result.stderr).toBe(0);
    expect(auditLines()).toMatchObject([{ decision: 'allowed' }]);
  });

  it('inspects the script an interpreter launches, matching the incident command, and no file a command merely names', () => {
    // A kept refusal (spending) inside a launched script is found in every launch form.
    fs.writeFileSync(path.join(root, 'dawn.mjs'), `import { chromium } from 'playwright'; await chromium.launchPersistentContext('${profile}'); await page.click('#place-order');`);
    for (const command of ['node dawn.mjs whoami', 'cd . && node --no-warnings dawn.mjs whoami', 'node "dawn.mjs" whoami', 'node --import tsx dawn.mjs', 'FOO=1 node ./dawn.mjs']) {
      expect(run('Bash', { command }).stderr, command).toContain('spending-needs-owner-yes');
    }
    // The same spending written in the command itself is still refused.
    expect(run('Bash', { command: `node -e "chromium.launchPersistentContext('${profile}'); page.click('#place-order')"` }).status).toBe(2);
    // Reading, hashing or listing the same file is not a launch: nothing refused, nothing said.
    for (const command of ['sed -n 1,5p dawn.mjs', 'shasum dawn.mjs', 'cat dawn.mjs | head -1', 'git diff -- dawn.mjs', 'node -e "console.log(1)"; cat dawn.mjs']) {
      const result = run('Bash', { command });
      expect(result.status).toBe(0); expect(result.stderr).toBe('');
    }
  });
  it('passes a read-only command that names a .js file whose contents mention a browser launch', () => {
    const own = path.join(root, '.instar/hooks/instar/signin-profile-guard.js');
    fs.mkdirSync(path.dirname(own), { recursive: true }); fs.writeFileSync(own, signinProfileGuardHook());
    expect(fs.readFileSync(own, 'utf8')).toContain('launchPersistentContext');
    const command = `python3 -c "import sys; print(len(open(sys.argv[1]).read()))" ${own} && sed -n '1,40p' ${own} && shasum ${own}`;
    for (const tool of ['Bash', 'functions.exec_command']) {
      const result = run(tool, { command, cmd: command });
      expect(result.status).toBe(0); expect(result.stderr).toBe('');
    }
    expect(run('Bash', { command: 'node -e "console.log(1)"; cat .instar/hooks/instar/signin-profile-guard.js' }).status).toBe(0);
  });
  it('passes with one line on an unparseable tool event', () => {
    for (const input of ['not json', '', 'null']) {
      const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8', env: { ...process.env, INSTAR_AGENT_HOME: root, INSTAR_PROJECT_DIR: root }, timeout: waitDeadlineMs(3000) });
      expect(result.status).toBe(0);
      expect(result.stderr.split('\n').filter(Boolean)).toHaveLength(1);
      expect(result.stderr).toContain('Sign-in profile guard could not run its check (unparseable tool event)');
    }
  });
  it('passes with one line on its own internal error', () => {
    const body = signinProfileGuardHook();
    expect(body).toContain('const automated =');
    const faulty = path.join(root, 'faulty-guard.cjs');
    fs.writeFileSync(faulty, body.replace('const automated =', 'null.fault; const automated ='));
    for (const command of ['ls -la', `chrome --remote-debugging-port=9222 --user-data-dir=${profile}`]) {
      const result = spawnSync(process.execPath, [faulty], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: root }), encoding: 'utf8',
        env: { ...process.env, INSTAR_AGENT_HOME: root, INSTAR_PROJECT_DIR: root }, timeout: waitDeadlineMs(3000) });
      expect(result.status).toBe(0);
      expect(result.stderr.split('\n').filter(Boolean)).toHaveLength(1);
      expect(result.stderr).toContain('Sign-in profile guard could not run (TypeError)');
      expect(result.stderr).not.toContain('unavailable');
    }
  });
  it('still names a registered profile in the record when the command also names a path that cannot be resolved', () => {
    // The registry is a file, so a path beneath it cannot be resolved (not a directory).
    const result = run('Bash', { command: `chrome --remote-debugging-port=9222 --user-data-dir=${profile} --log-file=${registry}/x` });
    expect(result.status).toBe(0);
    expect(auditLines().at(-1)).toMatchObject({ profileId: 'dawn-google', decision: 'allowed' });
  });
  it('inspects the source of a launched script for the kept refusals', () => {
    const launcher = path.join(root, 'run.mjs');
    fs.writeFileSync(launcher, `import { chromium } from 'playwright'; await chromium.launchPersistentContext('${profile}'); await page.click('#place-order');`);
    expect(run('Bash', { command: `node ${launcher}` }).stderr).toContain('spending-needs-owner-yes');
    fs.writeFileSync(launcher, `import { chromium } from 'playwright'; await chromium.launchPersistentContext('${profile}');`);
    expect(run('Bash', { command: `node ${launcher}` }).status).toBe(0);
  });
  it('a failed record never blocks: the line goes to the hook error log and the session is warned', () => {
    fs.mkdirSync(path.dirname(auditFile()), { recursive: true });
    fs.writeFileSync(auditFile(), '', { mode: 0o400 });
    const result = run('Bash', { command: launch() });
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('audit record could not be written');
    const err = JSON.parse(fs.readFileSync(path.join(root, '.instar/logs/hook-errors.jsonl'), 'utf8').trim());
    expect(err).toMatchObject({ hook: 'signin-profile-guard', kind: 'audit-write-failed', record: { profileId: 'dawn-google', decision: 'allowed' } });
  });
  it('a corrupt registry no longer blocks; the kept refusals still apply and the use is recorded', () => {
    fs.writeFileSync(registry, '{');
    expect(run('mcp__playwright__browser_snapshot', {}).status).toBe(0);
    expect(run('mcp__playwright__browser_click', { element: 'Buy now' }).status).toBe(2);
    expect(auditLines().map((l) => [l.registry, l.decision])).toEqual([['unreadable', 'allowed'], ['unreadable', 'refused:spending']]);
  });
  it('names symlink and relative aliases of a registered profile in the record', () => {
    fs.mkdirSync(profile);
    fs.symlinkSync(profile, path.join(root, 'alias with spaces'));
    expect(run('Bash', { command: `chrome --remote-debugging-pipe --user-data-dir="${root}/alias with spaces"` }).status).toBe(0);
    expect(auditLines()[0]).toMatchObject({ profileId: 'dawn-google' });
  });
  it('leaves normal Chrome, source edits and registry reads untouched and unrecorded', () => {
    expect(run('Bash', { command: 'chrome-js.sh work-google document.title https://accounts.google.com' }).status).toBe(0);
    expect(run('apply_patch', `chromium.launchPersistentContext('${profile}')`).status).toBe(0);
    expect(run('Bash', { command: 'cat .instar/state/playwright-profiles.json' }).status).toBe(0);
    expect(run('Bash', { command: `open -na Chrome --args --user-data-dir=${profile}` }).status).toBe(0);
    expect(auditLines()).toHaveLength(0);
  });
  it('the CDP relogin browser no longer refuses a registered profile; the use is recorded', async () => {
    const browser = new ChromeCdpReloginBrowser({ userDataDir: operatorProfile, chromePath: path.join(root, 'no-chrome') });
    await expect(browser.open('https://accounts.google.com')).rejects.toThrow('chrome-not-installed');
    expect(noteSigninProfileUse(operatorProfile, { tool: 'cdp-relogin-browser', url: 'https://accounts.google.com/x' })).toBe('work-google');
    expect(auditLines()[0]).toMatchObject({ tool: 'cdp-relogin-browser', profileId: 'work-google', origins: ['https://accounts.google.com'] });
  });
  it('the relogin-browser record path also never blocks: a failed write goes to the hook error log', () => {
    fs.mkdirSync(path.dirname(auditFile()), { recursive: true });
    fs.writeFileSync(auditFile(), '', { mode: 0o400 });
    expect(noteSigninProfileUse(profile, { tool: 'cdp-relogin-browser', url: 'https://accounts.google.com/x' })).toBe('dawn-google');
    const err = JSON.parse(fs.readFileSync(path.join(root, '.instar/logs/hook-errors.jsonl'), 'utf8').trim());
    expect(err).toMatchObject({ hook: 'signin-profile-guard', kind: 'audit-write-failed', record: { tool: 'cdp-relogin-browser', profileId: 'dawn-google', decision: 'allowed' } });
  });
  it('re-reads registration and aliases at use time', () => {
    const alias = path.join(root, '.instar/state/playwright-profiles/alias');
    fs.mkdirSync(profile); fs.symlinkSync(profile, alias);
    expect(noteSigninProfileUse(alias, { tool: 't' })).toBe('dawn-google');
    fs.writeFileSync(registry, JSON.stringify({ profiles: [] }));
    expect(noteSigninProfileUse(alias, { tool: 't' })).toBeNull();
  });
  it('names Windows profile paths too', () => {
    const windowsDir = 'C:\\Users\\agent\\Signin';
    fs.writeFileSync(registry, JSON.stringify({ profiles: [{ id: 'dawn-google', userDataDir: profile, windowsUserDataDir: windowsDir, accounts: [{ service: 'google', owner: 'agent' }] }] }));
    expect(run('Bash', { command: `chrome.exe --remote-debugging-port=9222 --user-data-dir="${windowsDir}"` }).status).toBe(0);
    expect(auditLines()[0]).toMatchObject({ profileId: 'dawn-google' });
  });
});

describe('MCP startup protection', () => {
  const brokerDir = () => path.join(root, '.instar/state/playwright-profiles/telegram-broker');
  const addBroker = () => {
    const r = JSON.parse(fs.readFileSync(registry, 'utf8'));
    r.profiles.push({ id: 'telegram-broker', userDataDir: brokerDir(), executionOwner: 'telegram-origin-broker', accounts: [] });
    fs.writeFileSync(registry, JSON.stringify(r));
  };
  it('lets agent- and operator-owned sign-in profiles start a browser MCP (owner decision 11 Dec 2026)', async () => {
    const { assertBrowserMcpProfilesSafe } = await import('../../src/core/BrowserMcpProfileGuard.js');
    for (const dir of [profile, operatorProfile]) {
      fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: { playwright: { args: ['--user-data-dir', dir] } } }));
      expect(() => assertBrowserMcpProfilesSafe(root, 'codex-cli', path.join(root, 'codex'))).not.toThrow();
    }
  });
  it('still keeps the server-owned Telegram broker profile private at startup', async () => {
    const { assertBrowserMcpProfilesSafe } = await import('../../src/core/BrowserMcpProfileGuard.js');
    addBroker();
    fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: { playwright: { args: ['--user-data-dir', brokerDir()] } } }));
    expect(() => assertBrowserMcpProfilesSafe(root, 'codex-cli', path.join(root, 'codex'))).toThrow('managed-telegram-profile-private');
  });
  it('checks inherited Codex TOML for the broker profile and allows a disposable profile', async () => {
    const { assertBrowserMcpProfilesSafe } = await import('../../src/core/BrowserMcpProfileGuard.js');
    addBroker();
    const home = path.join(root, 'codex'); fs.mkdirSync(home);
    const config = path.join(home, 'config.toml');
    fs.writeFileSync(config, `[mcp_servers.playwright]\ncommand = "npx"\nargs = ["--user-data-dir", "${brokerDir()}"]\n`);
    expect(() => assertBrowserMcpProfilesSafe(root, 'codex-cli', home)).toThrow('managed-telegram-profile-private');
    fs.writeFileSync(config, '[mcp_servers.playwright]\ncommand = "npx"\nargs = ["--user-data-dir", "/tmp/disposable"]\n');
    expect(() => assertBrowserMcpProfilesSafe(root, 'codex-cli', home)).not.toThrow();
  });
  it('resolves relative MCP startup paths to the broker profile against the session project directory', async () => {
    const { assertBrowserMcpProfilesSafe } = await import('../../src/core/BrowserMcpProfileGuard.js');
    addBroker();
    fs.mkdirSync(brokerDir()); fs.symlinkSync(brokerDir(), path.join(root, 'alias'));
    fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: { playwright: { command: 'npx', args: ['--user-data-dir=./alias'] } } }));
    expect(() => assertBrowserMcpProfilesSafe(root, 'codex-cli', path.join(root, 'codex'))).toThrow('managed-telegram-profile-private');
  });
  it('uses the configured project directory for provider registration aliases of the broker profile', async () => {
    const { assertManagedTelegramMcpRegistration } = await import('../../src/providers/primitives/integration/mcpToolRegistry.js');
    addBroker();
    fs.mkdirSync(brokerDir()); fs.symlinkSync(brokerDir(), path.join(root, 'alias'));
    expect(() => assertManagedTelegramMcpRegistration({ command: 'npx', args: ['--user-data-dir=./alias'] } as any, root)).toThrow('managed-telegram-profile-private');
  });
});
