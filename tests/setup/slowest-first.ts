/**
 * Unit files that must start before all others. Vitest starts big files first when it has no
 * recorded times. These two are tiny, their cases come from a shared helper, and each runs about
 * two minutes on the M5: started last, they keep the whole lane waiting for two workers.
 */
export const START_FIRST = [
  'tests/unit/dangerous-command-guard-anchor-template.test.ts',
  'tests/unit/dangerous-command-guard-anchor-init.test.ts',
];

export function startFirst<T extends { moduleId: string }>(specs: readonly T[]): T[] {
  const first = (s: T) => START_FIRST.some((f) => s.moduleId.endsWith(`/${f}`));
  return [...specs.filter(first), ...specs.filter((s) => !first(s))];
}
