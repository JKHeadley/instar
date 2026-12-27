/**
 * The sentence that closes the note on an uncertain Telegram delivery, written
 * by code. It is true for every reason; the reason itself stands beside it.
 * Nothing decides on it: the delivery stays unknown, no receipt is written and
 * nothing is sent again because of it.
 */
export async function describeUnknownDelivery(originId: string, reason: string): Promise<string> {
  const note = `No complete receipt from Telegram was recorded for this message, so it may or may not have arrived (${reason}). `
    + 'It is not sent again on a guess; only a receipt from Telegram can settle it.';
  console.info('[telegram-origin] delivery unknown', { originId, reason, note });
  return note;
}
