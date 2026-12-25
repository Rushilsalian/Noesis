import { describe, expect, it } from 'vitest';
import { headingId, parseMarkdown } from './markdown';

describe('parseMarkdown', () => {
  it('keeps blank lines inside a fence and does not parse its content', () => {
    expect(parseMarkdown('```sql\nSELECT 1;\n\n## not a heading\n```')).toEqual([
      { type: 'code', lang: 'sql', code: 'SELECT 1;\n\n## not a heading' },
    ]);
  });

  it('nests an indented fence in its list item', () => {
    const [list] = parseMarkdown('1. First\n   ```sql\n   SELECT 1;\n   ```\n   After.\n2. Second');
    expect(list).toMatchObject({ type: 'list', ordered: true });
    if (list?.type !== 'list') throw new Error('expected a list');
    expect(list.items).toHaveLength(2);
    expect(list.items[0]?.blocks).toEqual([
      { type: 'paragraph', text: 'First' },
      { type: 'code', lang: 'sql', code: 'SELECT 1;' },
      { type: 'paragraph', text: 'After.' },
    ]);
  });

  it('parses tables, checklists, quotes and wrapped paragraphs', () => {
    expect(parseMarkdown('| A | B |\n|---|---|\n| 1 | 2 |')).toEqual([
      { type: 'table', head: ['A', 'B'], rows: [['1', '2']] },
    ]);
    expect(parseMarkdown('- [ ] Do it')).toMatchObject([{ type: 'list', items: [{ task: true }] }]);
    expect(parseMarkdown('> Quoted')).toEqual([{ type: 'quote', blocks: [{ type: 'paragraph', text: 'Quoted' }] }]);
    expect(parseMarkdown('one\ntwo\n\nthree')).toEqual([
      { type: 'paragraph', text: 'one two' },
      { type: 'paragraph', text: 'three' },
    ]);
  });

  it('ends a paragraph at a list with no blank line between', () => {
    expect(parseMarkdown('Intro:\n- a\n- b').map((b) => b.type)).toEqual(['paragraph', 'list']);
  });

  it('throws on an unclosed fence', () => {
    expect(() => parseMarkdown('```sql\nSELECT 1;')).toThrow(/Unclosed/);
  });

  it('builds heading ids', () => {
    expect(headingId('1. `SELECT *` in a view')).toBe('1-select-in-a-view');
  });
});
