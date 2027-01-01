/** Explicit WSL-side installer for the interactive Windows desktop companion.
 * Never runs from ordinary package installation or on a non-WSL host. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readWindowsDesktopUnicastAddresses, validateWindowsDesktopBridgeAddress } from '../dist/core/WindowsDesktopBridgeAddress.js';
import { classifyWindowsDesktopPrepareFailure } from '../dist/core/WindowsDesktopBootstrapStatus.js';
import { ensureWslInteropSocket } from '../dist/core/WslInteropSocket.js';

let installPhase = 'preflight';
process.on('uncaughtException', error => {
  // The parent process classifies this fixed phase and known error strings;
  // no installer stderr or Windows path is returned through the HTTP API.
  process.stderr.write(`instar-desktop-installer-phase:${installPhase}\n${error.message}\n`);
  process.exitCode = 1;
});

if (!process.argv.includes('--enable')) throw new Error('Pass --enable after operator opt-in');
if (process.platform !== 'linux' || !/microsoft|wsl/i.test(os.release())) {
  throw new Error('Windows companion installer requires WSL');
}
// The server gives this installer 140 seconds. Keep the original update on
// the first attempt, but never update a live task just because its receipt was lost.
if (!process.argv.includes('--locked') && !process.argv.includes('--attempt')
    && !process.argv.includes('--probe')) {
  const start = performance.now();
  const deadline = start + 135_000;
  const child = (args, timeout) => execFileSync(process.execPath,
    [fileURLToPath(import.meta.url), '--enable', ...args], {
      timeout, maxBuffer: 16_384, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  let accepted = false;
  let failure;
  const pauses = [2_000, 6_000];
  for (let attempt = 0; attempt <= pauses.length; attempt++) {
    if (attempt && performance.now() >= start + 45_000) break;
    let running = false;
    try {
      // A retry skips the update handshake. Reserve its entire 90 seconds
      // even at the end of the 45-second window.
      const receipt = attempt
        ? child(['--attempt', '--retry', String(process.hrtime.bigint())], 90_000)
        : child(['--attempt'], 132_000);
      accepted = true;
      running = receipt === 'task-running';
    } catch (error) {
      // @silent-fallback-ok: keep an earlier acceptance even if a later attempt fails.
      failure = error.stderr || 'instar-desktop-installer-phase:install';
    }
    const wait = running ? 2_000 : (pauses[attempt] ?? 2_000);
    const canWait = performance.now() + wait < start + 45_000;
    if (canWait) {
      await new Promise(resolve => setTimeout(resolve, wait));
    }
    if (answered()) process.exit(0);
    if (running || !canWait) break;
  }
  // The interactive task may first answer at sign-in. A nonzero exit would
  // disable the server's desktop target for the remainder of this boot.
  if (accepted) {
    fs.writeSync(1, 'started-not-answering\n');
    process.exit(0);
  }
  fs.writeSync(2, failure || 'instar-desktop-installer-phase:install');
  process.exit(1);

  function answered() {
    const remaining = Math.floor(deadline - performance.now());
    if (remaining <= 0) return false;
    try {
      const state = child(['--probe'], Math.min(21_000, remaining));
      if (state !== 'ready' && state !== 'screen-locked') return false;
      fs.writeSync(1, state + '\n');
      return true;
    } catch {
      // @silent-fallback-ok: a missed probe never authorizes replacement. Stage checks the task under flock.
      return false;
    }
  }
}

// A systemd user service has no WSL_INTEROP, so every Windows call would exit 1.
// Point it at the live interop socket before the first cmd.exe call.
const interop = ensureWslInteropSocket();
if (process.argv.includes('--probe')) {
  // Use exactly the target's signed, read-only probe. End this short-lived
  // process with its relay so no relay survives into another attempt.
  const { discoverWindowsDesktopCompanion } = await import('../dist/core/WindowsDesktopCompanionDiscovery.js');
  const { WindowsDesktopHost } = await import('../dist/core/WindowsDesktopHost.js');
  const { windowsDesktopLocalSend } = await import('../dist/core/WindowsDesktopLocalTransport.js');
  const { endpoint, secret, localTransportScript } = discoverWindowsDesktopCompanion();
  const host = new WindowsDesktopHost(endpoint, secret, windowsDesktopLocalSend(endpoint, localTransportScript), 5_000);
  try {
    const probe = await host.probe();
    fs.writeSync(1, probe.windows?.locked ? 'screen-locked' : 'ready');
    process.exit(0);
  } catch {
    // @silent-fallback-ok: the parent checks the task before retrying and owns the final diagnostic.
    process.exit(1);
  }
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'dist/native/windows/InstarDesktopCompanion.cs');
if (!fs.existsSync(source)) throw new Error('Packaged Windows companion source is missing');
let appData;
try {
  appData = execFileSync('cmd.exe', ['/c', 'echo', '%LOCALAPPDATA%'], {
    encoding: 'utf8', timeout: 3_000, maxBuffer: 4_096,
  }).replace(/\r/g, '').trim();
} catch (error) {
  if (interop.state === 'unavailable') throw new Error('WSL interop unavailable');
  throw error;
}
if (!/^[A-Za-z]:\\/.test(appData) || appData.includes('%')) throw new Error('Windows user directory unavailable');
const linuxAppData = execFileSync('wslpath', ['-u', appData], {
  encoding: 'utf8', timeout: 3_000, maxBuffer: 4_096,
}).trim();
const route = fs.readFileSync('/proc/net/route', 'utf8').split('\n').slice(1)
  .map(line => line.trim().split(/\s+/))
  .find(parts => parts[1] === '00000000' && /^[a-f0-9]{8}$/i.test(parts[2] || ''));
if (!route) throw new Error('WSL gateway unavailable');
const gateway = route[2].match(/../g).reverse().map(byte => parseInt(byte, 16)).join('.');
const octets = gateway.split('.').map(Number);
if (!(octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
  || (octets[0] === 192 && octets[1] === 168))) throw new Error('WSL gateway is not private');
const dest = path.join(linuxAppData, 'InstarDesktop');
fs.mkdirSync(dest, { recursive: true });
installPhase = 'address';
const windowsAddresses = readWindowsDesktopUnicastAddresses();
// The signed WSL transport runs inside Windows, so the companion needs only
// loopback. Binding the WSL gateway triggers a Windows Firewall permission
// dialog that the remote viewer cannot safely dismiss.
const bindAddress = '127.0.0.1';
const addressPath = path.join(dest, 'bridge.address');
let oldAddress = bindAddress;
if (fs.existsSync(addressPath)) {
  try { oldAddress = validateWindowsDesktopBridgeAddress(fs.readFileSync(addressPath, 'utf8').trim(), gateway, windowsAddresses); }
  catch {
    // @silent-fallback-ok — an old NAT address after a WSL network change is
    // never contacted. A still-running task will refuse replacement at Stage.
  }
}
const lockPath = path.join(dest, 'install.lock');
const retryStart = process.argv.includes('--retry') ? process.argv.at(-1) : undefined;
if (!process.argv.includes('--locked')) {
  // flock owns the file descriptor for the entire child process and the kernel
  // releases it on crash or timeout. The lock file itself may safely persist.
  let receipt;
  try {
    receipt = execFileSync('flock', ['-n', '-F', lockPath, process.execPath,
      fileURLToPath(import.meta.url), '--enable', '--locked',
      ...(retryStart ? ['--retry', retryStart] : [])], {
      encoding: 'utf8', timeout: 130_000, maxBuffer: 16_384,
    });
  } catch (error) {
    // Preserve the locked child's fixed phase marker for the parent classifier.
    if (Buffer.isBuffer(error?.stderr)) process.stderr.write(error.stderr);
    else if (typeof error?.stderr === 'string') process.stderr.write(error.stderr);
    throw error;
  }
  process.stdout.write(receipt);
  process.exit(0);
}
const destSource = path.join(dest, 'InstarDesktopCompanion.cs');
const destScript = path.join(dest, 'install.ps1');
fs.copyFileSync(source, destSource);
fs.copyFileSync(path.join(root, 'scripts/install-windows-desktop-companion.ps1'), destScript);
fs.copyFileSync(path.join(root, 'scripts/windows-desktop-local-transport.ps1'),
  path.join(dest, 'local-transport.ps1'));
const toWindows = localPath => execFileSync('wslpath', ['-w', localPath], {
  encoding: 'utf8', timeout: 3_000, maxBuffer: 4_096,
}).trim();
const existingSecret = path.join(dest, 'companion.secret');
const runPhase = (phase, operation, updateToken) => {
  const args = [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', toWindows(destScript),
    '-Source', toWindows(destSource), '-BindAddress', bindAddress, '-Port', '44818', '-Phase', phase,
  ];
  if (operation) args.push('-RequestAddress', oldAddress, '-Operation', operation);
  // On recovery, leave room for the full PowerShell call and its receipt.
  // The monotonic clock is shared across the WSL processes under flock.
  if (retryStart) {
    const began = BigInt(retryStart);
    if (process.hrtime.bigint() - began >= 33_000_000_000n) {
      throw new Error('Windows companion retry has insufficient time for the next phase');
    }
  }
  const receipt = execFileSync('powershell.exe', args, {
    encoding: 'utf8', timeout: 55_000, maxBuffer: 16_384,
    // WSL interop only forwards selected Linux variables to Windows processes.
    // Preserve the caller's list and forward this one-use token for commit/cancel.
    env: updateToken ? {
      ...process.env,
      INSTAR_DESKTOP_UPDATE_TOKEN: updateToken,
      WSLENV: [process.env.WSLENV, 'INSTAR_DESKTOP_UPDATE_TOKEN/w'].filter(Boolean).join(':'),
    } : process.env,
  }).trim();
  return JSON.parse(receipt.split(/\r?\n/).at(-1));
};
installPhase = 'stage';
const staged = runPhase('Stage');
if (staged.staged !== true || typeof staged.taskRunning !== 'boolean') {
  throw new Error('Windows companion stage did not confirm its task state');
}
// A retry is recovery only. The original update handshake is for the first attempt.
if (staged.taskRunning && retryStart) {
  fs.writeSync(1, 'task-running\n');
  process.exit(0);
}
let updateToken;
let cancelUpdate;
if (staged.taskRunning) {
  installPhase = 'update';
  if (!fs.existsSync(existingSecret)) throw new Error('Running companion has no shared secret');
  const secret = fs.readFileSync(existingSecret);
  if (secret.length !== 32) throw new Error('Existing Windows companion secret is invalid');
  const request = async (op, data) => {
    const body = JSON.stringify(data);
    const timestamp = String(Date.now());
    const nonce = randomBytes(24).toString('base64url');
    const digest = createHash('sha256').update(body).digest('hex');
    const mac = createHmac('sha256', secret)
      .update(`instar-windows-desktop-v1\n${op}\n${timestamp}\n${nonce}\n${digest}`)
      .digest('base64url');
      const response = await fetch(`http://${oldAddress}:44818/${op}`, {
        method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(2_000),
        headers: { 'Content-Type': 'application/json', 'X-Instar-Desktop-Time': timestamp,
          'X-Instar-Desktop-Nonce': nonce, 'X-Instar-Desktop-Mac': mac },
      });
      if (response.ok && response.headers.get('content-type')?.split(';')[0] === 'application/json') {
        const reader = response.body?.getReader();
        if (!reader) throw new Error('Companion update reply empty');
        const chunks = []; let size = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 4_096) { await reader.cancel(); throw new Error('Companion update reply too large'); }
          chunks.push(Buffer.from(value));
        }
        const result = JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
        return result;
      }
      throw new Error(`companion-reply-http-${response.status}`);
  };
  // WSL's 127.0.0.1 is not Windows loopback under NAT. Once the companion
  // has migrated, use the signed Windows-local request from the first attempt.
  let requestViaWindows = oldAddress === '127.0.0.1';
  const localFailure = error => {
    const detail = `${error?.stderr || ''}\n${error?.message || ''}`;
    return /windows-local-request-timeout/.test(detail) ? 'prepare-local-timeout'
      : /windows-local-request-forbidden/.test(detail) ? 'prepare-local-forbidden'
        : /windows-local-request-unavailable/.test(detail) ? 'prepare-local-unavailable'
          : 'prepare-local-reply-invalid';
  };
  let lastPrepareFailure = requestViaWindows ? 'prepare-local-reply-invalid' : 'prepare-reply-invalid';
  for (let attempt = 0; attempt < (requestViaWindows ? 3 : 8) && !updateToken; attempt++) {
    try {
      const prepared = requestViaWindows
        ? runPhase('RequestUpdate', 'prepare-update')
        : await request('prepare-update', {});
      if (prepared?.ok === true && /^[A-Za-z0-9_-]{32}$/.test(prepared.updateToken)) {
        updateToken = prepared.updateToken;
      } else lastPrepareFailure = requestViaWindows ? 'prepare-local-reply-invalid' : 'prepare-reply-invalid';
    } catch (error) {
      lastPrepareFailure = requestViaWindows ? localFailure(error) : classifyWindowsDesktopPrepareFailure(error);
    }
    if (!updateToken) await new Promise(resolve => setTimeout(resolve, 1_000));
  }
  // A WSL-to-Windows bridge can time out while the same signed companion is
  // reachable from Windows itself. The local request still needs the shared
  // secret and the companion's one-use update token; Task Scheduler confirms
  // the old process stopped before any executable is replaced.
  if (!updateToken && lastPrepareFailure === 'prepare-timeout') {
    try {
      const prepared = runPhase('RequestUpdate', 'prepare-update');
      if (prepared?.ok === true && /^[A-Za-z0-9_-]{32}$/.test(prepared.updateToken)) {
        updateToken = prepared.updateToken;
        requestViaWindows = true;
      } else lastPrepareFailure = 'prepare-local-reply-invalid';
    } catch (error) {
      lastPrepareFailure = localFailure(error);
    }
  }
  if (!updateToken) throw new Error(`Running Windows companion did not prepare for update: ${lastPrepareFailure}`);
  const updateRequest = (operation) => requestViaWindows
    ? Promise.resolve(runPhase('RequestUpdate', operation, updateToken))
    : request(operation, { updateToken });
  cancelUpdate = () => updateRequest('cancel-update');
  try {
    const committed = await updateRequest('commit-update');
    if (committed?.ok !== true) throw new Error('Windows companion did not commit update');
  } catch {
    // A self-exit can race its final TCP reply. The next phase only replaces
    // the binary after Task Scheduler confirms that the old task has stopped.
  }
}
let installed;
installPhase = 'install';
try { installed = runPhase('InstallPrepared'); }
catch (error) {
  if (cancelUpdate) {
    try { await cancelUpdate(); } catch { /* The process may have exited. */ }
  }
  throw error;
}
installPhase = 'confirm';
if (installed.installed !== true || installed.bindAddress !== bindAddress || installed.port !== 44818) {
  throw new Error('Windows companion installer did not confirm its task');
}
fs.writeFileSync(addressPath, bindAddress + '\n', { mode: 0o600 });
console.log('Installed interactive Windows desktop companion on the WSL bridge');
