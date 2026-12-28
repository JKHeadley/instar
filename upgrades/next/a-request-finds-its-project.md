# A request finds its project

## What Changed

A request that names no project is sorted into the project it plainly belongs to. The nightly question about each open request now carries the list of real projects with one line on what each is for. If none fits, the request stays without a project.

## What to Tell Your User

When you ask for something, your agent now notes which of your projects it belongs to, so you can ask what a project still owes you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Six new cases in three existing unit files and one in the existing end to end file. The model sees exactly the offered projects; a key that was not offered, a title, a number and "none" all leave the request without a project and keep its state; a named project and the project of the conversation come first; a closed project and one of a private conversation are not in the question; a request from a private conversation gets no list. End to end, the real server lists the request under the project the model chose from its own registry. On the old code five of these cases fail; the two others guard what already held.
