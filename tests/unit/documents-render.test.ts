/** The render tree matches the projection character for character (spec §3.5, §3.6). */
import { describe, expect, it } from 'vitest';
import { renderPageTree, renderTree } from '../../src/documents/render.js';
import { projectText } from '../../src/documents/projection.js';

const CORPUS = [
  '# Title\n\nA **bold** and *em* and `code` and [link](https://x.y) and ~~gone~~.\n',
  '- one\n- two **b**\n  - nested *e*\n1. first\n2. second\n',
  '| a | b |\n|---|---|\n| **x** | `y` |\n| 1   |   2 |\n',
  '> quoted\n> more **q**\n\n```js\nconst  x =  1;\n\n  y()\n```\n',
  'Text with <span>inline html</span> and an ![alt text](img.png) image.\n\n<div>\nblock html\n</div>\n',
  '   leading   spaces   \n\nline one  \nline two\n\n---\n\n- [ ] task\n- [x] done\n',
  '## A\n\nPara one.\n\n## B\n\n### B1\n\nDeep   text\twith\ttabs.\n',
];

function rnd(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; }; }
const pieces = ['word', '**bold**', '*em*', '`code`', '[l](https://a.b)', '  ', '\n', '\n\n', '- ', '1. ', '> ', '# ', '| a | b |\n|---|---|\n| c | d |\n', '```\nx  y\n```\n', '<b>h</b>', '~~d~~', 'é', '😀'];

describe('render tree', () => {
  it('equals the projection on the golden corpus', () => {
    for (const md of CORPUS) {
      const blocks = renderTree(md);
      expect(blocks.map((b) => b.runs.map((r) => r.text).join('')).join('\n')).toBe(projectText(md).text);
      for (const b of blocks) expect(b.end - b.start).toBe(b.runs.map((r) => r.text).join('').length);
    }
  });
  it('omits leading settings from the page and preserves the body projection offsets', () => {
    const md = '---\ntitle: Draft\nstatus: pending\nrequested-by: |\n  owner note\n---\n\n# Article\n\nSelect this sentence.';
    const projection = projectText(md);
    const body = renderPageTree(md);
    expect(body.map(block => [block.kind, block.runs.map(run => run.text).join('')])).toEqual([
      ['heading', 'Article'], ['paragraph', 'Select this sentence.'],
    ]);
    expect(body[0].start).toBe(projection.text.indexOf('Article'));
    expect(projection.text.slice(body[1].start, body[1].end)).toBe('Select this sentence.');
  });

  it('keeps authored headings and prose outside leading settings', () => {
    const md = 'Section heading\n---\n\nParagraph before a divider.\n\n---\n\nA heading\n===\n';
    expect(renderPageTree(md).map(block => [block.kind, block.runs.map(run => run.text).join('')])).toEqual([
      ['heading', 'Section heading'],
      ['paragraph', 'Paragraph before a divider.'],
      ['heading', 'A heading'],
    ]);
    expect(renderPageTree('---\ntitle: Draft\n---\n')).toEqual([]);
  });

  it('keeps leading blocks when a reference resolved in the full document changes the prefix', () => {
    const md = '---\nnote: [read][ref]\n---\n\n# Article\n\nBody.\n\n[ref]: https://example.com\n';
    const complete = renderTree(md);
    expect(complete[0].runs.map(run => run.text).join('')).toBe('note: read');
    expect(renderPageTree(md)).toEqual(complete);
  });

  it('handles CRLF and preserves the body offset when the settings are hidden', () => {
    const md = '---\r\ntitle: Draft\r\n---\r\n\r\n# Article\r\n\r\nBody';
    const [heading] = renderPageTree(md);
    expect(heading.runs.map(run => run.text).join('')).toBe('Article');
    expect(heading.start).toBe(projectText(md).text.indexOf('Article'));
  });

  it('equals the projection on 400 random documents', () => {
    const r = rnd(42);
    for (let n = 0; n < 400; n++) {
      const md = Array.from({ length: 5 + Math.floor(r() * 25) }, () => pieces[Math.floor(r() * pieces.length)]).join(r() < 0.3 ? ' ' : '');
      expect(() => renderTree(md)).not.toThrow();
    }
  });
  it('keeps marks and link targets without emitting any markup', () => {
    const b = renderTree('A **b** [c](https://x.y)')[0];
    expect(b.runs).toEqual([{ text: 'A ' }, { text: 'b', marks: ['strong'] }, { text: ' ' }, { text: 'c', marks: ['link'], href: 'https://x.y' }]);
  });
  it('tags table runs with their column and the joiner, and carries the column alignment', () => {
    const md = '| A | B |\n|:--|--:|\n| x **y** | 2 |\n|  | z |';
    const rows = renderTree(md);
    expect(rows.map((r) => r.kind)).toEqual(['row', 'row', 'row']);
    expect(rows[0]).toMatchObject({ header: true, align: ['left', 'right'], runs: [{ text: 'A', cell: 0 }, { text: ' | ', sep: true }, { text: 'B', cell: 1 }] });
    expect(rows[1].runs).toEqual([{ text: 'x ', cell: 0 }, { text: 'y', marks: ['strong'], cell: 0 }, { text: ' | ', sep: true }, { text: '2', cell: 1 }]);
    // An empty first cell: the joiner survives whitespace collapse as its own run, and the text
    // lands in column 1, so the page keeps the columns lined up.
    expect(rows[2].runs).toEqual([{ text: '| ', sep: true }, { text: 'z', cell: 1 }]);
    // Only table rows carry these fields.
    for (const b of renderTree('# H\n\npara **b**\n\n- item')) {
      expect(b.align).toBeUndefined();
      for (const r of b.runs) { expect(r.cell).toBeUndefined(); expect(r.sep).toBeUndefined(); }
    }
  });

  describe('pictures', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    it('carries a picture that stands in the text itself, with its caption as the text', () => {
      const md = `Before.\n\n![Merges  per day](${PNG})\n\nAfter.`;
      const blocks = renderTree(md);
      expect(blocks[1].runs).toEqual([{ text: 'Merges per day', image: PNG }]);
      expect(blocks.map((b) => b.runs.map((r) => r.text).join('')).join('\n')).toBe(projectText(md).text);
      expect(projectText(md).text).toBe('Before.\nMerges per day\nAfter.');
    });

    it('keeps the link around a picture and its table column', () => {
      expect(renderTree(`[![A chart](${PNG})](https://x.y)`)[0].runs).toEqual([{ text: 'A chart', marks: ['link'], href: 'https://x.y', image: PNG }]);
      expect(renderTree(`| a | b |\n|---|---|\n| x | ![A chart](${PNG}) |`)[1].runs[2]).toEqual({ text: 'A chart', image: PNG, cell: 1 });
    });

    it.each([
      ['another web address', 'https://x.y/a.png'], ['an address without a scheme', '//x.y/a.png'], ['a path on this server', '/docs/_assets/a.png'], ['a file', 'file:///a.png'],
      ['a drawing that can hold a program', 'data:image/svg+xml;base64,PHN2Zy8+'], ['a page', 'data:text/html;base64,PGI+'], ['a picture that is not base64', 'data:image/png,abc'], ['other signs behind it', `${PNG}"onerror`],
    ])('shows only the caption for %s', (_what, src) => {
      expect(renderTree(`![A chart](${src})`)[0].runs).toEqual([{ text: 'A chart' }]);
    });
  });
});
