/**
 * A fixed fixture process id that is never this test process or its parent.
 *
 * Code that guards its own process (`pid === process.pid` → "that is me") behaves differently when a
 * fixture's made-up holder pid happens to equal the test worker's real pid, which a busy host can hand
 * out. Route every made-up holder pid through this helper. Use process.pid directly where a test means
 * its own process.
 */
export function fixturePid(n: number): number {
  let pid = n;
  while (pid === process.pid || pid === process.ppid) pid += 100_000;
  return pid;
}
