import { asMarkdown, plainText, renderMarkdown } from '@/lib/news/markdown';

describe('renderMarkdown', () => {
  it('escapes raw HTML instead of rendering it', () => {
    const { html } = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
  });

  it('drops javascript: and data: links, leaving their text', () => {
    const { html } = renderMarkdown('[a](javascript:alert(1)) [b](data:text/html,hi)');
    expect(html).not.toContain('href');
    expect(html).toContain('[a]');
  });

  it('keeps http(s), mailto:, tel:, site paths and anchors', () => {
    const { html } = renderMarkdown(
      '[a](https://x.com) [b](mailto:a@b.co) [c](tel:+234) [d](/projects) [e](#top) [f](http://y.com)',
    );
    for (const href of ['https://x.com', 'mailto:a@b.co', 'tel:+234', '/projects', '#top', 'http://y.com']) {
      expect(html).toContain(`href="${href}"`);
    }
  });

  it('refuses protocol-relative links', () => {
    expect(renderMarkdown('[a](//evil.com)').html).not.toContain('href');
  });

  it('renders only https or site images; anything else is its alt text', () => {
    const { html, images } = renderMarkdown('![one](https://cdn.x/a.jpg)\n\n![two](http://x/b.jpg)\n\n![three](/images/c.webp)');
    expect(html).toContain('src="https://cdn.x/a.jpg"');
    expect(html).not.toContain('http://x/b.jpg');
    expect(html).toContain('two');
    expect(html).toContain('src="/images/c.webp"');
    expect(images.map((i) => i.alt)).toEqual(['one', 'three']);
  });

  it('gives h2 and h3 unique ids and builds the contents', () => {
    const { html, toc } = renderMarkdown('## Costs\n\n### Land\n\n## Costs');
    expect(toc).toEqual([
      { level: 2, id: 'costs', text: 'Costs' },
      { level: 3, id: 'land', text: 'Land' },
      { level: 2, id: 'costs-2', text: 'Costs' },
    ]);
    expect(html).toContain('<h2 id="costs-2">');
  });

  it('reads heading text through emphasis, code and links', () => {
    const { toc } = renderMarkdown('## The **real** `cost` of [land](/x)');
    expect(toc[0]!.text).toBe('The real cost of land');
  });

  it('records every heading level, h1 included', () => {
    expect(renderMarkdown('# One\n\n#### Four').headings.map((h) => h.level)).toEqual([1, 4]);
  });

  it('marks external links noopener and counts internal ones', () => {
    const { html, links } = renderMarkdown('[a](https://other.com) [b](/services)');
    expect(html).toContain('rel="noopener"');
    expect(links).toEqual([
      { href: 'https://other.com', internal: false },
      { href: '/services', internal: true },
    ]);
  });

  it('turns a lone image into a figure with its title as the caption', () => {
    const { html } = renderMarkdown('![Site at Lekki](https://cdn.x/a.jpg "Week 12")');
    expect(html).toContain('<figure>');
    expect(html).toContain('<figcaption>Week 12</figcaption>');
  });

  it('wraps tables', () => {
    expect(renderMarkdown('| a | b |\n| - | - |\n| 1 | 2 |').html).toContain('<div class="post-table"><table>');
  });

  it('finds the first paragraph, joining wrapped lines with a space', () => {
    expect(renderMarkdown('## Head\n\nFirst line\nsecond line.\n\nNext.').firstParagraph).toBe(
      'First line second line.',
    );
  });

  it('counts words and never reports under a minute', () => {
    const short = renderMarkdown('Three short words');
    expect(short.words).toBe(3);
    expect(short.readingMinutes).toBe(1);
    expect(renderMarkdown('word '.repeat(690)).readingMinutes).toBe(3);
  });
});

describe('plainText', () => {
  it('strips the Markdown and trims at a word', () => {
    expect(plainText('## Title\n\nSome **bold** text here', 18)).toBe('Title Some bold…');
  });
});

describe('asMarkdown', () => {
  it('leaves Markdown alone', () => {
    expect(asMarkdown('## Head\n\n- one')).toBe('## Head\n\n- one');
  });

  it('turns a CMS HTML body into prose', () => {
    expect(asMarkdown('<h2>Head</h2><p>One &amp; two</p><ul><li>a</li></ul>')).toBe('## Head\n\nOne & two\n\n- a');
  });
});
