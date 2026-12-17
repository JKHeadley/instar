import fs from 'node:fs';
import path from 'node:path';
import { buildDefaultServiceSeams } from '../../src/localVerify/serviceSeams.js';

/** Only a fixture executable can be resolved. Never inherit the operator environment. */
export function failedMainLookup(dir: string, persistent: boolean) {
  const bin = fs.mkdtempSync(path.join(dir, 'metadata-'));
  const message = persistent ? 'gh: Service Unavailable (HTTP 503)' : 'PRIVATE_ERROR';
  const script = ['#!/bin/sh', 'echo called >> "$PATH/calls"', 'echo PRIVATE_OUTPUT', 'echo "' + message + '" >&2', 'exit 1', ''];
  fs.writeFileSync(path.join(bin, 'gh'), script.join('\n'), { mode: 0o700 });
  return {
    commitInfo: buildDefaultServiceSeams({ repo: 'o/r', resolveGitHubEnv: () => ({ PATH: bin }) }).commitInfo!,
    calls: () => fs.readFileSync(path.join(bin, 'calls'), 'utf8').trim().split('\n').length,
  };
}
