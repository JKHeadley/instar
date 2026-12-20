/**
 * The built-in dangerous-command guard gives all its `gh` lookups one wall-clock budget
 * (DCG_DEADLINE, in seconds since the script started). It must stay under the shortest engine hook
 * timeout, so the shipped value is right for a real hook. In a test that checks what the guard DECIDES
 * with a fake `gh`, that budget only measures how busy the machine is: on a loaded one the guard runs
 * out and refuses a green merge with "gh exit 124" (20 Dec 2026).
 *
 * This returns the same guard with that one number raised out of reach. The budget itself is tested on
 * the shipped text, in tests/unit/dangerous-command-guard-fail-closed.test.ts. A guard that does not
 * hold exactly one budget line is an error, so a renamed budget cannot pass unnoticed.
 */
export function guardWithoutLookupBudget(guard: string): string {
  const line = /^([ \t]*DCG_DEADLINE=)\d+[ \t]*$/gm;
  const found = guard.match(line)?.length ?? 0;
  if (found !== 1) throw new Error(`expected one DCG_DEADLINE line in the guard, found ${found}`);
  return guard.replace(line, (_all, head: string) => `${head}3600`);
}
