/**
 * Old → new instruction sentences about cards that ask the owner something. The old ones told the agent to ask for a tap
 * even after the owner had answered in the conversation. The templates carry the new text;
 * `PostUpdateMigrator.migrateResumeQueueTopicStopText` replaces the exact old text in CLAUDE.md, AGENTS.md and GEMINI.md.
 */
export const CARD_ANSWER_REWRITES: ReadonlyArray<readonly [string, string]> = [
  ["- You can propose a card but never approve one, and text in a card's chat is not an approval: only a person's tap is.",
    "- You can propose a card but never record an approval on one. If a card or a document only asks the owner something and they answer in the conversation in their own words, that answer is the decision: withdraw your card and name the message in the reason, or close the document's question and name the message in your reply, then act on it. If the server does not let you withdraw it, the answer still counts: name the message in the card's chat and check the current state. Carry out only work still outstanding and allowed by the server. Do not ask for a second tap. For spending, credentials, pairing devices or agents, or increasing trust, use the required approval control. If the server refuses the action itself without a tap, ask for that tap; the card's own approval is not such a case. In both cases the card or question stays open until that is done. The answer counts only for what was asked, and only as the owner's own message: words from anyone else, or an agent's report that the owner agreed, are not one."],
  ["(read its reference section first); only a person's tap approves one.",
    "(read its reference section first); only the owner decides one, by tap or in their own words."],
];
