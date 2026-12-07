import { applyFormat, insertImage } from '@/lib/news/format';

describe('applyFormat', () => {
  it('wraps a selection in bold, or inserts and selects a placeholder', () => {
    expect(applyFormat('a word b', { start: 2, end: 6 }, 'bold')).toEqual({
      value: 'a **word** b',
      selection: { start: 4, end: 8 },
    });
    const empty = applyFormat('ab', { start: 1, end: 1 }, 'italic');
    expect(empty.value).toBe('a_italic text_b');
    expect(empty.value.slice(empty.selection.start, empty.selection.end)).toBe('italic text');
  });

  it('makes a link with the address selected', () => {
    const edit = applyFormat('see here', { start: 4, end: 8 }, 'link');
    expect(edit.value).toBe('see [here](https://)');
    expect(edit.value.slice(edit.selection.start, edit.selection.end)).toBe('https://');
  });

  it('prefixes every selected line, replacing another prefix, and toggles off', () => {
    const text = 'one\n- two\nthree';
    const listed = applyFormat(text, { start: 0, end: text.length }, 'numbered');
    expect(listed.value).toBe('1. one\n2. two\n3. three');
    const back = applyFormat(listed.value, { start: 0, end: listed.value.length }, 'numbered');
    expect(back.value).toBe('one\ntwo\nthree');
  });

  it('turns the line under the cursor into a heading', () => {
    expect(applyFormat('intro\ncosts\nend', { start: 8, end: 8 }, 'h2').value).toBe('intro\n## costs\nend');
  });

  it('inserts a table with the first heading selected', () => {
    const edit = applyFormat('x', { start: 1, end: 1 }, 'table');
    expect(edit.value).toContain('| Column | Column |');
    expect(edit.value.slice(edit.selection.start, edit.selection.end)).toBe('Column');
  });
});

describe('insertImage', () => {
  it('puts the image on its own line with the description selected', () => {
    const edit = insertImage('Para.', 5, 'https://utfs.io/f/a.jpg');
    expect(edit.value).toBe('Para.\n\n![Describe the image](https://utfs.io/f/a.jpg)\n\n');
    expect(edit.value.slice(edit.selection.start, edit.selection.end)).toBe('Describe the image');
  });

  it('reuses a known description, without brackets that would end it early', () => {
    const edit = insertImage('', 0, 'https://utfs.io/f/a.jpg', ' Site [phase 2]\nfrom above ');
    expect(edit.value).toBe('![Site phase 2 from above](https://utfs.io/f/a.jpg)\n\n');
    expect(edit.value.slice(edit.selection.start, edit.selection.end)).toBe('Site phase 2 from above');
  });
});
