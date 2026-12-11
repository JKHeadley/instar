# Interaction family review: "At a Glance — Visuals Lead, Detail Waits for a Tap" (2026-12-11)

Date: 2026-12-11. The change adds one ratified article to the Interaction family of `docs/STANDARDS-REGISTRY.md`, "At a Glance — Visuals Lead, Detail Waits for a Tap", as a root article placed after the *Dashboard UX Standard* article. No existing article's text changes. The generated hierarchy line moves from 56 to 57 articles with no parent, and the ratchet count moves from 104 to 105. `src/scaffold/templates.ts` gains a header comment naming the standards that govern it. This review records the family audit for the changed family content.

## Ratification

The operator said on 2026-12-10 at 09:46 PT (Telegram topic 141385): "This should be an Instar standard". On 2026-12-11 at 00:03 PT he answered "1) registry yes" to the question whether that means a standards-registry article. The seven numbered rules in the Rule field are the agent's wording of his directive. The second quote is not in this repository, and the independent reader could not check it.

## Review

- **Author:** Echo (a helper of the session that owns the at-a-glance standard).
- **Independent reader:** a reviewer subagent with no authoring role. It read the change statically and ran the registry lints, in two rounds.
  - **Round 1, CONCERN.** One DESIGN finding: rule (3), "No sentences on the first screen", conflicts with `DS-DATA-12` as shipped, which allows the one headline sentence `DS-DATA-10` requires on every surface, while the article limited that allowance to the dashboard. Five PRECISION findings:
    - the machine checks were said to cover dashboard tabs, when they cover new and retrofitted tabs and count words and tiles;
    - Earned from said the page was headed "at a glance", which the feedback record does not state;
    - Earned from attributed the 150-word limit to the floor and not to `DS-DATA-10`;
    - floors F10 and F11 were called "the same idea", when F10 allows 150 words of prose;
    - the distinction from *Operator-Surface Quality* rested on "asks for nothing" and not on that article's five action rules.
  - **Round 2, ACCEPT.** All six were applied. The Rule field was left as it is. In practice now says the one headline sentence is allowed on every surface today, and that rule (3) as worded allows none, so the operator has not yet ruled on it.
- **Placement:** the reader judged independently that the article is a root and not a duplicate. *Operator-Surface Quality* governs action surfaces. The *Dashboard UX Standard* reaches the dashboard only. *Delight the User* covers the screens Instar ships and has no three-second test, tap rule or non-author proof. *Documents Stand on Their Own* governs documents written to be read in full.
- **Lints, all clean:**
  - `lint-registry-insertion-placement`: 108 articles
  - `lint-registry-tree-parentage`: 51 relations, all bidirectional
  - `lint-standard-code-backreference`
  - `lint-documented-only-countdown`
  - `lint-single-governing-obligation`
  - `lint-no-duplicate-definitions`
  - `generate-standards-hierarchy --check`

## Disposition

- No unresolved design question inside the article. One question is open for the operator and is stated in the article: whether the single headline sentence stays allowed.
- The enforcement state is stated honestly as partial:
  - `DS-DATA-12` is a review check;
  - nothing verifies that the non-author read took place;
  - a page an agent publishes outside this repository passes through no gate.
- The article carries no countdown. The countdown lint requires one only for the articles it lists, and this article is not one of them.
- The family's reference-resolution floor is kept as recorded at 8/13. This change lowers no floor.
- The direction guard holds the addition until the operator's approving review on the pull request. That is tracked separately.
