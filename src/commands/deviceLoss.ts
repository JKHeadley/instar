import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DeviceLoss } from '../core/deviceLoss.js';
import { MachineIdentityManager } from '../core/MachineIdentity.js';

function run(file: string, args: string[], timeout = 3000) {
  return execFileSync(file, args, { encoding: 'utf8', timeout, env: { PATH: '/usr/bin:/bin', LANG: 'C' },
    stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

export function localConsole(dir: string): boolean {
  const uid = process.getuid?.();
  if (process.platform !== 'darwin' || !uid || process.geteuid?.() !== uid || !process.stdin.isTTY
    || !process.stdout.isTTY || process.env.SSH_TTY || process.env.SSH_CONNECTION || process.env.SSH_CLIENT) return false;
  if (['/dev/console', dir, path.join(dir, 'config.json')].some(f => fs.lstatSync(f).uid !== uid || fs.lstatSync(f).isSymbolicLink())) return false;
  if (!run('/usr/bin/id', ['-G', String(uid)]).split(/\s+/).includes('80')) return false;
  let pid = process.ppid;
  for (let i = 0; i < 16 && pid > 1; i++) {
    const line = run('/bin/ps', ['-p', String(pid), '-o', 'ppid=,comm=']);
    const match = /^(\d+)\s+(.+)$/.exec(line);
    if (!match || /\b(sshd|tmux|screen)\b/.test(match[2])) return false;
    if (match[2] === '/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal') return true;
    pid = Number(match[1]);
  }
  return false;
}

function verify(dir: string, withdraw: boolean): boolean {
  if (!localConsole(dir)) return false;
  const reason = withdraw ? 'Withdraw the device loss report in Instar' : 'Report lost devices in Instar';
  // A new context per call. No passwords, codes or caller-supplied prompt text.
  const script = `ObjC.import('Foundation');
    ObjC.import('LocalAuthentication');
    const context = $.LAContext.alloc.init;
    context.touchIDAuthenticationAllowableReuseDuration = 0;
    var result = 'pending';
    context.evaluatePolicyLocalizedReasonReply(2, "${reason}", function(ok, error) {
      result = ok ? 'confirmed' : 'refused';
    });
    while (result === 'pending') $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.1));
    result;`;
  try {
    return run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script], 90000) === 'confirmed' && localConsole(dir);
  } catch {
    throw new Error('The Mac could not complete verification. No report was changed.');
  }
}

export function deviceLossCommand(dir: string, action: string): string {
  if (!fs.existsSync(path.join(dir, 'config.json'))) throw new Error('Open Terminal in the folder of an installed agent.');
  if (!localConsole(dir)) throw new Error('Use Terminal on the Mac as the administrator who owns this agent.');
  const loss = new DeviceLoss(dir);
  const identity = new MachineIdentityManager(dir);
  const self = identity.hasIdentity() ? identity.loadIdentity().machineId : null;
  const others = self ? identity.getActiveMachines().filter(m => m.machineId !== self) : [];
  const peers = others.map(m => m.machineId);
  const names = (ids: string[]) => others.filter(m => ids.includes(m.machineId))
    .map(m => m.entry.nickname || m.entry.name || 'an unnamed computer').join(', ');
  if (action === 'report' || action === 'withdraw') loss.change(action, () => verify(dir, action === 'withdraw'));
  else if (action !== 'status') throw new Error('Choose report, withdraw or status.');
  const rows = loss.history();
  const pending = loss.pending(peers);
  const status = rows.length % 2 ? 'Reported at ' + new Date(rows[rows.length - 1].at).toISOString() : 'No open local report';
  const remote = peers.filter(id => loss.peerHistory(id).length % 2 === 1);
  return os.hostname() + ': ' + status + '. Access is unchanged.'
    + (loss.awaitingAlert() ? ' The alert is waiting for the local server and alerts channel.' : '')
    + ' Not confirmed yet by: ' + (names(pending) || 'none') + '.'
    + ' Open reports from other machines: ' + (names(remote) || 'none recorded') + '.';
}
