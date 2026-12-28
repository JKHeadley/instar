import fs from 'node:fs';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import type { execFileSync } from 'node:child_process';

const MAX_INPUT_BYTES = 4000;

/** Whether this home has a keychain to store in. Without one, macOS opens a dialog that waits for a person.
 *  Throws when there is none or the question fails: to the callers that is a refused store. */
function hasDefaultKeychain(run: typeof execFileSync): boolean {
  const answer = withSyncOp(() => run('/usr/bin/security', ['default-keychain'],
    { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000, killSignal: 'SIGKILL' }));
  const file = /"(.+)"/.exec(answer)?.[1];
  return file !== undefined && fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}

/** Pass the key to the Security tool's input stream and verify the exact slot afterward. */
export function writeMacKeychainKey(
  run: typeof execFileSync,
  readBack: () => Buffer | null,
  service: string,
  account: string,
  key: Buffer,
): boolean {
  // The Security tool parses this line itself. Keep both selectors one quoted argument.
  if (!service || !account || /["'\\\u0000-\u001f\u007f]/u.test(service + account) || key.length !== 32) return false;
  const input = `add-generic-password -U -s "${service}" -a "${account}" -w ${key.toString('base64')}\n`;
  if (Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES) return false;
  if (!hasDefaultKeychain(run)) return false;
  withSyncOp(() => run('/usr/bin/security', ['-q', '-i'], { input, stdio: ['pipe', 'ignore', 'ignore'], timeout: 5000, killSignal: 'SIGKILL' }));
  return readBack()?.equals(key) === true;
}
