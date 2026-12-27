import { expect, it, vi } from 'vitest';
import { isCpuStarved } from '../../src/core/cpuStarvation.js';
vi.mock('../../src/core/cpuStarvation.js', () => ({ isCpuStarved: () => 'mocked', cpuLoadRatio: () => 0, DEFAULT_MAX_LOAD_RATIO: 1 }));
it('leaves a mocked module behind', () => { expect(isCpuStarved()).toBe('mocked'); });
