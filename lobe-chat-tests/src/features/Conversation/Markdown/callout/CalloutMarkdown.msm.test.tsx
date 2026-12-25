import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CalloutMarkdown from './CalloutMarkdown';

const OPEN = '<div class="callout">';
const CLOSE = '</div>';
const blocks = (...parts: string[]) => parts.join('\n\n');

/** Rendered body with callouts marked `[` `]`; every other element keeps its bare tag. */
const html = (content: string) => {
  const { container } = render(
    <CalloutMarkdown enableLatex={false} variant="chat">
      {content}
    </CalloutMarkdown>,
  );
  const article = container.querySelector('article')!;
  for (const callout of article.querySelectorAll('div.callout')) {
    callout.replaceWith('[', ...callout.childNodes, ']');
  }
  return article.innerHTML
    .replaceAll(/<(\w+)\s[^>]*>/g, '<$1>')
    .replaceAll('&lt;', '‹')
    .replaceAll('&gt;', '›')
    .replaceAll(/\s*\n\s*/g, ' ')
    .replaceAll(/ ?([[\]]) ?/g, '$1')
    .replaceAll('> <', '><')
    .trim();
};

const SHOWN_OPEN = '‹div class="callout"›';
const SHOWN_CLOSE = '‹/div›';

describe('CalloutMarkdown', () => {
  it('renders a real, styled div around the Markdown', () => {
    const { container } = render(
      <CalloutMarkdown variant="chat">
        {blocks('Annotation:', OPEN, 'It’s just *katakori* (肩こり)—shoulder stiffness.', CLOSE)}
      </CalloutMarkdown>,
    );
    const callout = container.querySelector('article > div.callout')!;

    expect(callout.innerHTML.trim()).toBe(
      '<p>It’s just <em>katakori</em> (肩こり)—shoulder stiffness.</p>',
    );
    expect(callout.classList.length).toBeGreaterThan(1);
    expect(container.textContent).not.toContain('div');
  });

  it.each([
    ['only an opening tag', blocks('A', OPEN, 'B', 'C'), `<p>A</p> ${SHOWN_OPEN}<p>B</p><p>C</p>`],
    ['only a closing tag', blocks('A', CLOSE, 'B'), `<p>A</p> ${SHOWN_CLOSE}<p>B</p>`],
    [
      'two opening tags and one closing tag',
      blocks(OPEN, 'A', OPEN, 'B', CLOSE, 'C'),
      `${SHOWN_OPEN}<p>A</p>[<p>B</p>]<p>C</p>`,
    ],
    [
      'one opening tag and two closing tags',
      blocks(OPEN, 'A', CLOSE, 'B', CLOSE, 'C'),
      `[<p>A</p>]<p>B</p> ${SHOWN_CLOSE}<p>C</p>`,
    ],
  ])('keeps a tag without a partner as text: %s', (_, content, expected) => {
    expect(html(content).replaceAll(/\s+/g, '')).toBe(expected.replaceAll(/\s+/g, ''));
  });

  it.each([
    [
      'nested',
      blocks(OPEN, 'A', OPEN, 'B', CLOSE, 'C', CLOSE, 'D'),
      '[<p>A</p>[<p>B</p>]<p>C</p>]<p>D</p>',
    ],
    [
      'two in a row',
      blocks(OPEN, 'A', CLOSE, 'B', OPEN, 'C', CLOSE),
      '[<p>A</p>]<p>B</p>[<p>C</p>]',
    ],
    [
      'a plain div inside',
      blocks(OPEN, '<div>', 'A', CLOSE, 'B', CLOSE, 'C'),
      `[‹div›<p>A</p>${SHOWN_CLOSE}<p>B</p>]<p>C</p>`,
    ],
    [
      'no blank lines',
      `${OPEN}\nA *k*\nB\n${CLOSE}\nC *k*`,
      '[<p>A <em>k</em><br>B</p>]<p>C <em>k</em></p>',
    ],
    ['one line', `${OPEN}A *k*.${CLOSE}`, '[<p>A <em>k</em>.</p>]'],
    [
      'closing tag at the end of a paragraph',
      `${OPEN}\n\nA *k*.${CLOSE} B`,
      '[<p>A <em>k</em>.</p>]<p>B</p>',
    ],
    ['nested without blank lines', `${OPEN}\n${OPEN}\nA\n${CLOSE}\n${CLOSE}`, '[[<p>A</p>]]'],
    ['CRLF line ends', `${OPEN}\r\nA\r\n${CLOSE}\r\nB`, '[<p>A</p>]<p>B</p>'],
    ['single quotes and other case', blocks("<DIV CLASS='callout'>", 'A', '</DIV>'), '[<p>A</p>]'],
    ['inside a quote', `> ${OPEN}\n> A\n> ${CLOSE}`, '<blockquote>[<p>A</p>]</blockquote>'],
    [
      'inside a list item',
      `- A\n\n  ${OPEN}\n  B\n  ${CLOSE}\n\n- C`,
      '<ul><li><p>A</p>[<p>B</p>]</li><li><p>C</p></li></ul>',
    ],
    [
      'a link defined after the callout',
      `${OPEN}\n[A][1]\n${CLOSE}\n\n[1]: https://example.com`,
      '[<p><a>A</a></p>]',
    ],
    [
      'in a list right after another callout',
      `${OPEN}Note${CLOSE}\n1. Step\n\n   ${OPEN}Tip${CLOSE}\n2. Next`,
      '[<p>Note</p>]<ol><li><p>Step</p>[<p>Tip</p>]</li><li><p>Next</p></li></ol>',
    ],
    [
      'around a list with a callout in it',
      `${OPEN}\n- A\n\n  ${OPEN}B${CLOSE}\n- C\n${CLOSE}`,
      '[<ul><li><p>A</p>[<p>B</p>]</li><li><p>C</p></li></ul>]',
    ],
    [
      'around other HTML blocks',
      `${OPEN}\n<section>\nA\n</section>\n${CLOSE}\nB`,
      '[‹section› A ‹/section›]<p>B</p>',
    ],
    ['after another HTML block', `<section>\n${OPEN}\nA\n${CLOSE}`, '‹section›[<p>A</p>]'],
    ['with a byte order mark', `\uFEFF${OPEN}\n\nA${CLOSE}\n\nB`, '[<p>A</p>]<p>B</p>'],
    [
      'inline HTML that already renders',
      `${OPEN}\n<sub>K</sub> A\n${CLOSE}`,
      '[<p><sub>K</sub> A</p>]',
    ],
  ])('renders callouts: %s', (_, content, expected) => {
    expect(html(content).replaceAll(/\s+/g, '')).toBe(expected.replaceAll(/\s+/g, ''));
  });

  it('renders any number of callouts without blank lines', () => {
    const { container } = render(
      <CalloutMarkdown variant="chat">
        {Array.from({ length: 30 }, (_, i) => `Line ${i}\n${OPEN}\nNote ${i}\n${CLOSE}`).join('\n')}
      </CalloutMarkdown>,
    );

    expect(container.querySelectorAll('article > div.callout')).toHaveLength(30);
    expect(container.textContent).not.toContain('div');
  });

  it.each([
    ['inline code', `Use \`${OPEN}\` here`],
    ['a code block', `\`\`\`html\n${OPEN}\n\nA\n\n${CLOSE}\n\`\`\``],
    ['mid-paragraph', `A ${OPEN}B${CLOSE} C`],
    ['another attribute', blocks('<div class="callout" id="x">', 'A', CLOSE)],
    ['another class', blocks('<div class="callout big">', 'A', CLOSE)],
    ['a comment', `<!-- ${OPEN}\nA\n${CLOSE} -->`],
  ])('leaves the tags as text: %s', (_, content) => {
    const { container } = render(<CalloutMarkdown variant="chat">{content}</CalloutMarkdown>);

    expect(container.querySelector('div.callout')).toBeNull();
    expect(container.textContent).toContain('callout');
  });

  it.each([
    ['inline code', `${OPEN}\nuse \`${CLOSE}\` *k*\n${CLOSE}`],
    ['a code block with blank lines', `${OPEN}\nA\n\`\`\`\n${CLOSE}\n\nB\n\`\`\`\n*k*\n${CLOSE}`],
  ])('is not closed by a tag in %s', (_, content) => {
    const { container } = render(<CalloutMarkdown variant="chat">{content}</CalloutMarkdown>);
    const callout = container.querySelector('div.callout')!;

    expect(callout.textContent).toContain(CLOSE);
    expect(callout.querySelector('em')?.textContent).toBe('k');
    expect(container.textContent!.split(CLOSE)).toHaveLength(2);
  });

  it('lets no other attribute or element through', () => {
    const { container } = render(
      <CalloutMarkdown variant="chat">
        {blocks(OPEN, '<img src="x" onerror="alert(1)">', '<script>alert(1)</script>', CLOSE)}
      </CalloutMarkdown>,
    );

    expect(container.querySelector('div.callout')).not.toBeNull();
    expect(container.querySelector('script, img[onerror]')).toBeNull();
  });
});
