# The server answers while an old spare copy of the program is removed

After each update the server keeps a spare copy of the new version, so that it can be put back if something goes wrong. The spare copy of the version before is then no longer needed and is removed. Such a copy holds many thousands of files.

Until now the server removed the whole folder in one go. While it did that, it could do nothing else. Usually that was over after a few seconds. With a busy disk it once took much longer, and the server answered nobody. The app and the chats had to wait.

Now the server removes the folder one file at a time and does its other work in between. The program already had a function for this; the spare copy did not use it yet.

One thing needed care. When a removal takes many small steps, a restart can fall into the middle. A half-removed folder must never be taken for a whole copy, and it must not stay on the disk for good. So the folder gets another name before the first file goes, as before. The record notes that it is being emptied, and the mark that says whose folder it is goes last. After a restart the server recognises the folder and removes the rest.

What is kept, when a copy is replaced and what is checked before a removal have not changed.