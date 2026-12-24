# Keeping the names of the people who wrote the work

Change class: correction — corrects: observed: on 23 December 2026 the landed commit of pull request #5042 no longer named the outside author whose work it carried — surface: the commit text of a group landing

Several finished changes can land in the project together, as one group. The step that lands them writes a short text into the project's history. That text should also name the people who wrote the work.

For a single change it did. For a group the list of names was always left empty. So the work of three people from outside landed without their names.

The step now reads the names from the group's own commits. It also writes them at the end of the text, because GitHub looks for them only there. If they cannot be read at that moment, the group still lands, only without the names. The three people are thanked by name in the release note, because the history itself is not rewritten.
