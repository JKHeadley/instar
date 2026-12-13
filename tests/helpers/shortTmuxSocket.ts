import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

/**
 * A private tmux socket path inside the run's own tmux folder, short enough for the OS socket-path
 * limit (macOS: 104 bytes including the terminator; Linux: 108).
 *
 * Harm it removes: graph delegation tests gave tmux only a socket NAME (`-L graph-<uuid>`), so tmux
 * built `$TMUX_TMPDIR/tmux-<uid>/graph-<36-char uuid>`. Under the verifier and shadow runs that
 * reached 110 and 157 bytes, and `new-session` failed with "error connecting to ... (File name too
 * long)" (Studio x4, M5 x1, 12 Dec 2026). This path drops the `tmux-<uid>/` level and the long name
 * (`<TMUX_TMPDIR>/t-<8 hex>`), saving about 50 bytes.
 *
 * It stays in the folder the runner chose ($TMUX_TMPDIR, else the OS temp dir), so it never writes
 * outside a relocated, owner-checked temp root, and Local Verify's leftover reaper still finds an
 * orphaned server by its socket under the run temp folder, as before. When even this path is too
 * long, the root itself is too deep for a socket: it throws a named error saying so, not tmux's
 * "File name too long".
 */
export const UNIX_SOCKET_PATH_MAX = 103;

export function shortTmuxSocketPath(env: NodeJS.ProcessEnv = process.env): string {
  const root = env.TMUX_TMPDIR && env.TMUX_TMPDIR.trim() ? env.TMUX_TMPDIR : os.tmpdir();
  const socketPath = path.join(root, `t-${crypto.randomBytes(4).toString('hex')}`);
  if (Buffer.byteLength(socketPath) > UNIX_SOCKET_PATH_MAX) {
    throw new Error(`tmux socket root too deep: ${Buffer.byteLength(socketPath)} bytes over the ${UNIX_SOCKET_PATH_MAX}-byte socket limit (root ${Buffer.byteLength(root)} bytes)`);
  }
  return socketPath;
}
