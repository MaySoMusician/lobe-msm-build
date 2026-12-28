/**
 * @vitest-environment happy-dom
 */
import type { IEditor } from '@lobehub/editor';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveDraft } from '../draftStorage';
import { createStore, Provider } from '../store';
import { useChatInputDraft } from './useChatInputDraft';

const KEY = 'main_agt_msm_tpc_1';

/** A plain-text editor: it rejects documents with nodes it does not know, like the real one. */
const createPlainEditor = () => {
  const calls: Array<[string, unknown]> = [];
  const editor = {
    calls,
    cleanDocument: vi.fn(),
    focus: vi.fn(),
    getDocument: (type: string) =>
      type === 'markdown' && typeof calls.at(-1)?.[1] === 'string' ? calls.at(-1)![1] : '',
    getLexicalEditor: () => ({}),
    get isEmpty() {
      return calls.length === 0;
    },
    setDocument: (type: string, content: unknown) => {
      if (type === 'json' && JSON.stringify(content).includes('"list"')) {
        throw new Error('type "list" + not found');
      }
      calls.push([type, content]);
    },
  };
  return editor as unknown as IEditor & { calls: Array<[string, unknown]> };
};

const paragraph = (...children: unknown[]) => ({ children, type: 'paragraph' });
const doc = (...children: unknown[]) => ({ root: { children, type: 'root' } });

const restore = (draft: Record<string, unknown>) => {
  saveDraft(KEY, draft);
  const editor = createPlainEditor();
  const store = createStore({ draftKey: KEY, editor });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider createStore={() => store}>{children}</Provider>
  );
  const { result } = renderHook(() => useChatInputDraft(), { wrapper });
  act(() => result.current.restoreDraft(editor));
  return editor.calls;
};

// MSM: the composer is a plain-text editor, so drafts load through `loadPlainDocument`.
describe('msm useChatInputDraft', () => {
  beforeEach(() => localStorage.clear());

  it('restores a plain draft with its chips as saved', () => {
    const draft = doc(paragraph({ label: 'Agent A', type: 'mention' }, { text: ' hi', type: 'text' }));

    expect(restore(draft)).toEqual([['json', draft]]);
  });

  it.each([
    ['formatted text', doc(paragraph({ format: 1, text: 'bold plan', type: 'text' }))],
    ['a block the editor does not know', doc({ children: [{ text: 'bold plan', type: 'text' }], type: 'list' })],
  ])('restores a draft with %s as its text, never blank', (_, draft) => {
    expect(restore(draft)).toEqual([['markdown', 'bold plan']]);
  });
});
