# An approved app stands on its project, the health view names slow folders, and git skips run-time files

**Change class:** correction — corrects: observed: read in the running system on 27 December 2026, an app written for one project whose version the owner had approved on the phone stood nowhere on that project, because only a second tap on an offer brought it there and that offer was never made; git calls in an agent’s home used a large share of a processor core because very many run-time files were neither in git nor in .gitignore, and nothing named the cause; git calls in an agent’s home went through every message and backup file at each check, because these folders were not in .gitignore, although git sync never carries them — surface: the row of a project on the Work page and in the apps and the system review in the signed-in health answer and every git status call in the home of an agent

These three small changes are tested together.

An app that you approved on your phone now stands on its project at once, without a second tap. If you remove it, it stays away.

If the folder of your agent fills with so many files that every git check gets slow, the health view now says so and names the fullest folders. Nothing is changed by itself.

Git checks in the folder of your agent get faster: messages, backups and other run-time files that never leave this computer now stand on the ignore list.

To undo all three, revert the change.

## An app you approved on your phone stands on its project without a second tap

Think of a workshop that builds a notice board for one room. The owner looks at the finished board, says yes and signs for it. The workers then put the board into the cellar and wait until somebody asks whether it may hang in the room it was built for. Nobody asks, so it stays in the cellar.

That is what happened with the small apps an agent writes for one project. You looked at a version on your phone and approved it with Face ID. The app could run from then on, but it did not appear on its project. A second question was needed for that, and it could be forgotten.

Now the signature is enough. The board hangs in its room as soon as you signed for it. If you take it down, it stays down, and nobody hangs it up again behind your back. A board you never signed for is not shown at all, and for every other page your agent still has to ask you first, one time.

Nothing is sent to you for it. The app is simply there when you open the project.

To undo the change, revert it.

## The health view says when git goes through too many files

Your agent works in a folder that git watches. Its own run-time files, such as messages and backups, lie there too. Git goes through every file that is neither saved nor on the ignore list, and it does so at each check. With very many files a check takes seconds, and every open session asks again and again. The computer gets slow, and nothing said why.

Now the regular review counts them once every six hours. Git itself does the counting, which takes about a second. Above 50,000 files the health view shows the number and the three folders with the most files. It sends you no message.

If git cannot finish the count within 20 seconds, that is reported too, because then every other check is just as slow.

The review changes nothing by itself. A folder belongs on the ignore list only when git sync does not carry it, and the advice says so.

To undo the change, revert it.

## Run-time folders no longer slow down git

Your agent works in a folder that git watches. It writes messages, backups and small counters there all the time. These files belong to this one computer, and git sync never takes them along.

But git did not know that. At every check it went through each of these files again. The longer an agent had been working, the slower every check became.

Now four folders stand on the ignore list: messages, backups, episodes and local. A new agent gets the lines at the start, an existing one with the update. Your own lines stay as they are, and a second update adds nothing twice.

Before a folder went on the list, the rule of git sync was read. Three of the folders were already kept local there. The fourth, with locks and counters of one computer, was meant to be local, but the rule did not say so. Now it does.

Folders for which nobody has shown this are not on the list.

To undo the change, revert it.
