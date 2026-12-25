import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';

import { markdownElements } from '../plugins';
import { remarkCallout } from './remarkCallout';

const CALLOUT = '<div class="callout">\n\nFirst\n\nSecond\n\n</div>';

/** The tree after the callout plugin and then every message plugin, as in a chat message. */
const parse = (content: string, withCallouts = true): any => {
  const processor = unified().use(remarkParse);
  if (withCallouts) processor.use(remarkCallout);
  for (const { remarkPlugin } of markdownElements) {
    if (remarkPlugin) processor.use(remarkPlugin);
  }
  return processor.runSync(processor.parse(content), content);
};

const innerText = (node: any) => node.data.hChildren[0].value;

describe('remarkCallout next to the tags other plugins handle', () => {
  it('leaves a callout inside a thinking block for the thinking view to render', () => {
    const [thinking, answer] = parse(
      `<think>\n\nPlan\n\n${CALLOUT}\n\n</think>\n\nAnswer`,
    ).children;

    expect(innerText(thinking)).toBe(`Plan\n\n${CALLOUT}`);
    expect(answer.type).toBe('paragraph');
  });

  it('does not pair a tag in a thinking block with one in the answer', () => {
    const { children } = parse(
      `<think>\n\nUse\n\n<div class="callout">\n\nA\n\n</think>\n\nAnswer\n\n</div>\n\n${CALLOUT}`,
    );

    expect(children.map((node: any) => node.type)).toEqual([
      'thinkBlock',
      'paragraph',
      'html',
      'callout',
    ]);
  });

  it('hands a task block the same content as without the plugin', () => {
    const content = `<task>\nT-1 demo\nInstruction: x\n\n${CALLOUT}\n\nReview: no\n</task>`;
    const [task] = parse(content).children;

    expect(innerText(task)).toContain('<div class="callout">\nFirst\nSecond\n</div>');
    expect(innerText(task)).toBe(innerText(parse(content, false).children[0]));
  });

  it('leaves the syntax of later messages alone', () => {
    const processor = unified().use(remarkParse).use(remarkCallout);
    const types = (content: string) =>
      (processor.runSync(processor.parse(content), content) as any).children.map(
        (node: any) => node.type,
      );

    expect(types(CALLOUT)).toEqual(['callout']);
    expect(types('<div>\nA\n</div>')).toEqual(['html']);
  });
});
