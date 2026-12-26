/**
 * One browser tab per window is the Linux driver's rule. Tab controls that a page draws itself are not
 * browser tabs. The shipped frame_and_document runs for real through python3 against a made-up window.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DRIVER = path.resolve('src/templates/scripts/browser/x-drive.py');
const PRELUDE = `
import importlib.util, json
from types import SimpleNamespace as NS
spec = importlib.util.spec_from_file_location('xd', ${JSON.stringify(DRIVER)})
xd = importlib.util.module_from_spec(spec); spec.loader.exec_module(xd)

class Node:
    count = 0
    def __init__(self, role, *children, uri='', showing=True):
        Node.count += 1
        self.path, self.role, self.children, self.uri, self.showing, self.parent = Node.count, role, children, uri, showing, None
        for child in children: child.parent = self
    def get_role(self): return self.role
    def get_parent(self): return self.parent
    def get_child_count(self): return len(self.children)
    def get_child_at_index(self, i): return self.children[i]
    def get_process_id(self): return 7
    def get_extents(self, _): return NS(width=800, height=600)
    def get_state_set(self): return NS(contains=lambda _: self.showing)
    def all(self):
        for child in self.children:
            yield child
            yield from child.all()

def tab(): return Node('tab')
def adrift():
    t = tab(); t.lost = True
    return t
def circling():
    t = tab(); t.circles = True
    return t
def page(*inside, uri='https://shop.example/', showing=True): return Node('document', Node('section', *inside), uri=uri, showing=showing)

def look(*parts):
    frame = Node('frame', *parts)
    for n in list(frame.all()):
        if getattr(n, 'lost', False): n.parent = None
        if getattr(n, 'circles', False): n.parent = n
    d = xd.Driver.__new__(xd.Driver)
    d.Atspi = NS(
        Role=NS(FRAME='frame', PAGE_TAB='tab', DOCUMENT_WEB='document'), StateType=NS(SHOWING='showing'), CoordType=NS(SCREEN=0),
        CollectionSortOrder=NS(CANONICAL=0), get_desktop=lambda _: Node('desktop', Node('application', frame)),
        Collection=NS(get_matches=lambda root, roles, *_: [n for n in root.all() if n.role in roles]),
        Document=NS(get_document_attributes=lambda n: {'URI': n.uri}))
    d.GLib = NS(Error=RuntimeError)
    d._rule = lambda roles=(), states=(): roles
    d.target = {'pid': 7}
    d.backend = NS(windows_of=lambda _: [1], geometry=lambda _: {'w': 800, 'h': 600})
    try:
        return d.frame_and_document()[1].uri
    except xd.Refuse as r:
        return ' '.join(r.message.split()[:2])
`;
// Without writing __pycache__ into the source tree.
const look = (parts: string): string =>
  JSON.parse(execFileSync('python3', ['-B', '-c', `${PRELUDE}\nprint(json.dumps(look(${parts})))`], { encoding: 'utf8' }));
const REFUSED = 'ERR multiple-tabs:';

describe('Linux driver: tab controls of a page', () => {
  it('one browser tab and a page with seven tab controls: the page is read', () => {
    expect(look('Node("strip", tab()), page(*[tab() for _ in range(7)])')).toBe('https://shop.example/');
  });

  it('tab controls in a frame inside the page are part of the page', () => {
    expect(look('Node("strip", tab()), page(page(tab(), tab(), uri="https://frame.example/"))')).toBe('https://shop.example/');
  });
});

describe('Linux driver: what stays refused', () => {
  it('two browser tabs, with and without tab controls in the page', () => {
    expect(look('Node("strip", tab(), tab()), page()')).toBe(REFUSED);
    expect(look('Node("strip", tab(), tab()), page(tab(), tab())')).toBe(REFUSED);
  });

  it('two visible page documents', () => {
    expect(look('Node("strip", tab()), page(), page(uri="https://other.example/")')).toBe(REFUSED);
  });

  it('a tab whose way up breaks off or never ends is counted', () => {
    expect(look('Node("strip", tab()), page(adrift())')).toBe(REFUSED);
    expect(look('Node("strip", tab()), page(circling())')).toBe(REFUSED);
  });

  it('a tab in one of the browser\'s own documents is counted', () => {
    expect(look('Node("strip", tab()), page(tab(), uri="chrome://tab-search.top-chrome/"), page()')).toBe(REFUSED);
  });

  it('one browser tab and a plain page are read as before', () => {
    expect(look('Node("strip", tab()), page()')).toBe('https://shop.example/');
  });
});
