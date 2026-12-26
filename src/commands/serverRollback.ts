/**
 * `instar server rollback`: go back to the version kept beside the install while the server is
 * stopped, for the case that a new version does not come up. It does what the rollback of a running
 * server does to the install, and starts, stops and ends nothing. Stop the launcher first and make
 * sure that no start is under way: a server that does not listen yet is not seen.
 *
 * The downgrade guards and hooks of the running server are not built here. Every one of them lets a
 * target of OFFLINE_ROLLBACK_MINIMUM or newer pass without changing anything, so an older target is
 * refused instead. server-rollback.test.ts holds that against the real guards and turns red when a
 * further guard or hook is registered anywhere in src.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { detectProjectDir } from '../core/Config.js';
import { UpdateChecker, type RollbackResult } from '../core/UpdateChecker.js';
import { versionAtLeast } from '../core/poolSignedReads.js';
import { AGY_FRAMEWORK_MIN_VERSION } from '../providers/adapters/antigravity-cli/frameworkPinHold.js';
import { AGY_POOL_ROW_SKIP_MIN_VERSION } from '../providers/adapters/antigravity-cli/downgradeHold.js';
import { POLICY_MIN_VERSION } from '../threadline/MachineLocalPairingPolicy.js';

export const OFFLINE_ROLLBACK_MINIMUM = [AGY_FRAMEWORK_MIN_VERSION, AGY_POOL_ROW_SKIP_MIN_VERSION, POLICY_MIN_VERSION]
  .reduce((highest, v) => (versionAtLeast(highest, v) ? highest : v));

/** True unless a connection to the server's own port is refused: any other answer may be a server. */
export function mayBeListening(port: number, host = '127.0.0.1', waitMs = 2_000): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (answer: boolean): void => { socket.destroy(); resolve(answer); };
    socket.setTimeout(waitMs, () => done(true));
    socket.once('connect', () => done(true));
    socket.once('error', (err: NodeJS.ErrnoException) => done(err.code !== 'ECONNREFUSED'));
  });
}

export async function rollbackWhileStopped(o: { checker: UpdateChecker; port: number; host?: string }): Promise<RollbackResult> {
  let result: RollbackResult;
  if (await mayBeListening(o.port, reachable(o.host))) {
    const version = o.checker.getInstalledVersion();
    result = { success: false, previousVersion: version, restoredVersion: version, message: `Rollback refused: something may be listening at the address of the server (port ${o.port}). If it is the server, ask it for the rollback or stop it first.` };
  } else {
    result = await o.checker.rollback({ reason: 'manual', stoppedServerMinimum: OFFLINE_ROLLBACK_MINIMUM });
  }
  const inPlace = o.checker.getShadowInstalledVersion();
  return { ...result, message: `${result.message} ${inPlace ? `Now in place: v${inPlace}` : 'No readable install is in place'}. This command did not start the server.` };
}

/** The address to try for a server bound to `host`: one bound to every address is asked on this machine. */
function reachable(host: string | undefined): string {
  if (host === '::') return '::1';
  return !host || host === '0.0.0.0' ? '127.0.0.1' : host;
}

/**
 * The address of the server, read straight from the settings file. Not loadConfig(): that opens the
 * vault and may write the file, and neither may happen here, least of all when the command refuses.
 * Null when it cannot be read; why is not said, because a parser's message quotes the file.
 */
export function serverAddress(stateDir: string): { port: number; host?: string } | null {
  let settings: { port?: unknown; host?: unknown } | null;
  try {
    settings = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf8')) as typeof settings;
  } catch {
    // @silent-fallback-ok (fail-closed): the command refuses and says that the settings cannot be read.
    return null;
  }
  const port = settings?.port ?? 4040;
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65_535) return null;
  return { port, ...(typeof settings?.host === 'string' ? { host: settings.host } : {}) };
}

export async function runServerRollback(options: { dir?: string }): Promise<void> {
  const stateDir = path.join(path.resolve(options.dir ?? detectProjectDir()), '.instar');
  const address = serverAddress(stateDir);
  if (!address) {
    console.log(`Rollback refused: ${path.join(stateDir, 'config.json')} cannot be read or holds no usable port. Nothing was changed.`);
    process.exitCode = 1;
    return;
  }
  const result = await rollbackWhileStopped({ checker: new UpdateChecker(stateDir), ...address });
  console.log(result.message);
  if (!result.success) process.exitCode = 1;
}
