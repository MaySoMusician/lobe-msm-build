// @vitest-environment node
import { AgentEmailIdentifier } from '@lobechat/builtin-tool-agent-email';
import { ImageGenerationManifest } from '@lobechat/builtin-tool-image-generation';
import { describe, expect, it } from 'vitest';

import { createServerAgentToolsEngine } from './index';
import { type ServerAgentToolsContext } from './types';

const createMockContext = (
  overrides: Partial<ServerAgentToolsContext> = {},
): ServerAgentToolsContext => ({
  installedPlugins: [],
  isModelSupportToolUse: () => true,
  ...overrides,
});

// Chat mode is retired upstream: every agent runs in Agent mode, where image generation
// still needs an explicit pin.
describe('msm createServerAgentToolsEngine image generation only when pinned', () => {
  it('does not enable lobe-image-generation when it is not pinned', () => {
    const engine = createServerAgentToolsEngine(createMockContext(), {
      agentConfig: {
        chatConfig: {},
        plugins: [],
      },
      model: 'claude-sonnet',
      modelAbilities: { functionCall: true, imageOutput: false },
      provider: 'anthropic',
    });

    const result = engine.generateToolsDetailed({
      model: 'claude-sonnet',
      provider: 'anthropic',
      // Asked for, but not pinned: an empty list could never enable it.
      toolIds: [ImageGenerationManifest.identifier],
    });

    expect(result.enabledToolIds).not.toContain(ImageGenerationManifest.identifier);
  });

  it('enables lobe-image-generation when pinned for a function-calling model', () => {
    const engine = createServerAgentToolsEngine(createMockContext(), {
      agentConfig: {
        chatConfig: {},
        plugins: [ImageGenerationManifest.identifier],
      },
      model: 'claude-sonnet',
      modelAbilities: { functionCall: true, imageOutput: false },
      provider: 'anthropic',
    });

    const result = engine.generateToolsDetailed({
      model: 'claude-sonnet',
      provider: 'anthropic',
      // A run hands the engine the plugins `resolveAgentConfig` resolved: every pinned entry.
      toolIds: [ImageGenerationManifest.identifier],
    });

    expect(result.enabledToolIds).toContain(ImageGenerationManifest.identifier);
  });
});

describe('msm createServerAgentToolsEngine agent email tool', () => {
  it('does not switch the email tool on just because the agent owns a mail account', () => {
    const engine = createServerAgentToolsEngine(createMockContext(), {
      agentConfig: { plugins: [] },
      hasMailAccount: true,
      model: 'gpt-4',
      provider: 'openai',
    });

    const result = engine.generateToolsDetailed({ model: 'gpt-4', provider: 'openai', toolIds: [] });

    expect(result.enabledToolIds).not.toContain(AgentEmailIdentifier);
  });
});
