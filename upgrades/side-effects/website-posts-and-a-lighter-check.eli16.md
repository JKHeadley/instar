# The website lists its blog posts again, and one check opens no files

**Change class:** correction — corrects: observed: the public blog index returned HTTP 404 on December 28, 2026 and five links pointed to missing sections; a clean installation of the website packages with npm failed on 29 December 2026 because the list of packages and the saved list of exact versions disagreed; the server stood still while the check of shortened conversations opened all their records again — surface: the pages and the guide of the public website and a clean installation of the website packages with npm and every answer of the server while that check runs

These three small changes share no file and are tested together.

The Blog link of the website led to a page that does not exist. Now it opens a list of the posts, newest first, each with its date and one sentence. Five links that led nowhere work again. Several pages of the guide described settings and choices that are different today; they now say what people really see.

The website keeps two lists of the packages it needs: one of what is required and one with the exact versions. Before a clean installation the program compares them, and it stopped, because they did not agree on one package. The second list is now brought up to date. Visitors of the website see no change.

When a long conversation is shortened, the agent keeps a record of it. A regular check looks whether each record is there. If one was missing, it opened all the others again at every round, up to fifty long files, and the agent could stand still meanwhile. What the check needs stands in the file names. It now reads only those, and its answers stay the same.

To undo all three, revert the change.

## The website lists its blog posts again and describes what people really see

Several pages sent readers looking for options they could not find. For example, setup no longer offers Gemini CLI. The updated pages explain the choices people actually see. Readers can also browse the blog without already knowing the address of a particular post.

Previously, a reader who followed a link to the blog could reach an error page even when the individual posts were there. The new page gathers the posts from their files during the site build. It sorts the dates so the most recent posts appear first. When a new post is added in the same format, the next build includes it without a separate edit to a list.

The wording on the setup, pairing and messaging pages also matters to someone following the instructions for the first time. A menu choice that no longer exists can leave a reader wondering whether they installed the wrong version. The revised pages describe the choices the software offers today.

A local build can check the pages it generates. The download address for the Mac is handled by a server, so it needs a separate check on the published site. Readers do not have to change any settings.

To undo the change, revert it.

## A clean copy of the website can install its packages again

A clean npm install in the website directory stopped before it installed the packages. The installer checks the list of required packages against the saved list of exact versions and found that they disagreed. Updating the saved list lets npm install the dependencies the site already declares.

For example, the site asks for version 3.10.4 of a package called @vercel/functions. The old list pointed to 2.2.13 at the top level. An older version is still needed by another package, so that copy remains available where the other package expects it. The corrected list lets both requirements be met together.

The reviewer tried the installation in a fresh folder with an empty cache and package scripts turned off. The earlier list stopped the install. With the corrected list the install finished, and npm checked the installed packages against their requirements successfully.

This matters to people using npm to work on the website from a clean copy. The published website uses a different installation command with pnpm. Visitors do not need to reinstall anything or change a setting.

To undo the change, revert it.

## One regular check no longer opens many files again and again

A conversation with the agent can get so long that its older part is replaced by a summary. The agent keeps a small record each time that happens, with the summary in it. A regular check then makes sure that each of these moments really left its record.

If one record was missing, the check opened all the others of that conversation again, at every round, to look for it. There can be fifty of them, each with a long text. While the disk was busy, the whole agent stood still for that, and answers came late.

The check never needed the text. It only wants to know when a record was made and for which session, and both are part of the file name. So now it reads the list of names and opens nothing.

The answers of the check stay the same. A new test makes sure that the names keep saying what the records say, so that a later change of the names cannot make the check blind without anybody noticing.
