import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';

// Exercise the installed script against deterministic local responses only.
export function prepareSync(project: string, scenario: string) {
  const scripts = path.join(project, '.claude', 'scripts');
  const bin = path.join(project, 'fixture bin');
  for (const d of [scripts, bin, path.join(project, '.git')]) fs.mkdirSync(d, { recursive: true });
  const script = path.join(scripts, 'git-sync-gate.sh');
  fs.copyFileSync('src/templates/scripts/git-sync-gate.sh', script);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh
case "$1" in
  remote) echo origin ;;
  status) [ "$SCENARIO" = clean ] && echo local ;;
  fetch) exit 0 ;;
  rev-parse) echo upstream ;;
  rev-list) case "$SCENARIO" in clean|skip) echo '0 0';; *) echo '1 1';; esac ;;
  merge-base) echo base ;;
  merge-tree)
    ext=json
    if [ "$SCENARIO" = code ]; then ext=ts; fi
    printf 'changed in both\\n  our  100644 abc example.%s\\n+<<<<<<< .our\\n' "$ext" ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 });
  vi.stubEnv('PATH', bin + path.delimiter + process.env.PATH);
  vi.stubEnv('SCENARIO', scenario);
  vi.stubEnv('CLAUDE_PROJECT_DIR', undefined);
  return script;
}
