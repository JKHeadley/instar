import type { Server } from 'node:http';

/** In-process graph peers reuse pooled keep-alive sockets. Node's 5 s server idle timer can close a socket while a
 * loaded test process (1-5.5 s event-loop stalls) writes the next request onto it, so the call fails before any
 * response (a pre-response transport error; graph-bootstrap-peer-unavailable on #4654's run, 12 Dec 2026). Test-only:
 * production servers keep Node's defaults. Pair with closeFixtureServer, never a bare close(). */
export function holdFixtureSocketsOpen(server: Server): Server {
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 121_000;
  return server;
}

/** Stop a fixture server for real: stop accepting, then drop every socket (idle and active), then wait for close.
 * With long keep-alive a bare close() leaves an active socket serving further requests on the same listener and
 * its callback pending, so a simulated offline peer stays reachable and teardown can stall. */
export function closeFixtureServer(server: Server): Promise<void> {
  if (!server.listening) { server.closeAllConnections(); return Promise.resolve(); } // already stopped: drop any leftovers
  const closed = new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  server.closeAllConnections();
  return closed;
}
