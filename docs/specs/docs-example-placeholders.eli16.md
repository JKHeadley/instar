# Clear placeholders in documentation examples

Some setup guides, design notes and historical upgrade notes contain phone-shaped values or personal-domain addresses in their examples. This change substitutes recognizable demonstration values so readers can tell that these examples are not contact information they should use. The surrounding instructions retain their meaning.

The edit covers sixteen existing Markdown files. It does not change the application, its settings, authentication, messages, tests or installed files. Existing historical commits remain available, so this is a cleanup of the current documents rather than a claim that old repository content has disappeared. One document whose subject is upstream authorship remains outside this cleanup.

A fresh reviewer checks the staged replacements for accidental changes to instructions and for consistent placeholders. Runtime tests would not establish anything about these wording changes; the normal repository checks still apply to the commit and pull request. A later, separate change will address examples in source comments and test fixtures. Readers do not need to change any account, contact details or running agent because of this documentation update.
