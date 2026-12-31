/**
 * Whether a session's screen changes within a few seconds. A session at work shows a running clock or new output;
 * tool names or token counts on a still screen say nothing, they may be left from earlier work.
 */
export const SCREEN_LOOK_GAP_MS = 5_000;

export async function screenChanges(capture: () => string | null, gapMs: number = SCREEN_LOOK_GAP_MS): Promise<boolean> {
  const before = capture();
  if (!before) return false;
  await new Promise((resolve) => setTimeout(resolve, gapMs));
  const after = capture();
  return !!after && after !== before;
}
