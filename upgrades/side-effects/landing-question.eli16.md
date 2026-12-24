# A finished change no longer waits because GitHub was silent once

Change class: correction — corrects: observed: on 24 December 2026 the landing of pull request #5071 was refused after one GitHub timeout and was not offered again — surface: the second offer of a green change after a failed read

Before a finished change joins the project, the landing step asks GitHub a few questions. One of them is whether other changes build on this one, so that they are not closed by mistake.

On 24 December GitHub did not answer that question in time. The step stopped, which is right, because it did not know the answer. But it did not ask again. The finished change lay there until the regular round came by three minutes later.

For other unanswered questions there is already a second try as soon as GitHub can be read again, at most three times for each change. This question now gets the same second try. If GitHub does answer and the answer is no, nothing is tried again.
