# Adopting PR 3788: card links also offer "Open the app"

Adopted by echo-one-decision-card under the Chief of Staff's order (3d82d718, 2026-12-03 14:02: adopt 3788, fix both failures, keep the original author credit). Driven by docs/specs/telegram-card-approval-buttons.md §2.

## What changes

- The instar.sh link page (`site/public/a/index.html`, `site/public/a.js`) shows a second button, **Open the app**, only for a valid card link. It opens the agent's home in the app (`t=home`, same agent id), because app builds 147 and 148 show an invalid-link screen for card links. A one-line note shown only with that button says when to use it and where it goes ("If your app says the link is not valid, tap Open the app: it opens your agent, and the card waits in Needs you."). Build 150 opens card links natively; the button and its note are removed after it ships (project row 5d-b).
- Three shared reject vectors pin the card id grammar: 15 hex, 17 hex, and a `wx_` prefix.
- `docs/design/screens.json` lists `dashboard/console/work-app-link.js` on the Work Board screen, the missing registration that failed `design-screen-registry.test.ts`.
- Comment and awareness text in `src/core/AgentLinks.ts` and `src/data/awareness/agent-links.md` now name the card target and the new button. This commit also carries the decision-audit record those two files lacked, the other failing check.

## 6c. Delight the user

The instar.sh link page for a card link had one main button, **Open in Instar**, beside **Copy link**. This change adds a quieter second button, **Open the app**, only for valid card links, so an owner on app build 147 or 148 (which cannot open card links yet) still has one tap into the app. Because the two labels sound alike, a small line under the buttons says when to use the second one and that it opens the agent, with the card waiting in Needs you.

1. Clear visual hierarchy: the headline stays first, and **Open in Instar** stays the one filled, coloured button; **Open the app** uses the existing quiet secondary style.
2. One obvious next action: the main button is unchanged and fully visible on arrival at phone width; both labels are whole words, with no truncation.
3. Calm spacing and type: the three buttons wrap onto two rows at 390 wide with the page's existing gaps; the new note uses the existing small-print style, with no awkward line breaks; the other small print is unchanged.
4. No internal ids or raw formatting: no ids or codes appear; the link's card id stays in the address only.
5. Polish across surfaces: this page is the same static page on every phone and computer browser; the apps and dashboard are untouched by this change.

Captured with Playwright at phone size (390 by 844, scale 2, touch on), from the page served locally, with an inert fixture card link (agent id of all a, card wc_0123456789abcdef), same state both times.

- Before: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/card-standard-audit/adopt-3788/shots/card-link-before-390.png
- After: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/card-standard-audit/adopt-3788/shots/card-link-after-390.png

## Review

1. **Over-block:** none. No parser rule changes; the new vectors pin what the parser already refuses.
2. **Under-block:** a person on build 147 or 148 lands on the agent's home, not the card; the card is one tap away in Needs-you. Accepted until build 150.
3. **Level of abstraction:** the fallback lives on the static page that already chooses the app link; no server change.
4. **Signal vs authority:** no decision point. A link opens a page and grants nothing; the app still checks pairing and access.
5. **Interactions:** the home link is built by the same `appLink` as the main button, so both stay in the shared grammar. Invalid links still show only the "not valid" block.
6. **External surfaces:** one visible button on instar.sh for card links. The page stays static, loads one same-origin script, and stores nothing.
7. **Multi-machine posture:** machine-independent by design: the link names the agent identity, not a machine; the page is static.
8. **Rollback:** revert this commit; no state or migration.

## Second-pass review

**Reviewer:** a fresh independent reviewer subagent, 2026-12-03 23:10 PST: CONCUR.

- Code: the home button gets its link and is shown only inside the valid-parse branch for `target === 'card'`; invalid links show only the "not valid" block. Its link is `appLink` with `t=home`, the same agent id, and no ref or comment. It is hidden by default (`[hidden]{display:none !important}`). There is no new script, network call or storage, and the CSP is unchanged.
- Pictures card-link-before-390.png and card-link-after-390.png match the code and the 6c claims: Open in Instar is still the only filled button, labels are whole, no ids show, the layout is calm at 390 wide.
- Vectors: it ran the page's `parseAgentLink`. 15 hex, 17 hex and `wx_` are refused, `wc_0123456789abcdef` is accepted, and both parsers run the reject vectors. The 8 review answers are accurate.
- Advisory, taken: "Open in Instar" and "Open the app" sound alike and nothing said the second opens the agent's home. The label stays the spec's wording (the Telegram notice uses the same words), and the page now carries the note above, shown only with the button and checked in the unit test. The After picture card-link-after-390.png was retaken with the note.
- It found a temporary fallback acceptable: the harm is low (it opens home, the card is one tap away in Needs you), and removal after build 150 is tracked as row 5d-b.
