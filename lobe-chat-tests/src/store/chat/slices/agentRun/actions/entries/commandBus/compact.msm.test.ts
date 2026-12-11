import { describe, expect, it } from 'vitest';

import { BUILTIN_COMMANDS } from '@/features/ChatInput/InputEditor/ActionTag/types';

import { processCommands } from './index';

// MSM patch: /compact is not a command. The slash menu does not offer it, and a compact
// tag left in an old draft triggers no compression.

const withCommand = (actionType: string) =>
  ({
    context: { agentId: 'agent-1', topicId: 'topic-1' },
    editorData: {
      root: {
        children: [
          {
            children: [
              {
                actionCategory: 'command',
                actionLabel: actionType,
                actionType,
                type: 'action-tag',
              },
            ],
            type: 'paragraph',
          },
        ],
        type: 'root',
      },
    },
    message: '',
  }) as any;

describe('msm /compact', () => {
  it('is not offered as a built-in command', () => {
    expect(BUILTIN_COMMANDS.map((command) => command.type)).not.toContain('compact');
    expect(BUILTIN_COMMANDS.map((command) => command.type)).toContain('newTopic');
  });

  it('triggers no compression from a compact tag', () => {
    expect(processCommands(withCommand('compact')).triggerCompression).toBeUndefined();
    expect(processCommands(withCommand('newTopic')).forceNewTopic).toBe(true);
  });
});
