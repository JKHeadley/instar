import net from 'node:net';
import type { ChildProcess } from 'node:child_process';

const given = new Set<number>();

/**
 * A free port for something this test starts on it later. It lies below the range the systems hand out
 * themselves (Linux from 32768, macOS from 49152), so another test's `listen(0)` cannot get the same
 * number between this look and the start. For the same reason it is the port for a test that needs
 * one where nobody listens: a port from `listen(0)` that was just closed can be given to another test at once.
 */
export async function freePort(): Promise<number> {
  for (let i = 0; i < 100; i++) {
    const port = 26_000 + Math.floor(Math.random() * 6_000);
    if (given.has(port)) continue;
    const free = await new Promise<boolean>((resolve) => {
      const probe = net.createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    if (free) { given.add(port); return port; }
  }
  throw new Error('100 tries found no free port between 26000 and 31999');
}

/**
 * Start the real server and wait until it answers. A 200 alone proves nothing: another program may have
 * taken the port. /health names the project only to a caller with this server's own token, so only our
 * own server is believed. If our server ends because the port is taken, it is started once more on a new one.
 */
export async function startOwnServer(o: {
  launch: (port: number) => ChildProcess; token: string; project: string; output: () => string; withinMs: number; port?: number;
}): Promise<number> {
  for (let attempt = 1; ; attempt++) {
    const port = (attempt === 1 && o.port) || await freePort();
    const child = o.launch(port);
    const ended = () => child.exitCode !== null || child.signalCode !== null;
    const until = Date.now() + o.withinMs;
    while (Date.now() < until && !ended()) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Authorization: `Bearer ${o.token}` }, signal: AbortSignal.timeout(2_000) });
        if (res.ok && ((await res.json()) as { project?: string }).project === o.project) return port;
      } catch { /* not ours, or not ready yet */ }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (attempt === 1 && ended() && /EADDRINUSE|already in use/.test(o.output())) continue;
    throw new Error(`the server did not come up on port ${port} (exit ${child.exitCode}):\n${o.output().slice(-4000)}`);
  }
}
