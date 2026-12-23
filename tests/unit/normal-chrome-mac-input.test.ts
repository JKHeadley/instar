/**
 * chrome-input.sh — the macOS real click / key press / short text helper for /normal-chrome-browser
 * (the owner's ruling on 11 Dec 2026: the Mac driver had no real user-level input while the Windows and
 * Linux drivers did, so a control that needs user activation was a false wall).
 *
 * Every OS touch is stubbed: `uname`, `ps` and `osascript` are fake binaries on PATH (osascript answers both
 * the page read made through chrome-js.sh and the window activation), and NC_INPUT_FAKE_OS stands in for
 * the Accessibility permission, the idle time and the on-screen window list, recording events to a file
 * instead of posting them. Nothing here posts a real event, launches Chrome or changes a permission. The
 * real decision code in the script runs: argument hygiene, the profile jail, the permission and idle gates,
 * the page and window rules, the latch, and the content-free activity line.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { installBrowserScripts, MACOS_INPUT_SCRIPT_NAMES } from '../../src/commands/init.js';
import { NORMAL_CHROME_BROWSER_SKILL_CONTENT, NORMAL_CHROME_BROWSER_MAC_INPUT_SECTION } from '../../src/data/builtinSkillContent.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const TEMPLATE = path.resolve(process.cwd(), 'src/templates/scripts/browser/chrome-input.sh');
const HAS_PY = fs.existsSync('/usr/bin/python3');
const ORIGIN = 'https://accounts.example.test';
const CHROME_PID = 9;
/** The bound window: at (100, 50), 1200 x 800, toolbar 88 high, so the page area starts at y = 138. */
const GEOM = { sx: 100, sy: 50, ow: 1200, oh: 800, iw: 1200, ih: 712, vs: 1 };
const CHROME_WINDOW = { pid: CHROME_PID, layer: 0, alpha: 1, x: 100, y: 50, w: 1200, h: 800 };
const OTHER_APP_BEHIND = { pid: 77, layer: 0, alpha: 1, x: 0, y: 0, w: 3000, h: 2000 };

let tmp: string;
let home: string;
let bin: string;
let script: string;
let fakePath: string;
let record: string;
let osaLog: string;
let envLog: string;

const profileDir = (id: string) => path.join(home, '.instar', 'state', 'playwright-profiles', id);
const stateDir = () => path.join(home, '.instar', 'state', 'chrome-input');
const logRows = () => {
  const f = path.join(home, '.instar', 'logs', 'normal-chrome-browser.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};
const inputRows = () => logRows().filter((r) => r.script === 'chrome-input.sh' && 'cmd' in r);
const events = () => (fs.existsSync(record) ? fs.readFileSync(record, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const osaCalls = () => (fs.existsSync(osaLog) ? fs.readFileSync(osaLog, 'utf-8').trim().split('\n').filter(Boolean) : []);

function stub(name: string, body: string): void {
  writeStandInScript(path.join(bin, name), `#!/bin/bash\n${body}\n`);
}
function fakeOs(over: Record<string, unknown> = {}): void {
  fs.writeFileSync(fakePath, JSON.stringify({ trusted: true, idleSeconds: 600, windows: [CHROME_WINDOW, OTHER_APP_BEHIND], record, ...over }));
}
function run(args: string[], opts: { env?: Record<string, string>; input?: string; geom?: Record<string, unknown> } = {}) {
  return spawnSync('/bin/bash', [script, ...args], {
    encoding: 'utf-8',
    input: opts.input ?? '',
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      NC_INPUT_FAKE_OS: fakePath,
      STUB_GEOM: JSON.stringify(opts.geom ?? GEOM),
      OSA_LOG: osaLog,
      ENV_LOG: envLog,
      ...opts.env,
    },
  });
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-mac-input-'));
  installBrowserScripts(tmp);
  home = fs.realpathSync(tmp); // the scripts resolve the agent home physically (pwd -P)
  bin = path.join(home, 'bin');
  fs.mkdirSync(bin);
  script = path.join(home, '.instar', 'scripts', 'browser', 'chrome-input.sh');
  fakePath = path.join(home, 'fake-os.json');
  record = path.join(home, 'events.jsonl');
  osaLog = path.join(home, 'osa.log');
  envLog = path.join(home, 'env.log');
  fs.mkdirSync(profileDir('p'), { recursive: true });
  stub('uname', 'echo Darwin');
  stub('ps', `echo "  ${CHROME_PID} /Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=${profileDir('p')}"`);
  // One stub answers both osascript callers: the activation (marked) and chrome-js.sh's page read.
  stub('osascript', [
    'S="$(cat)"',
    '{ printf "%s\\n" "$*"; env; } >> "$ENV_LOG"',
    'case "$S" in',
    '  *chrome-input:activate*) echo activate >> "$OSA_LOG"; printf "%s\\n" "${STUB_FRONT:-' + CHROME_PID + '}" ;;',
    '  *) echo page >> "$OSA_LOG"',
    '     if [ -n "$STUB_REVIEW" ]; then printf "%sok:%s" "$NONCE" \'{"kind":"account-action-review","url":"https://accounts.example.test/x","pageFingerprint":"f1"}\'',
    '     elif [ -n "$STUB_WRONG_ORIGIN" ]; then printf "%swrong-origin:%s" "$NONCE" "$STUB_WRONG_ORIGIN"',
    '     else printf "%sok:%s" "$NONCE" "$STUB_GEOM"; fi ;;',
    'esac',
  ].join('\n'));
  fakeOs();
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/normal-chrome-mac-input.test.ts' });
});

describe('install and skill text', () => {
  it('installs chrome-input.sh executable and byte-identical, with no machine-specific path', () => {
    expect(MACOS_INPUT_SCRIPT_NAMES).toEqual(['chrome-input.sh']);
    expect(fs.statSync(script).mode & 0o777).toBe(0o755);
    expect(fs.readFileSync(script)).toEqual(fs.readFileSync(TEMPLATE));
    expect(fs.readFileSync(TEMPLATE, 'utf-8')).not.toMatch(/\/Users\/|@gmail/);
  });

  it('every ERR token the script can emit is named in the skill text, and the skill carries the section', () => {
    const src = fs.readFileSync(TEMPLATE, 'utf-8');
    const tokens = [...new Set([...src.matchAll(/ERR ([a-z-]+)/g)].map((m) => m[1]))];
    expect(tokens.length).toBeGreaterThanOrEqual(20);
    for (const t of tokens) expect(NORMAL_CHROME_BROWSER_SKILL_CONTENT, t).toContain(`ERR ${t}`);
    expect(NORMAL_CHROME_BROWSER_SKILL_CONTENT).toContain(NORMAL_CHROME_BROWSER_MAC_INPUT_SECTION);
    expect(NORMAL_CHROME_BROWSER_MAC_INPUT_SECTION).toContain('AXIsProcessTrusted');
    expect(NORMAL_CHROME_BROWSER_MAC_INPUT_SECTION).toContain('Never try to change it yourself');
    expect(NORMAL_CHROME_BROWSER_SKILL_CONTENT).toContain('Do not dispatch synthetic mouse, pointer, focus or hover events to make a control enable');
  });

  it('the script reads the permission only: no TCC write, no tccutil, no sudo', () => {
    const code = fs.readFileSync(TEMPLATE, 'utf-8').split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
    expect(code).toContain('AXIsProcessTrusted');
    expect(code).not.toMatch(/tccutil|TCC\.db|AXIsProcessTrustedWithOptions|\bsudo\b/);
  });
});

describe('refusals before anything runs', () => {
  it('refuses off macOS with exit 2 and names the other drivers', () => {
    stub('uname', 'echo Linux');
    const r = run(['p', 'click', '1', '2', ORIGIN]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('ERR macos-only');
    expect(r.stderr).toContain('Linux');
    expect(osaCalls()).toEqual([]);
  });

  it('profile jail: an id that escapes, and an absolute folder outside the agent home, are refused', () => {
    for (const bad of ['../x', 'a/b', '.hidden', 'Foo']) {
      const r = run([bad, 'click', '1', '2', ORIGIN]);
      expect(r.status, bad).toBe(64);
      expect(r.stderr).toContain('ERR bad-profile-id');
    }
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-mac-input-outside-'));
    try {
      const r = run([outside, 'click', '1', '2', ORIGIN]);
      expect(r.status).toBe(64);
      expect(r.stderr).toContain('ERR profile-outside-agent-home');
    } finally {
      SafeFsExecutor.safeRmSync(outside, { recursive: true, force: true, operation: 'tests/unit/normal-chrome-mac-input.test.ts outside' });
    }
    expect(osaCalls()).toEqual([]);
    expect(events()).toEqual([]);
  });

  it.skipIf(!HAS_PY)('argument hygiene: commands, coordinates, keys and origins are allowlisted; text is never accepted on argv', () => {
    const cases: Array<[string[], string]> = [
      [['p', 'drag', '1', '2', ORIGIN], 'ERR bad-argument'],
      [['p', 'click', 'x', '2', ORIGIN], 'ERR bad-argument'],
      [['p', 'click', '1.5', '2', ORIGIN], 'ERR bad-argument'],
      [['p', 'click', '1', '2'], 'ERR bad-origin'],
      [['p', 'click', '1', '2', 'https://Accounts.example.test/path'], 'ERR bad-origin'],
      [['p', 'click', '1', '2', ORIGIN, '--extra'], 'ERR bad-argument'],
      [['p', 'key', 'cmd+q', ORIGIN], 'ERR bad-key'],
      [['p', 'key', 'enter'], 'ERR bad-origin'],
      [['p', 'check', ORIGIN, '--reviewed-page', 'f', '--review-reason', 'r'], 'ERR bad-argument'],
    ];
    for (const [args, token] of cases) {
      const r = run(args);
      expect(r.status, args.join(' ')).toBe(64);
      expect(r.stderr, args.join(' ')).toContain(token);
    }
    for (const args of [['p', 'type', ORIGIN, 'hunter2-on-argv'], ['p', 'type', 'hunter2-on-argv']]) {
      const r = run(args);
      expect(r.status).toBe(64);
      expect(r.stdout + r.stderr).not.toContain('hunter2-on-argv');
    }
    expect(osaCalls()).toEqual([]);
    expect(events()).toEqual([]);
  });
});

describe.skipIf(!HAS_PY)('the permission and operator gates', () => {
  it('without the Accessibility permission it refuses with exit 2, names where it is granted, and touches nothing', () => {
    fakeOs({ trusted: false });
    const r = run(['p', 'click', '777', '345', ORIGIN]);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('ERR accessibility-not-granted');
    expect(r.stdout).toContain('Privacy & Security > Accessibility');
    expect(r.stdout).toContain('never changes it');
    expect(osaCalls()).toEqual([]); // no page read, no activation
    expect(events()).toEqual([]);
    expect(inputRows()).toEqual([expect.objectContaining({ cmd: 'click', exit: 2, fake: true })]);
  });

  it('refuses while a person is using the Mac (input in the last 30 s it did not send)', () => {
    fakeOs({ idleSeconds: 3 });
    const r = run(['p', 'key', 'enter', ORIGIN]);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('ERR operator-active');
    expect(osaCalls()).toEqual([]);
    expect(events()).toEqual([]);
  });

  it('input that this tool sent itself a moment ago does not count as a person', () => {
    fs.mkdirSync(stateDir(), { recursive: true });
    // The last input and the tool's last post are the same moment, pinned in time; a slow machine starting the
    // script cannot widen the gap (a fixed idle time likely failed this test on a loaded M5 run, 11 Dec 2026).
    const postedAt = Date.now() / 1000 - 5;
    fs.writeFileSync(path.join(stateDir(), 'last-post'), postedAt.toFixed(3));
    fakeOs({ lastInputAt: postedAt });
    const r = run(['p', 'key', 'tab', ORIGIN]);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(events().map((e) => e.ev)).toEqual(['keydown', 'keyup']);
  });

  it('check is read-only: it reports readiness without moving focus or sending anything', () => {
    const ready = run(['p', 'check', ORIGIN]);
    expect(ready.status, ready.stdout + ready.stderr).toBe(0);
    expect(ready.stdout).toContain('ready');
    fakeOs({ trusted: false });
    const notReady = run(['p', 'check', ORIGIN]);
    expect(notReady.status).toBe(2);
    expect(notReady.stdout).toContain('not-ready: accessibility-not-granted');
    expect(osaCalls()).not.toContain('activate');
    expect(events()).toEqual([]);
  });
});

describe.skipIf(!HAS_PY)('the page and window rules', () => {
  it('a happy click: page read, then activation, then move/down/up at the point; the activity line holds no coordinates', () => {
    const r = run(['p', 'click', '777', '345', ORIGIN]);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain('sent: click');
    expect(osaCalls()).toEqual(['page', 'activate']);
    expect(events()).toEqual([
      { ev: 'move', x: 777, y: 345 },
      { ev: 'down', x: 777, y: 345 },
      { ev: 'up', x: 777, y: 345 },
    ]);
    const rows = inputRows();
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]).sort()).toEqual(['cmd', 'exit', 'fake', 'origin', 'profile', 'script', 'ts']);
    expect(rows[0]).toMatchObject({ script: 'chrome-input.sh', cmd: 'click', origin: ORIGIN, exit: 0, fake: true, profile: '.instar/state/playwright-profiles/p' });
    expect(JSON.stringify(rows[0])).not.toMatch(/777|345/);
    // The page read went through chrome-js.sh and logged its own content-free line under this script's name.
    expect(logRows().some((row) => row.script === 'chrome-input.sh' && typeof row.codeSha256 === 'string')).toBe(true);
  });

  it('a wrong origin is exit 3 before any focus change or input', () => {
    const r = run(['p', 'click', '777', '345', ORIGIN], { env: { STUB_WRONG_ORIGIN: 'https://evil.example.test' } });
    expect(r.status).toBe(3);
    expect(r.stdout).toContain('ERR wrong-origin');
    expect(osaCalls()).toEqual(['page']);
    expect(events()).toEqual([]);
  });

  it('a page that needs an account-action review is refused with exit 2 and the signal shown', () => {
    const r = run(['p', 'click', '777', '345', ORIGIN], { env: { STUB_REVIEW: '1' } });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('"kind":"account-action-review"');
    expect(r.stdout).toContain('ERR account-action-review');
    expect(events()).toEqual([]);
  });

  it('NO_PID when that profile is not open', () => {
    stub('ps', `echo "  101 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=${profileDir('other')}"`);
    const r = run(['p', 'click', '777', '345', ORIGIN]);
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('NO_PID');
    expect(events()).toEqual([]);
  });

  it('a zoomed page is refused before focus moves', () => {
    const r = run(['p', 'click', '777', '345', ORIGIN], { geom: { ...GEOM, iw: 960, ih: 570 } });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('ERR page-zoom');
    expect(osaCalls()).toEqual(['page']);
    expect(events()).toEqual([]);
  });

  it('refuses when macOS did not make the bound Chrome frontmost', () => {
    const r = run(['p', 'click', '777', '345', ORIGIN], { env: { STUB_FRONT: '123' } });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('ERR focus-failed');
    expect(events()).toEqual([]);
  });

  it('coordinate sanity: the point must be inside the bound window\'s page area (never the tab strip or toolbar)', () => {
    for (const [x, y] of [['777', '100'], ['50', '345'], ['1300', '345'], ['777', '850'], ['-5', '-5']]) {
      const r = run(['p', 'click', x, y, ORIGIN]);
      expect(r.status, `${x},${y}`).toBe(2);
      expect(r.stdout).toContain('ERR point-outside-page');
    }
    const edge = run(['p', 'click', '100', '138', ORIGIN]); // the page area's top-left corner is inside
    expect(edge.status, edge.stdout).toBe(0);
  });

  it('refuses a point another window covers, a front window of another app, and a window that is not the checked one', () => {
    const banner = { pid: 300, layer: 23, alpha: 1, x: 700, y: 300, w: 200, h: 100 };
    fakeOs({ windows: [banner, CHROME_WINDOW, OTHER_APP_BEHIND] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR point-covered');
    expect(run(['p', 'click', '777', '600', ORIGIN]).status).toBe(0); // outside the banner
    fakeOs({ windows: [{ ...banner, alpha: 0 }, CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).status).toBe(0); // an invisible window takes no click
    fakeOs({ windows: [OTHER_APP_BEHIND, CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR not-frontmost');
    fakeOs({ windows: [CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN], { geom: { ...GEOM, sx: 400 } }).stdout).toContain('ERR window-mismatch');
    const popupFront = { ...CHROME_WINDOW, x: 300, y: 200, w: 500, h: 600 };
    fakeOs({ windows: [popupFront, CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR window-mismatch'); // the popup is in front, the page read was the main window
  });

  // Found by the live run on a real Mac (11 Dec 2026): the Dock (layer 20) and Notification Center (layer 21)
  // keep transparent full-display windows on top, and the pointer image sits at the cursor level, so the
  // first version refused every click. A banner or panel at those levels still covers; a shield refuses.
  const DOCK_SHELL = { pid: 700, layer: 20, alpha: 1, x: 0, y: 0, w: 3000, h: 2000 };
  const NC_SHELL = { pid: 492, layer: 21, alpha: 1, x: 0, y: 0, w: 3000, h: 2000 };
  const POINTER = { pid: 164, layer: 2147483630, alpha: 1, x: 770, y: 340, w: 28, h: 28 };
  const SHIELD = { pid: 164, layer: 2147483628, alpha: 1, x: 0, y: 0, w: 3000, h: 2000 };

  it('the Dock and Notification Center full-display windows and the pointer image do not block a click, a key or text', () => {
    fakeOs({ windows: [POINTER, NC_SHELL, DOCK_SHELL, CHROME_WINDOW, OTHER_APP_BEHIND] });
    const c = run(['p', 'click', '777', '345', ORIGIN]);
    expect(c.status, c.stdout).toBe(0);
    expect(run(['p', 'key', 'enter', ORIGIN]).status).toBe(0);
    expect(run(['p', 'type', ORIGIN], { input: 'abc\n' }).status).toBe(0);
  });

  it('a banner at the Notification Center level over the point still refuses the click', () => {
    const ncBanner = { pid: 492, layer: 21, alpha: 1, x: 700, y: 300, w: 200, h: 100 };
    fakeOs({ windows: [ncBanner, NC_SHELL, DOCK_SHELL, CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR point-covered');
    expect(run(['p', 'click', '777', '600', ORIGIN]).status).toBe(0);
    // A layer-20 window that falls short of covering the whole bound window is not a shell; nor is a large pointer-level window.
    fakeOs({ windows: [{ ...DOCK_SHELL, x: 101 }, CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR point-covered');
    fakeOs({ windows: [{ ...POINTER, w: 400, h: 400 }, CHROME_WINDOW] });
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR point-covered');
  });

  it('a lock-screen shield or screen saver refuses clicks, keys and text, and sends nothing', () => {
    for (const cover of [SHIELD, { ...SHIELD, layer: 1000 }]) {
      fakeOs({ windows: [cover, DOCK_SHELL, CHROME_WINDOW] });
      SafeFsExecutor.safeRmSync(record, { force: true, operation: 'tests/unit/normal-chrome-mac-input.test.ts record' });
      expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR point-covered');
      const k = run(['p', 'key', 'enter', ORIGIN]);
      expect(k.status).toBe(2);
      expect(k.stdout).toContain('ERR screen-shielded');
      const t = run(['p', 'type', ORIGIN], { input: 'abc\n' });
      expect(t.status).toBe(2);
      expect(t.stdout).toContain('ERR screen-shielded');
      expect(events()).toEqual([]);
    }
  });

  it('keys: only allowlisted names, mapped to fixed key codes; another app\'s panel over the window refuses them', () => {
    expect(run(['p', 'key', 'cmd+a', ORIGIN]).status).toBe(0);
    expect(events()).toEqual([{ ev: 'keydown', code: 0, flags: 0x100000 }, { ev: 'keyup', code: 0, flags: 0x100000 }]);
    SafeFsExecutor.safeRmSync(record, { force: true, operation: 'tests/unit/normal-chrome-mac-input.test.ts record' });
    expect(run(['p', 'key', 'shift+tab', ORIGIN]).status).toBe(0);
    expect(events()).toEqual([{ ev: 'keydown', code: 48, flags: 0x20000 }, { ev: 'keyup', code: 48, flags: 0x20000 }]);
    SafeFsExecutor.safeRmSync(record, { force: true, operation: 'tests/unit/normal-chrome-mac-input.test.ts record' });
    fakeOs({ windows: [{ pid: 400, layer: 3, alpha: 1, x: 500, y: 300, w: 300, h: 200 }, CHROME_WINDOW] });
    const r = run(['p', 'key', 'enter', ORIGIN]);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('ERR window-covered');
    expect(events()).toEqual([]);
  });
});

describe.skipIf(!HAS_PY)('typed text stays out of argv, logs and output', () => {
  const SECRET = 'correct horse 42 staple';

  it('types one stdin line as one unicode event pair per character and never echoes it', () => {
    const r = run(['p', 'type', ORIGIN], { input: SECRET + '\n' });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const evs = events();
    expect(evs).toHaveLength(SECRET.length * 2);
    expect(evs.every((e) => (e.ev === 'unicode-down' || e.ev === 'unicode-up') && !('units' in e))).toBe(true);
    const everything = [r.stdout, r.stderr, fs.readFileSync(record, 'utf-8'),
      fs.readFileSync(path.join(home, '.instar', 'logs', 'normal-chrome-browser.jsonl'), 'utf-8'),
      fs.existsSync(envLog) ? fs.readFileSync(envLog, 'utf-8') : ''].join('\n');
    expect(everything).not.toContain(SECRET);
    expect(everything).not.toContain('staple');
    expect(r.stdout).not.toContain(String(SECRET.length));
  });

  it('an empty line, two lines, control characters and over-long text are refused before focus moves', () => {
    const empty = run(['p', 'type', ORIGIN], { input: '' });
    expect(empty.status).toBe(2);
    expect(empty.stdout).toContain('ERR empty-text');
    for (const bad of ['a\nb\n', 'tab\there', 'x'.repeat(513)]) {
      const r = run(['p', 'type', ORIGIN], { input: bad });
      expect(r.status).toBe(64);
      expect(r.stdout).toContain('ERR bad-text');
    }
    expect(osaCalls()).not.toContain('activate');
    expect(events()).toEqual([]);
  });
});

describe.skipIf(!HAS_PY)('typing re-checks the front window before every character', () => {
  it('stops at once when another window comes to the front mid-typing, and latches', () => {
    // read 1 = the check before input; read 2 = before "a"; from read 3 another app is in front.
    fakeOs({ windowsAfter: { calls: 2, windows: [OTHER_APP_BEHIND, CHROME_WINDOW] } });
    const r = run(['p', 'type', ORIGIN], { input: 'abc\n' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('ERR focus-lost');
    expect(events()).toHaveLength(2); // only "a" (down + up) was sent
    fakeOs();
    expect(run(['p', 'click', '777', '345', ORIGIN]).stdout).toContain('ERR unknown-outcome-unchecked');
  });
});

describe.skipIf(!HAS_PY)('the unknown-outcome latch', () => {
  it('a call that stops partway latches input until check has read the page; escape is let through', () => {
    fakeOs({ failAfterEvents: 1 });
    const first = run(['p', 'click', '777', '345', ORIGIN]);
    expect(first.status).toBe(1);
    expect(first.stdout).toContain('ERR unknown-outcome');
    expect(events()).toHaveLength(1);
    fakeOs();
    const latched = run(['p', 'click', '777', '345', ORIGIN]);
    expect(latched.status).toBe(2);
    expect(latched.stdout).toContain('ERR unknown-outcome-unchecked');
    expect(events()).toHaveLength(1);
    expect(run(['p', 'key', 'escape', ORIGIN]).status).toBe(0);
    expect(run(['p', 'click', '777', '345', ORIGIN]).status).toBe(2); // escape does not clear it
    expect(run(['p', 'check', ORIGIN]).status).toBe(0);
    expect(run(['p', 'click', '777', '345', ORIGIN]).status).toBe(0);
  });
});

describe.skipIf(!HAS_PY)('input coordination on an installed helper', () => {
  it('retains an existing regular file and its permissions', () => {
    fs.mkdirSync(stateDir(), { recursive: true });
    const file = path.join(stateDir(), 'input.lock');
    fs.writeFileSync(file, 'fixture', { mode: 0o600 });
    const before = fs.statSync(file);
    const result = run(['p', 'key', 'enter', ORIGIN]);
    expect(result.status, result.stdout).toBe(0);
    expect(fs.statSync(file).ino).toBe(before.ino);
    expect(fs.statSync(file).mode).toBe(before.mode);
    expect(fs.readFileSync(file, 'utf8')).toBe('fixture');
  });

  it('declines input if coordination is unavailable', () => {
    fs.mkdirSync(path.join(stateDir(), 'input.lock'), { recursive: true });
    const result = run(['p', 'key', 'enter', ORIGIN]);
    expect(result.status).toBe(2);
    expect(result.stdout).toContain('ERR busy');
    expect(events()).toEqual([]);
  });

  it('initializes a reusable lock on first use', () => {
    expect(run(['p', 'key', 'enter', ORIGIN]).status).toBe(0);
    const info = fs.statSync(path.join(stateDir(), 'input.lock'));
    expect(info.isFile()).toBe(true);
    expect(info.mode & 0o777).toBe(0o666);
    expect(info.nlink).toBe(1);
  });
});
