/**
 * Directory containment decided by path component, never by string prefix:
 * `/x/echo-2` is NOT inside `/x/echo`. Used wherever a path must stay within a
 * project or agent home (the Orders start path, the resume queue).
 */
import path from 'node:path';

/**
 * True when `dir` is `root` itself or a directory nested inside it. Both are
 * resolved first, so a trailing slash or a `..` segment cannot change the
 * answer. Symlinks are not followed: resolve them first when that matters.
 */
export function isSameOrInsideDir(dir: string, root: string): boolean {
  const rel = path.relative(path.resolve(root), path.resolve(dir));
  // `..` or `../x` leaves root; a directory literally named `..foo` inside root does not.
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}
