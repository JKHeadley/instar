# A document shows the pictures it carries: side effects

**Change class:** correction — corrects: observed: on 2026-12-24, every picture in a document showed only its caption, never the picture, so a report with a chart reached its reader without the chart; reported to the Chief of Staff conversation and handed on in 8aeb0803 — surface: every document an agent writes for a person, in the browser and inside the iPhone and Mac apps

Tier 1. Runtime files: src/documents/render.ts, dashboard/docs/doc-page.js and dashboard/docs/doc-page.css. One line in src/data/awareness/instar-documents.md tells agents how to write a picture, one sentence each in docs/specs/instar-document-viewer.md and its overview says what is shown. Test files: tests/unit/documents-render.test.ts and tests/unit/doc-page-pictures.test.ts.

- **Harm removed.** Every picture in a document shows only its caption, since the first version of the document page of 18 November 2026. A plan or a report with a chart arrives without the chart, though documents are where agents put everything a person should read. Reported on 24 December 2026; it can be shown with any document that has one picture.
- **Smallest change.** A picture that stands in the text of the document itself is shown above its caption. One field on a piece of text, one image element on the page.
- **Left out on purpose.** Pictures from a web address or a file path, a place to upload pictures, making pictures larger with a tap, and pictures in the comments.
- **What counts as an own picture.** This is the point to look at. Only an address that begins with data:image/, is png, jpeg, gif or webp, and holds nothing but base64 letters to its end. A drawing in svg can carry a program and is not taken, though an image element would not run it. A web address, a path on this server, a file, a page and anything with other signs behind it show the caption, as before.
- **Nothing new is allowed on the page.** The security header of the page already permits pictures of this kind and no foreign ones. It is not changed. The page sets the address as an attribute of an image element; no text becomes markup.
- **Same sign-in.** The bytes travel inside the page data, behind the check that guards the words of the document. There is no new route and no file is read.
- **Comments keep their place.** The caption stays ordinary text. The renderer still refuses a document whose text differs from the projection by one letter, and no projection rule changed.
- **A picture without a caption** shows nothing at all, neither picture nor words, as before: a run without text does not exist in this renderer. The line for agents says that the caption is needed; a reader who cannot see needs it anyway.
- **A screen reader** hears the caption once; the image itself has an empty description, because the same words follow it.
- **The cards of the comments** beside the text on a wide screen are placed again when a picture has loaded, because it moves the text below it.
- **The cost for agents.** An agent that reads the whole text of a document also reads the letters of its pictures: 200 KB of picture are about 270,000 letters. That is why the line for agents asks for small pictures. Reading comments does not carry them. No limit is enforced; the existing limits of a request and of a version hold.
- **Comparing two versions** compares words, never the letters of a picture. A version in which only a picture was exchanged compares as if nothing had changed.
- **Existing agents** get the line with their next update: the feature notes in their instructions are rebuilt from these files each time.
- **Multi-machine posture.** replicated: the picture is part of the document text, which already travels to every machine of the agent with the document itself. Nothing new is stored beside it, and a document opened on another machine shows the same picture.
- **External surfaces.** The document page, in a browser and inside the apps, which show the same page. Not yet looked at inside the apps; owed once after the installation.
- **Rollback.** Revert the commit. No migration or state repair; documents with pictures then show their captions again.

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

## Framework generality

The change is framework-agnostic: a document is markdown text and a web page, with no branch on claude-code, codex-cli or gemini-cli.
