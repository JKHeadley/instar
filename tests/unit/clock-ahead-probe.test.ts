import { expect, it } from 'vitest';
it('the evening of the trial', () => {
  const d = new Date();
  expect([d.getMonth(), d.getDate(), d.getHours()]).toEqual([11, 29, 17]);
});
