/**
 * The daily job `templates-drift-verifier` (getDefaultJobs in src/commands/init.ts) starts this file
 * from the installed package's dist/ folder with plain node and names the agent's folder.
 *
 * Until December 2026 the job ran the TypeScript source with tsx, which no installed package has,
 * and a catch-all turned every failure into a success: it had never checked anything.
 *
 * Spec: docs/specs/telegram-delivery-robustness.md § 7. The check itself is
 * templates-drift-verifier.ts; the job's own gate honours the off switch.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVerifier, type VerifierResult } from './templates-drift-verifier.js';
import { DegradationReporter } from './DegradationReporter.js';

/**
 * Check one agent's own reply scripts. A finding goes to that agent's degradations.json, which its
 * digest reads; another agent on the same machine checks its own.
 */
export async function verifyOwnTemplates(agentHome: string): Promise<VerifierResult> {
  const stateDir = path.join(agentHome, '.instar');
  const reporter = DegradationReporter.getInstance();
  reporter.configure({ stateDir, agentName: path.basename(agentHome), instarVersion: 'daily-template-check' });
  return runVerifier({
    agentRoots: [agentHome],
    seenLogPath: path.join(stateDir, 'state', 'drift-verifier-seen.jsonl'),
    reporter,
  });
}

async function main(): Promise<void> {
  const result = await verifyOwnTemplates(path.resolve(process.argv[2] ?? process.cwd()));
  console.log(JSON.stringify({ verifier: 'templates-drift', ...result }));
  // A script that could not be read was not checked, so the run must not stand as a success.
  if (result.errors.length > 0) process.exitCode = 1;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(`templates-drift-verifier crashed: ${err instanceof Error ? err.stack : String(err)}`);
    process.exitCode = 1;
  });
}
