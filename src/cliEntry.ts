#!/usr/bin/env node
/**
 * The package's `dist/cli.js` entry (the build step `scripts/install-cli-entry.mjs` puts this file
 * there and moves the full CLI, compiled from `src/cli.ts`, to `dist/cli-full.js`).
 *
 * CMT-3964: an updater's plain `migrate` must get its answer before anything heavy loads, so a
 * broken or slow dependency elsewhere cannot fail it into a legacy updater's destructive
 * fallback. This file imports only `postUpdateMigrateCommand.js`, which has no imports. Every
 * other invocation loads the full CLI unchanged.
 */
import { deferPlainUpdaterMigrate } from './commands/postUpdateMigrateCommand.js';

if (!deferPlainUpdaterMigrate(process.argv.slice(2))) {
  // A variable specifier: cli-full.js exists only after the build step renames the compiled CLI.
  const fullCli = './cli-full.js';
  await import(fullCli);
}
