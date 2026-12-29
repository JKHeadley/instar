import type { TreeProjectMembership } from './conversationGraphRead.js';
import type { CreationPlacementView } from './CreationPlacementSnapshot.js';
import { nodeKey, type ConversationRef } from './conversationGraph.js';

export function ownerTreeProjectMembership(
  refs: readonly ConversationRef[], snapshot: CreationPlacementView | null,
  /** Conversation keys of projects in the projects registry: a project, unless a tracked project holds it. */
  registryProjects: ReadonlySet<string> = new Set(),
): ReadonlyMap<string, TreeProjectMembership> | null {
  if (!snapshot?.complete) return null;
  const keys = refs.map((ref) => ref.platform === 'telegram' ? `telegram:${ref.topicId}`
    : ref.platform === 'app' ? `app:${ref.conversationKey}` : null);
  const visible = new Map(keys.map((key, index) => [key, nodeKey(refs[index])]));
  const membership = new Map<string, TreeProjectMembership>();
  // A Chief of Staff confirmed project anywhere up the chain wins; a registry project places the chat only when no
  // tracked project holds it.
  const tracked = walk(refs, keys, visible, snapshot, (key) => snapshot.confirmedProjects.has(key));
  // A registry project whose own ancestry reaches another project is that project's child, not a root project.
  const either = registryProjects.size
    ? walk(refs, keys, visible, snapshot, (key) => snapshot.confirmedProjects.has(key) || registryProjects.has(key),
      (key) => registryProjects.has(key) && !snapshot.confirmedProjects.has(key))
    : tracked;
  for (const ref of refs) {
    const id = nodeKey(ref);
    // The tracked walk met an ancestor this reader may not see, or an unknown one. A registry project on the way there
    // is one he does see: it stays a project of its own for him, and nothing above it is hinted at. Else: withheld.
    if (!tracked.has(id)) {
      const near = either.get(id);
      if (near) membership.set(id, near);
      continue;
    }
    const first = tracked.get(id) ?? null;
    membership.set(id, first !== null ? first : (either.get(id) ?? null));
  }
  return membership;
}

function walk(
  refs: readonly ConversationRef[], keys: readonly (string | null)[], visible: ReadonlyMap<string | null, string>,
  snapshot: CreationPlacementView, isProject: (key: string) => boolean, nestable: (key: string) => boolean = () => false,
): Map<string, TreeProjectMembership> {
  const membership = new Map<string, TreeProjectMembership>();
  const ancestorProject = (start: string): boolean => {
    const seen = new Set<string>([start]);
    let key = snapshot.parents.get(start) ?? null;
    while (key && visible.has(key) && !seen.has(key)) {
      if (isProject(key)) return true;
      seen.add(key);
      key = snapshot.parents.get(key) ?? null;
    }
    return false;
  };
  for (const [index, ref] of refs.entries()) {
    let key = keys[index];
    const seen = new Set<string>();
    while (key && visible.has(key) && !seen.has(key)) {
      // A registry project inside another project is passed through, at any depth, so its own chats nest under it
      // inside the outer project instead of being cut loose when its row is folded in.
      if (isProject(key) && !(nestable(key) && ancestorProject(key))) {
        const directParent = snapshot.parents.get(keys[index] ?? '');
        const parentNodeKey = directParent ? visible.get(directParent) : undefined;
        if (!seen.size) membership.set(nodeKey(ref), key);
        else if (parentNodeKey) membership.set(nodeKey(ref), { projectConversationKey: key, parentNodeKey });
        break;
      }
      seen.add(key);
      const parent = snapshot.parents.get(key);
      // The walk reached a visible top-level conversation without passing a confirmed project, so
      // the chat is in no project: an explicit root (parent null, such as the Chief of Staff topic
      // or an unconfirmed project), or a Telegram topic present in the covered inventory with no
      // Chief placement record. This holds at any depth, not only for the chat itself. An
      // invisible or unknown ancestor still ends the loop above without an entry, so placement is
      // withheld. Certified group membership is checked separately.
      if (parent === null || (parent === undefined && key.startsWith('telegram:'))) {
        membership.set(nodeKey(ref), null);
        break;
      }
      key = parent ?? null;
    }
  }
  return membership;
}
