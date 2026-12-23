# Leaving the debug maps out of the package

Instar is written in one language and shipped in another. When we build it, the build also writes "source maps": small files that tell a debugging program which original line a built line came from. They are useful on a developer's computer, where the original files are at hand.

An installed agent never opens them. Its error messages name the built files, with or without the maps. Still, every install carried 6,898 of them, 67 MB on disk, copied onto every machine at every update.

We had meant to leave them out. The rule is already written in the ignore file at the top of the repository. The packing program does not use that file for the folder with the built code, because the package list names the folder. So the rule never worked, and nobody noticed.

The change is one line in the build. When we build a release, it writes the same rule into the folder itself, where the packing program does read it. A test packs a small sample both ways: a release leaves the maps out and keeps the code, and an ordinary build on a developer's computer stays as it was.

Taking the line out brings the maps back with the next release. Installed machines lose them at their next update. Fewer files may also make installs a little faster. We have not measured that, so we do not promise it.
