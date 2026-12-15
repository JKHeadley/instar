/**
 * Test-only helper for e2e tests that run ONE block cut out of a generated
 * hook. The generated hooks define the `ir_curl` shell function once, near
 * the top, and every block calls it; a block run on its own would fail with
 * "ir_curl: command not found" and print nothing. This returns that exact
 * definition, taken from the same generated source, to put in front of the
 * block. hooks-no-secret-argv.test.ts proves each full hook defines it
 * before the first call.
 */
export function irCurlDefinition(hookSource: string): string {
  const start = hookSource.indexOf('ir_curl() (');
  if (start < 0) throw new Error('generated hook defines no ir_curl function');
  const end = hookSource.indexOf('\n)\n', start);
  if (end < 0) throw new Error('generated hook ir_curl definition has no closing line');
  return hookSource.slice(start, end + 3);
}
