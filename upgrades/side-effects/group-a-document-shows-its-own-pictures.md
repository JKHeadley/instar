- **Harm:** every picture in a document shows only its caption, since the first version of the document page of 18 November 2026. A plan or a report with a chart arrives without the chart, though documents are where agents put everything a person should read. Reported on 24 December 2026; it can be shown with any document that has one picture.
- **Smallest change:** a picture that stands in the text of the document itself is shown above its caption. One field on a piece of text, one image element on the page.
- **Left out on purpose:** pictures from a web address or a file path, a place to upload pictures, making pictures larger with a tap, and pictures in the comments.

# Side-Effects Review — Group: a document shows the pictures it carries

**Version / slug:** `group-a-document-shows-its-own-pictures`

**Change class:** correction — corrects: observed: on 2026-12-24, every picture in a document showed only its caption, never the picture, so a report with a chart reached its reader without the chart; reported to the Chief of Staff conversation and handed on in 8aeb0803 — surface: every document an agent writes for a person, in the browser and inside the iPhone and Mac apps

## Summary of the change

A picture written into the text of a document is shown above its caption. Tier 1, one renderer file and one page file with its style.

## Composition

The single member is upgrades/side-effects/a-document-shows-its-own-pictures.md, with its plain record upgrades/side-effects/a-document-shows-its-own-pictures.eli16.md and its release fragment upgrades/next/a-document-shows-its-own-pictures.md.

## Decision-point inventory

One, by form only: is this address a picture that the text itself carries. Everything else stays a caption.

## 1. Over-block

A picture in svg, and one without a caption, are not shown. Both are named to the agents who write.

## 2. Under-block

None known. A foreign address cannot match, and the security header of the page would stop it as well.

## 3. Level-of-abstraction fit

Simplest sound route: the text of a document already is stored, guarded, synchronized and versioned. A store for pictures would need all four a second time.

## Framework generality

The change is framework-agnostic: a document is markdown text and a web page, with no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Commenting, approving, comparing and selecting use the text of the document, which is unchanged.

## 6. External surfaces

The document page in the browser and inside the apps.

## 6b. Operator-surface quality

No control is added. The primary action of the page stays the button that sends the comments. No raw values are shown and nothing destructive is offered. At 390 by 844 the picture takes the width of the text and never makes the page wider.

## 6c. Delight the user

Before, a reader who was promised a chart found a lonely line, "Baskets of apples from June to September". Now the chart is there, and one look tells what three sentences had to.

1. Clear visual hierarchy: the picture stands between the paragraphs it belongs to, its caption smaller and calmer than the text.
2. One obvious next action: unchanged; the button for the comments stays the only one.
3. Calm spacing and type: rounded corners as on tables, the same distance to the text as between paragraphs.
4. No internal ids or raw formatting: the letters of the picture are never shown.
5. Polish matched across surfaces: one page serves browser, iPhone and Mac.

The pictures show the real page with the real renderer of both versions, at 390 by 844, twice the pixels, with an invented document.

- Before: docs/verification/document-pictures/picture-before.png
- After: docs/verification/document-pictures/picture-after.png

## 7. Multi-machine posture

replicated: the picture is part of the document text, which already travels to every machine of the agent with the document itself. Nothing new is stored beside it, and a document opened on another machine shows the same picture.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A document shows the pictures it carries, and still loads nothing from elsewhere.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; a loaded picture places the comment cards once.

## Evidence pointers

tests/unit/documents-render.test.ts and tests/unit/doc-page-pictures.test.ts

## Seen before

- **Searched:** the history of the renderer and the text projection, the specification of the document page, its tests, and open work on it.
- **Found:** no earlier change took pictures out. The first version already wrote the caption only. The specification decided one thing about pictures: a foreign one is not loaded, because loading it tells the other side who reads. That stays so.
- **Differs:** the specification also said such a foreign picture becomes a link. It never did; the sentence now says what is true, that the caption is shown.

## Constitution check

One run, completed, four possible findings.

- **Rule 57, Judgment Within Floors.** Caption required. The necessity is technical and older than this change: every comment, quote and comparison hangs on the text of the document, and a piece without text has no place in it. Showing a picture without words would need a new projection version. What is lost is small, because the writer is an agent that is told to write the words, and a reader who cannot see the picture needs them.
- **Rule 103, Boundaries Come From Governance.** Drawings in svg. The governing text is the specification of the document page, section 3.6: safe rendering, nothing foreign is loaded. An image element does not run a program inside a drawing, so this is the smaller of two sound choices and not a claim that svg is dangerous there. Every chart can be written as png. If somebody needs svg, it is one word in one pattern.
- **Rule 123, An Instar Agent Always Serves a Team.** Who may see a picture is decided by the rules that already govern the words of the same document, because the picture is part of them: private by default, shared only by the owner. No second rule is added that could differ.
- **Rule 62, Live-User-Channel Proof Before Done.** Right. The pictures of the page and the tests are no proof in the real apps. The change is called done only after the installation, when a document with a picture has been opened once in the browser and once inside an app. That look is owed and is written in the side effects.

## Second-pass review

**Reviewer:** Ladder Operations, not the author (message add248d2 for the code and tests of head fa5470d3, 24 December 2026).

Verdict: PASS for code and tests. The pattern for an own picture is anchored at both ends; svg, pages, web addresses and paths stay captions, and the pattern is not slow. The security header of the page allows these pictures already. The caption stays the piece of text, so projection and offsets are unchanged, followed in a paragraph and in a table. The load event places the comment cards again and is safe before the version is there. Comparing two versions uses the caption only, so nobody sees the letters of a picture.

Two lines were asked for and stand in the side effects: a version in which only a picture was exchanged compares as if nothing had changed, and a picture without a caption shows nothing at all.

Pictures, both seen at full size, 390 by 844 (message 0333033f): picture-before.png shows only the words "Baskets of apples from June to September"; picture-after.png shows the chart in the width of the page, that sentence small below it, the text around it unchanged.
