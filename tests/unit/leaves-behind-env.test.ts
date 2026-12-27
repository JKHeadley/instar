import { expect, it } from 'vitest';
it('leaves a variable behind', () => { process.env.TRIAL_LEFT_BEHIND = '1'; process.env.LANG = 'xx_XX'; expect(process.env.LANG).toBe('xx_XX'); });
