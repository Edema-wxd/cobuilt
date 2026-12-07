/**
 * The article editor's toolbar, as pure functions of (text, selection):
 * each returns the new text and what to select afterwards. The editor applies
 * the change through the textarea's own undo stack (docs/news-publishing.md).
 */

export type Format = 'bold' | 'italic' | 'link' | 'h2' | 'h3' | 'list' | 'numbered' | 'quote' | 'table';

export interface Selection {
  start: number;
  end: number;
}

export interface Edit {
  value: string;
  selection: Selection;
}

function wrap(value: string, sel: Selection, before: string, after: string, placeholder: string): Edit {
  const selected = value.slice(sel.start, sel.end);
  const text = selected || placeholder;
  const next = value.slice(0, sel.start) + before + text + after + value.slice(sel.end);
  const start = sel.start + before.length;
  return { value: next, selection: { start, end: start + text.length } };
}

const ANY_PREFIX = /^(#{1,6} |> |- |\d+\. )/;

/**
 * Expands the selection to whole lines. If every line already carries the
 * marker, it is removed; otherwise any existing prefix is replaced by it.
 */
function prefixLines(value: string, sel: Selection, marker: (index: number) => string, has: RegExp): Edit {
  const lineStart = value.lastIndexOf('\n', sel.start - 1) + 1;
  const nextBreak = value.indexOf('\n', Math.max(sel.end - (sel.end > sel.start ? 1 : 0), sel.start));
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const lines = value.slice(lineStart, lineEnd).split('\n');
  const strip = lines.every((line) => has.test(line));
  const changed = lines
    .map((line, index) => (strip ? line.replace(has, '') : marker(index) + line.replace(ANY_PREFIX, '')))
    .join('\n');
  const next = value.slice(0, lineStart) + changed + value.slice(lineEnd);
  return { value: next, selection: { start: lineStart, end: lineStart + changed.length } };
}

const TABLE = '\n| Column | Column |\n| --- | --- |\n| Value | Value |\n';

export function applyFormat(value: string, sel: Selection, format: Format): Edit {
  switch (format) {
    case 'bold':
      return wrap(value, sel, '**', '**', 'bold text');
    case 'italic':
      return wrap(value, sel, '_', '_', 'italic text');
    case 'link': {
      const text = value.slice(sel.start, sel.end) || 'link text';
      const next = `${value.slice(0, sel.start)}[${text}](https://)${value.slice(sel.end)}`;
      const urlStart = sel.start + text.length + 3;
      return { value: next, selection: { start: urlStart, end: urlStart + 'https://'.length } };
    }
    case 'h2':
      return prefixLines(value, sel, () => '## ', /^## /);
    case 'h3':
      return prefixLines(value, sel, () => '### ', /^### /);
    case 'list':
      return prefixLines(value, sel, () => '- ', /^- /);
    case 'numbered':
      return prefixLines(value, sel, (i) => `${i + 1}. `, /^\d+\. /);
    case 'quote':
      return prefixLines(value, sel, () => '> ', /^> /);
    case 'table': {
      const next = value.slice(0, sel.end) + TABLE + value.slice(sel.end);
      const start = sel.end + TABLE.indexOf('Column');
      return { value: next, selection: { start, end: start + 'Column'.length } };
    }
  }
}

/** An uploaded image on a line of its own, with its description selected to be written. */
export function insertImage(value: string, at: number, url: string, description?: string | null): Edit {
  const before = value.slice(0, at);
  const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  // A known description is reused; brackets would end the alt text early.
  const alt = description?.replace(/[[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Describe the image';
  const snippet = `${lead}![${alt}](${url})\n\n`;
  const next = before + snippet + value.slice(at);
  const start = at + lead.length + 2;
  return { value: next, selection: { start, end: start + alt.length } };
}
