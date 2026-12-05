# Building area review: "A Design Composes With Instar's Shipped and In-Progress Designs" (2026-11-29)

Date: 2026-11-29. The change adds one ratified article to the Building family of `docs/STANDARDS-REGISTRY.md`, "A Design Composes With Instar's Shipped and In-Progress Designs", as a child of *Occam's Razor — Simplest Robust Route*. Occam's Razor's Tree placement names it back as its tree node. The change also adds P27 in `docs/INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md` and Q7 in `skills/spec-converge/templates/reviewer-lessons-aware.md`, and moves the ratchet count from 103 to 104. This review records the family audit for the changed family content.

## Ratification

The operator answered "yes" at 13:43 PST on 2026-11-29 (Telegram topic 144201) to the exact rule: "A design composes with Instar's shipped and in-progress designs. Finding the ones it touches is part of the design, and the review is given them." The article's Rule field is exactly those two sentences. All other text is elaboration in the In practice, Fails, Judgment-bound, Earned from and Traces fields.

## Review

- **Author:** Echo (the Token Pacing session). The case study is at https://echo-studio.dawn-tunnel.dev/docs/fc37099e-9c1e-4287-91cf-c49dcbbcb9ea.
- **Independent reader:** an independent reviewer subagent with no authoring role. It read the change statically and ran the registry lints, in three rounds.
  - **Round 1, CONCERN.** Three DESIGN findings:
    - the Rule carried elaboration beyond the ratified text;
    - Fails added an owner-presentation gate the operator had not ratified;
    - Q7 added a finding the article did not state.
    It also raised precision findings: the reviewer-inputs wording, an unverified ownership claim, and the P27 scope wording.
  - **Round 2, CONCERN.** P27 still held the old elaboration in its Statement, and a "before showing to the owner" line in Translation.
  - **Round 3:** both fixed. The reviewer had stated it would accept the change once those two were fixed.
  - The registry Rule is now exactly the ratified text. Fails marks an early design as a draft instead of blocking it. Q7, P27 and the article now agree.
- **Overlap check:** no conflict with Occam's Razor, Constitutional Traceability, Self-Hosting, Friction Is a Spec, Notice + Solve Inefficiencies or Iterative Audit to Convergence. Occam's Razor is the right parent. Constitutional Traceability is "read with", not the parent.
- **Lints, all clean:**
  - `lint-registry-insertion-placement`: 104 articles
  - `lint-registry-tree-parentage`: 48 relations, all bidirectional
  - `lint-single-governing-obligation`
  - `lint-standard-code-backreference`
  - `generate-standards-hierarchy --check`

## Disposition

- No unresolved design question.
- The enforcement state is stated honestly as partial:
  - the reviewer question Q7 is in place;
  - no automated inventory of in-progress designs exists (tracked separately);
  - no gate stops an unreviewed design reaching the owner (a separate post-mortem fix, routed by the Chief of Staff).
- The family's reference-resolution floor is kept as recorded. This change lowers no floor.
