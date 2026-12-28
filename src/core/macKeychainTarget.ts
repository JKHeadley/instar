import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { withSyncOp } from './InFlightSyncOpMarker.js';

export interface MacItem {
  service: string;
  account: string;
  legacy?: boolean;
  requiredFile?: string;
}

export interface MacTarget {
  account: string;
  file: string;
  exists: boolean;
}

function unavailable(): never {
  throw new Error('Could not confirm the Mac keychain location. Check keychain access and try again.');
}

export function keychainFile(answer: string | null, isFile = regularFile): string {
  const file = /^"(\/[^"\r\n]+)"$/.exec(answer?.trim() ?? '')?.[1];
  if (!file) unavailable();
  try {
    if (!isFile(file)) unavailable();
  } catch {
    unavailable();
  }
  return file;
}

function regularFile(file: string): boolean {
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}

/** The sync and async callers follow the same metadata queries. Only item-not-found yields null. */
export function* keychainTarget(item: MacItem, isFile = regularFile): Generator<string[], MacTarget, string | null> {
  const service = ['find-generic-password', '-s', item.service];
  const scope = item.requiredFile ? [item.requiredFile] : [];
  let account = item.account;
  let metadata = yield [...service, '-a', account, ...scope];
  if (metadata === null && item.legacy) {
    metadata = yield [...service, ...scope];
    if (metadata !== null) {
      const matches = [...metadata.matchAll(/^\s*"acct"<blob>="([^"\r\n]+)"$/gm)];
      if (matches.length !== 1) unavailable();
      account = matches[0][1];
    }
  }
  if (metadata === null) {
    if (item.requiredFile) unavailable();
    const file = keychainFile(yield ['default-keychain'], isFile);
    return { file, account, exists: false };
  }
  const locations = [...metadata.matchAll(/^keychain: (.+)$/gm)];
  if (locations.length !== 1) unavailable();
  const file = keychainFile(locations[0][1], isFile);
  if (item.requiredFile && file !== item.requiredFile) unavailable();
  return { file, account, exists: true };
}

export function resolveMacTarget(item: MacItem, run = execFileSync): MacTarget {
  const plan = keychainTarget(item);
  let step = plan.next();
  while (!step.done) {
    const args = step.value;
    let result: string | null;
    try {
      result = withSyncOp(() => run('/usr/bin/security', args, {
        encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'], killSignal: 'SIGKILL',
      }));
    } catch (error) {
      if ((error as { status?: number })?.status !== 44) unavailable();
      // @silent-fallback-ok: Only status 44 means the item is absent. Every other failure stops above.
      result = null;
    }
    step = plan.next(result);
  }
  return step.value;
}

export async function resolveMacTargetAsync(item: MacItem, timeout: number): Promise<MacTarget> {
  const plan = keychainTarget(item);
  let step = plan.next();
  while (!step.done) {
    const args = step.value;
    const result = await new Promise<string | null>((resolve, reject) => {
      execFile('/usr/bin/security', args, { timeout, encoding: 'utf8' }, (error, stdout) => {
        if (!error) resolve(stdout);
        else if (error.code === 44) resolve(null);
        else reject(new Error('Could not check the Mac keychain. No changes were made.'));
      });
    });
    step = plan.next(result);
  }
  return step.value;
}

export function quotedKeychainField(field: string): string {
  if (!field || /["'\\$\x60\u0000-\u001f\u007f]/u.test(field)) unavailable();
  return '"' + field + '"';
}
