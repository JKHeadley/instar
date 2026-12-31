# Side-Effects Review — Group: the website lists its blog posts again, and one check opens no files

**Version / slug:** `group-website-posts-and-a-lighter-check`

**Change class:** correction — corrects: observed: the public blog index returned HTTP 404 on December 28, 2026 and five links pointed to missing sections; a clean installation of the website packages with npm failed on 29 December 2026 because the list of packages and the saved list of exact versions disagreed; the server stood still while the check of shortened conversations opened all their records again — surface: the pages and the guide of the public website and a clean installation of the website packages with npm and every answer of the server while that check runs

1. **Harm, one per member:** (1) Whoever followed the Blog link of the website met a page that does not exist. Five links led to missing sections, and some setup instructions described choices that nobody finds. (2) A clean installation of the packages in the folder of the website stopped before it began. The saved list held an older version of one package than the list of required packages asks for. (3) When a long conversation is shortened, the agent keeps a record of it with the whole summary. A regular check looks whether each shortening has its record. As long as one of them had none, the check opened every record of that conversation again at each round. In the log of one night and morning the server stood still for that several times, up to some seconds, when the disk was busy.
2. **Smallest change:** (1) The pages in question are corrected, and the list of blog posts is built from the files of the posts. LIVE: when the website is published; no installation is needed. (2) Only the saved list of exact versions is brought in line with the list of required packages. LIVE: with the next clean copy of the website folder. (3) The check needs only the time and the session of a record, and both stand in its file name. It takes them from the list of names and opens no record. LIVE: with the installation.
3. **Left out:** (1) The agent, the installer, the sign-in and the permissions. At phone width the navigation still hides the Blog link, as before. (2) The published website is built with another program, whose command stays as it is. The content of the pages and the required packages do not change. (3) How often the check runs, what it decides, and the records themselves. Other places that read many small files are counted and repaired on their own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The website lists its blog posts again and describes what people really see | group-website-posts-and-a-lighter-check.md | upgrades/side-effects/website-posts-and-a-lighter-check.eli16.md |
| A clean copy of the website can install its packages again | group-website-posts-and-a-lighter-check.md | upgrades/side-effects/website-posts-and-a-lighter-check.eli16.md |
| One regular check no longer opens many files again and again | group-website-posts-and-a-lighter-check.md | upgrades/side-effects/website-posts-and-a-lighter-check.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small repair of its own, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the website a revert is enough. For the website packages a revert is enough. For the records a revert does.

## Side-effects questions

1. **Over-block:** No new check stops a reader or a build. None: a clean installation works or stops as before. A folder of records that cannot be read stops the check with an error, as before.
2. **Under-block:** A later post in another form can lose its title or date in the list. The saved list can get out of step again when somebody changes the required packages without it. A record with a right name and a broken content still counts as made.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The website gives no right and takes none. The change of the package list gives nobody a new right. The check reports and decides nothing about a session. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The website is built on its own and shares nothing with the running agent. It touches only one file of the website and no part of the agent. It only reads the names of files that another part writes in one step.
6. **External surfaces:** The website shows its blog list again, and its guide names the choices people really have; People who build the website from a clean copy get its packages with npm; The server answers without a stop while the check runs.
7. **Multi-machine posture:** The website reads nothing from the computers of an agent and changes nothing there. The change concerns only a copy of the website folder. Each computer checks the records of its own sessions.
8. **Rollback cost:** revert the commit, or one member's files. After a revert and the next publication the website shows the old pages. After a revert a clean installation with npm stops again; nothing is stored. After a revert the check opens the records again; nothing is stored.

## Framework generality

The website is the same for every agent program. The website is the same for every agent program. The records are kept the same way for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The website builds. A scan of its 156 pages with 13,958 internal links found no broken link and no missing section. The address for the Mac download is answered by the server and is looked at after the publication. No automated test changed.
- Before the change the installation stopped with an error that names the disagreement. With it all 18,982 cases of the 126 named files pass, none skipped. No new test was needed.
- Without the change exactly the three planned cases fail. With it all 228 named files pass on Linux; three cases of one of them are switched off there and do not count.

## 6b. Operator-surface quality

Pages of the public website change; no page of the dashboard does. No page of the website changes. No page for the records changes.

## 6c. Delight the user

The website shows its posts again, and the agent answers without a stop while a regular check runs.

The pictures come from a real browser with invented content.

Five pages of the website, 390 and 1280 points wide. The home page looks the same, so it has no pair here:

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-blog-390.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-blog-390.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-blog-1280.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-blog-1280.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-exo3-390.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-exo3-390.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-exo3-1280.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-exo3-1280.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-join-390.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-join-390.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-join-1280.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-join-1280.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-pair-390.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-pair-390.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-pair-1280.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-pair-1280.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-purpose-390.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-purpose-390.png

- Before: upgrades/side-effects/shots/restore-website-blog-index/before-purpose-1280.png
- After: upgrades/side-effects/shots/restore-website-blog-index/after-purpose-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The website gets no timer and no retry. The website packages get no timer and no retry. The check keeps its times; no new loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The website lists its blog posts again and describes what people really see: Earlier landed changes: none near. Words searched: website, posts, publication, describes, really, index, people, site.
  - A clean copy of the website can install its packages again: 2026-08-01 #? "site workspace / lockfile parity".
  - One regular check no longer opens many files again and again: 2026-12-27 #5434 "Recording without the disk is counted, not timed"; 2026-12-27 #5415 "A full minute inside a test no longer starts the test its own job"; 2026-12-30 #5706 "The regular look at usage records no longer makes the server wait for the disk".
- **Differs:** The list is built from the files of the posts, so nobody has to add a new post by hand. The required version stood in the first list already; now the second list names it too. The names carried the time and the session already; the check now uses them.

## Constitution check

Checked for each change by 30 December 2026 (the checks for the website; one check for the website packages; one check for the records), every run completed; every point is answered in the member's record: Completed checks for the website, the last remark answered in its record, One completed check for the website packages without a conflict, One completed check for the records with one remark, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/restore-website-blog-index/before-blog-390.png, upgrades/side-effects/shots/restore-website-blog-index/after-blog-390.png, upgrades/side-effects/shots/restore-website-blog-index/before-blog-1280.png, upgrades/side-effects/shots/restore-website-blog-index/after-blog-1280.png, upgrades/side-effects/shots/restore-website-blog-index/before-exo3-390.png, upgrades/side-effects/shots/restore-website-blog-index/after-exo3-390.png, upgrades/side-effects/shots/restore-website-blog-index/before-exo3-1280.png, upgrades/side-effects/shots/restore-website-blog-index/after-exo3-1280.png, upgrades/side-effects/shots/restore-website-blog-index/before-join-390.png, upgrades/side-effects/shots/restore-website-blog-index/after-join-390.png, upgrades/side-effects/shots/restore-website-blog-index/before-join-1280.png, upgrades/side-effects/shots/restore-website-blog-index/after-join-1280.png, upgrades/side-effects/shots/restore-website-blog-index/before-pair-390.png, upgrades/side-effects/shots/restore-website-blog-index/after-pair-390.png, upgrades/side-effects/shots/restore-website-blog-index/before-pair-1280.png, upgrades/side-effects/shots/restore-website-blog-index/after-pair-1280.png, upgrades/side-effects/shots/restore-website-blog-index/before-purpose-390.png, upgrades/side-effects/shots/restore-website-blog-index/after-purpose-390.png, upgrades/side-effects/shots/restore-website-blog-index/before-purpose-1280.png, upgrades/side-effects/shots/restore-website-blog-index/after-purpose-1280.png. Before, the blog address says "404"; now it says "Blog" and lists two posts with date and one sentence. The pairing page now says "expires after a short time (30 minutes by default)" where it said "a few minutes". The join page says that the check only notes a likely breach by default. The home page looks the same, because only its title and the target of its link changed. The team and the address in the pictures are invented.

## Member: The website lists its blog posts again and describes what people really see

- **Harm:** The blog address returned a 404, five links missed their sections and some setup instructions described unavailable choices.
- **Smallest change:** Correct the affected pages and build the blog index from the post files in the site.
- **Left out on purpose:** The agent, installer, login flow and permissions stay unchanged. A live check follows publication.

### Summary of the change

The blog address returned a 404, five links missed their sections and some setup instructions described unavailable choices. Correct the affected pages and build the blog index from the post files in the site.

### Decision-point inventory

The index reads local post metadata at build time and orders posts by date. It makes no access or publication decision.

### 1. Over-block

No new restriction is placed on visitors or contributors.

### 2. Under-block

A post that changes its metadata format may lose its title or date in the list. The build discovers post files automatically. It expects the current single-quoted title, publishDate and description fields. Other formats can leave a field blank.

### 3. Level-of-abstraction fit

Simplest sound route: Correct the affected pages and build the blog index from the post files in the site.

### Framework generality

The site build is independent of the agent framework and model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The agent, installer, login flow and permissions stay unchanged. A live check follows publication.

### 6. External surfaces

In the local build, visitors opening /blog/ see “Blog | Instar” and links to the posts. Check the live address after publication. The public site keeps its existing audience. No team or personal data is added. The correction stays open until Project Momentum opens the public home page and verifies the title, the blog index, all five repaired links and the Mac download route. Record the observed results before claiming completion. A local build alone cannot close this work.

### 6b. Operator-surface quality

The existing desktop Blog link now leads to the index. At phone width the navigation still hides that link. The index itself works at both widths. The examples use a fictitious team and an invalid test address. They do not send invitations or pair a device.

### 6c. Delight the user

A visitor reaching the blog sees two linked headlines, newest first, in place of a missing-page message. The date and short description separate each choice from the next. The longer headline wraps cleanly on the phone. The home page looks the same because only the link destination changed. The home images are retained as identical reference views. The pictures below compare the screens with visible changes at 390 by 844 and 1280 by 728.

The joining page puts the limits of the rules in their own card. The extra lines move the controls farther down on the phone, where the page scrolls. The pairing page keeps the expiry explanation beneath the copy button. The two passages about organization rules wrap within the available width.

Before: upgrades/side-effects/shots/restore-website-blog-index/before-blog-390.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-blog-390.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-blog-1280.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-blog-1280.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-join-390.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-join-390.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-join-1280.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-join-1280.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-pair-390.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-pair-390.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-pair-1280.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-pair-1280.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-exo3-390.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-exo3-390.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-exo3-1280.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-exo3-1280.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-purpose-390.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-purpose-390.png

Before: upgrades/side-effects/shots/restore-website-blog-index/before-purpose-1280.png

After: upgrades/side-effects/shots/restore-website-blog-index/after-purpose-1280.png

All 24 pictures were **opened by the reviewer**, Easy Setup for New People, on December 30, 2026.

### 7. Multi-machine posture

The change travels with a checkout of the site. It neither reads nor changes records shared by paired computers.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

In the local build, the blog index lists the posts and readers can see revised setup instructions. Publication still needs a live check. On December 30 the revised site built with the corrected npm lockfile. The scan covered 156 HTML files and 13,958 internal link occurrences. It found no broken static links or missing sections. The server handles /download/mac, so that route still needs a live check.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change runs no autonomous actions and introduces no new approval path.

### Evidence pointers

Local Astro build and internal link scan in site/. No automated test file changed. On December 30 the revised site built with the corrected npm lockfile. The scan covered 156 HTML files and 13,958 internal link occurrences. It found no broken static links or missing sections. The server handles /download/mac, so that route still needs a live check.

### Seen before

- **Searched:** Website setup, pairing, WhatsApp, the blog address and links within pages.
- **Found:** Outdated descriptions, a missing index and five broken links.
- **Difference:** The page lists posts directly from the published sources and the links point to existing sections.

### Constitution check

The runs of the constitution check on December 30 covered 113 standards. The local build establishes the output of the changed files. The public correction remains open until the home page, blog index, five links and Mac download route pass on the published site. The index discovers posts at build time without a manual listing step. It depends on the current metadata format and does not validate future formats.

The final review raised a self-hosting concern about missing metadata. An automated check compared the built index with the source posts. Both appeared exactly once with nonempty titles, dates and summaries, newest first. This check covers this release. It does not enforce future post formats in the site build.

### Second-pass review

**Reviewer:** Easy Setup for New People, December 30, 2026. PASS for test loading on 587b655fbe4d58f71645b55f95df20de5cf52373 against 9f49f82e.

The reviewer matched the six-file revision against Git. It resolves all five findings on swap behavior, generic examples, the optional sync schedule, authenticated requests and conditional feature claims. The reviewer confirmed the two posts supply the fields the index expects. This was a static review. Build and link checks are separate.

**Visual review.** Easy Setup for New People, December 30 at 14:43 Pacific. PASS. All 24 local pictures were **opened by the reviewer**. The home views match. The index replaces the missing page with two dated summaries. The revised passages fit horizontally. At phone width the Join button moves below the captured area and both Purpose pictures crop part of the unchanged heading under the menu. The reviewer had no objection to sealing.

- upgrades/side-effects/shots/restore-website-blog-index/after-blog-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/after-blog-390.png

- upgrades/side-effects/shots/restore-website-blog-index/after-exo3-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/after-exo3-390.png

- upgrades/side-effects/shots/restore-website-blog-index/after-home-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/after-home-390.png

- upgrades/side-effects/shots/restore-website-blog-index/after-join-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/after-join-390.png

- upgrades/side-effects/shots/restore-website-blog-index/after-pair-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/after-pair-390.png

- upgrades/side-effects/shots/restore-website-blog-index/after-purpose-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/after-purpose-390.png

- upgrades/side-effects/shots/restore-website-blog-index/before-blog-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/before-blog-390.png

- upgrades/side-effects/shots/restore-website-blog-index/before-exo3-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/before-exo3-390.png

- upgrades/side-effects/shots/restore-website-blog-index/before-home-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/before-home-390.png

- upgrades/side-effects/shots/restore-website-blog-index/before-join-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/before-join-390.png

- upgrades/side-effects/shots/restore-website-blog-index/before-pair-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/before-pair-390.png

- upgrades/side-effects/shots/restore-website-blog-index/before-purpose-1280.png

- upgrades/side-effects/shots/restore-website-blog-index/before-purpose-390.png

Tier 1. Runtime file: site/src/pages/blog/index.astro, site/src/layouts/Layout.astro, site/public/llms.txt and the affected website pages. Test file: Local Astro build and internal link scan in site/. No automated test file changed.

- **Harm removed.** The blog address returned a 404, five links missed their sections and some setup instructions described unavailable choices.
- **Smallest change.** Correct the affected pages and build the blog index from the post files in the site.
- **Left out on purpose.** The agent, installer, login flow and permissions stay unchanged. A live check follows publication.
- **Over-block and under-block.** No new checks block a reader or a build. A post that changes its metadata format may lose its title or date in the list. The build discovers post files automatically. It expects the current single-quoted title, publishDate and description fields. Other formats can leave a field blank.
- **Failure.** A post that changes its metadata format may lose its title or date in the list. The build discovers post files automatically. It expects the current single-quoted title, publishDate and description fields. Other formats can leave a field blank.
- **Does the server wait?** No. This change is confined to the website files.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change travels with a checkout of the site. It neither reads nor changes records shared by paired computers.
- **External surfaces.** In the local build, visitors opening /blog/ see “Blog | Instar” and links to the posts. Check the live address after publication. The public site keeps its existing audience. No team or personal data is added. The correction stays open until Project Momentum opens the public home page and verifies the title, the blog index, all five repaired links and the Mac download route. Record the observed results before claiming completion. A local build alone cannot close this work.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The correction stays open until Project Momentum opens the public home page and verifies the title, the blog index, all five repaired links and the Mac download route. Record the observed results before claiming completion. A local build alone cannot close this work.

### Seen before

- **Searched:** Website setup, pairing, WhatsApp, the blog address and links within pages.
- **Found:** Outdated descriptions, a missing index and five broken links.
- **Difference:** The page lists posts directly from the published sources and the links point to existing sections.

### Constitution check

The runs of the constitution check on December 30 covered 113 standards. The local build establishes the output of the changed files. The public correction remains open until the home page, blog index, five links and Mac download route pass on the published site. The index discovers posts at build time without a manual listing step. It depends on the current metadata format and does not validate future formats.

The final review raised a self-hosting concern about missing metadata. An automated check compared the built index with the source posts. Both appeared exactly once with nonempty titles, dates and summaries, newest first. This check covers this release. It does not enforce future post formats in the site build.

### Framework generality

The site build is independent of the agent framework and model.

## Member: A clean copy of the website can install its packages again

- **Harm:** Running npm ci in site/ stopped before installation because the locked version of @vercel/functions differed from the manifest.
- **Smallest change:** Update only site/package-lock.json to match the existing package manifest.
- **Left out on purpose:** The website deployment uses pnpm. Its installation command, the page content and the declared dependencies stay unchanged.

### Summary of the change

Running npm ci in site/ stopped before installation because the locked version of @vercel/functions differed from the manifest. Update only site/package-lock.json to match the existing package manifest.

### Decision-point inventory

npm resolves existing package requirements. The application makes no new decision.

### 1. Over-block

No new restriction is placed on visitors or contributors.

### 2. Under-block

If a later manifest edit leaves the lockfile behind, npm ci will report the disagreement again.

### 3. Level-of-abstraction fit

Simplest sound route: Update only site/package-lock.json to match the existing package manifest.

### Framework generality

The site build is independent of the agent framework and model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The website deployment uses pnpm. Its installation command, the page content and the declared dependencies stay unchanged.

### 6. External surfaces

People building the website with npm can install the declared dependencies in a clean directory. The lockfile now resolves the direct dependency to "3.10.4". Visitors see no change. The public site has the same audience. No team or personal data is added.

### 7. Multi-machine posture

The change travels with a checkout of the site. It neither reads nor changes records shared by paired computers.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A clean copy of the website can install its packages with npm ci again. With installation scripts disabled, npm ci failed with EUSAGE on the earlier lockfile and succeeded on the corrected file. npm ls --all then passed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change runs no autonomous actions and introduces no new approval path.

### Evidence pointers

Clean npm ci --ignore-scripts and npm ls --all in site/. No automated test file changed. With installation scripts disabled, npm ci failed with EUSAGE on the earlier lockfile and succeeded on the corrected file. npm ls --all then passed.

### Seen before

- **Searched:** The site manifest, its lockfile and the deployment command.
- **Found:** The direct dependency required 3.10.4 and the lockfile selected 2.2.13.
- **Difference:** npm can resolve the direct version while keeping the older nested version needed by the adapter.

### Constitution check

The December 30 review checked 113 standards and found no conflict. The change affects clean npm installs in the site directory. The deployed site uses pnpm.

### Second-pass review

**Reviewer:** Small Failures, December 30, 2026. PASS on a90ff1b5 against 9f49f82e.

The reviewer used Node 24.14.1 and npm 11.11.0 with an empty cache and scripts disabled. npm ci failed with EUSAGE on the earlier lockfile and installed 511 packages with the corrected file. npm ls --all then passed. The older dependency remains nested under @astrojs/vercel. The review checked installation and the dependency tree only. The live site deploys with pnpm.

Tier 1. Runtime file: site/package-lock.json. Test file: Clean npm ci --ignore-scripts and npm ls --all in site/. No automated test file changed.

- **Harm removed.** Running npm ci in site/ stopped before installation because the locked version of @vercel/functions differed from the manifest.
- **Smallest change.** Update only site/package-lock.json to match the existing package manifest.
- **Left out on purpose.** The website deployment uses pnpm. Its installation command, the page content and the declared dependencies stay unchanged.
- **Over-block and under-block.** No new checks block a reader or a build. If a later manifest edit leaves the lockfile behind, npm ci will report the disagreement again.
- **Failure.** If a later manifest edit leaves the lockfile behind, npm ci will report the disagreement again.
- **Does the server wait?** No. This change is confined to the website files.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change travels with a checkout of the site. It neither reads nor changes records shared by paired computers.
- **External surfaces.** People building the website with npm can install the declared dependencies in a clean directory. The lockfile now resolves the direct dependency to "3.10.4". Visitors see no change. The public site has the same audience. No team or personal data is added.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After merge, verify npm ci --ignore-scripts from a clean copy of site/ and check npm ls --all. The deployed site uses pnpm.

### Seen before

- **Searched:** The site manifest, its lockfile and the deployment command.
- **Found:** The direct dependency required 3.10.4 and the lockfile selected 2.2.13.
- **Difference:** npm can resolve the direct version while keeping the older nested version needed by the adapter.

### Constitution check

The December 30 review checked 113 standards and found no conflict. The change affects clean npm installs in the site directory. The deployed site uses pnpm.

### Framework generality

The site build is independent of the agent framework and model.

## Member: One regular check no longer opens many files again and again

### Three questions

1. **Harm removed, and how often:** when a long conversation is shortened, the agent keeps a record of it with the whole summary. A regular check looks whether each shortening has its record. As long as one of them has none, the check opened every record of that conversation again at each round. In the log of one night and morning the server stood still for that several times, up to some seconds, when the disk was busy.
2. **Smallest change:** the check needs only the time and the session of a record, and both stand in its file name. It takes them from the list of names. No record is opened.
3. **Left out on purpose:** how often the check runs, what it decides, and the records themselves. Other places that read many small files are counted and repaired on their own.

### What is known and what is inferred

- A record with a right name and a broken content now counts as there; before, it was skipped. The writer puts a record in place in one step, so this is not expected.
- A folder that is there and cannot be read stops the round with an error, as before. It is not taken for a folder without records.
- If somebody changes the form of the file names, the check finds nothing. A test holds writer and reader of the name together.
- How much shorter the pauses get is counted after the installation.

### What changes

- `src/monitoring/PostCompactStore.ts`: one new function that gives time and session of the records from their names.
- `src/monitoring/compactionCanary.ts`: uses it.
- Three test cases in the two existing test files.

### 1. Over-block

None. The same records match as before.

### 2. Under-block

See the known limits: a broken record with a right name.

### 3. Level-of-abstraction fit

In the store of the records, which also makes the names.

### 4. Signal vs authority compliance

No permission is touched. The check only observes and reports.

### 4b. Judgment-point check

None. Time and session are compared as before.

### 5. Interactions

The briefing for a new start already reads the names of the same files in the same way. The function that opens the records stays; only tests use it now, to see what was written.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the check gives the same answers without opening a record. A memory for the records is out: they would stay in memory with their whole summaries, for two short facts. Failure prevented: a server that stands still over files it need not open. Guard: a case that counts the opened records, and one that compares names and records.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local-justification: physical-credential-locality, because a record can hold what was said in a conversation and stays on the disk of the computer on which the session ran. The check looks at this computer only, as before.

### Team posture
Who may see: unchanged. Who may act: unchanged. The check now sees less: names instead of summaries.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** earlier changes to this check and to its records, and other places that read many small files
- **Found:** the briefing for a new start was built to read names only; the check was built before it and never got that
- **Differs:** nothing is remembered between two rounds, so nothing can get old.

### Constitution check

Run once (30 December 2026, 113 rules checked): one remark.
- Verify the State, Not Its Symbol (Rule 26): half accepted and changed. The first version took a folder that could not be read for a folder without records. Now it stops with an error, as the check did before, and a test case holds that. The other half is kept: a finished file name says that the record was made, because the writer puts each record in place in one step, and whether it was made is all this check asks. A record with a right name and a broken content is named under the known limits.

### Second-pass review

**Reviewer:** Context Budget (non-author), CODE PASS on 946e9c52 with base 9f49f82e. First read on an earlier head: read the whole difference, the matching loop, the writer, the route that calls it, the paper, and then the three changed lines after the constitution check. The match needs time and session only; a folder that cannot be read stops the round with an error, as before; a broken record with a right name is agreed as a known limit; the case that ties the names to the records is enough. No tests run by the reader. Afterwards the new function was moved to another place in the same file, because the check for silent errors looks twenty lines behind an older catch and reached into it. The moved text and all lines against the base are the same; the reader compared both heads and the PASS holds.
