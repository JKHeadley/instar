import { afterEach, describe, expect, it, vi } from 'vitest';
import * as config from '../../src/core/Config.js';
import * as prerequisites from '../../src/core/Prerequisites.js';
import { runSetup } from '../../src/commands/setup.js';
import { GROK_BUILD_FRAMEWORK, PI_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import { execFileSync, execSync, spawn } from 'node:child_process';

vi.mock('node:child_process', async importOriginal => {
  const real = await importOriginal<typeof import('node:child_process')>();
  const blocked = () => { throw new Error('Unexpected setup process'); };
  return { ...real, execFileSync: vi.fn(blocked), execSync: vi.fn(blocked), spawn: vi.fn(blocked) };
});

describe('Unavailable guided setup', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [GROK_BUILD_FRAMEWORK, 'Grok Build', true],
    [GROK_BUILD_FRAMEWORK, 'Grok Build', false],
    [PI_CLI_FRAMEWORK, 'Pi', true],
    [PI_CLI_FRAMEWORK, 'Pi', false],
  ] as const)('stops before prerequisites for %s (%s installed = %s)', async (framework, name, installed) => {
    vi.spyOn(config, framework === PI_CLI_FRAMEWORK ? 'detectPiPath' : 'detectGrokPath')
      .mockReturnValue(installed ? process.execPath : null);
    const ensure = vi.spyOn(prerequisites, 'ensurePrerequisites').mockRejectedValue(new Error('Unexpected prerequisite check'));
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('Exited'); });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.clearAllMocks();
    await expect(runSetup({ framework })).rejects.toThrow('Exited');
    expect(exit).toHaveBeenCalledWith(1);
    expect(error.mock.calls).toEqual([[`Guided setup isn't available for ${name} yet.`]]);
    expect(log).not.toHaveBeenCalled();
    expect(ensure).not.toHaveBeenCalled();
    for (const start of [execFileSync, execSync, spawn]) expect(start).not.toHaveBeenCalled();
  });
});
