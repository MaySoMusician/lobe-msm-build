import { describe, expect, it } from 'vitest';

import type { AgentRuntimeContext, AgentState } from '../types';
import { getCompressionBudgetPayload } from './compressionBudget';
import { GeneralChatAgent } from './GeneralChatAgent';

// MSM patch: no chat is ever compressed automatically. `call_llm` decides compression
// (the context-window threshold and the cold prompt-cache early path) only when it gets a
// compression budget, so the budget must never exist, whatever an agent has saved.

const longHistory = Array.from({ length: 40 }, (_, index) => ({
  content: `message ${index} ${'x'.repeat(4000)}`,
  role: index % 2 === 0 ? 'user' : 'assistant',
}));

describe('msm compression budget', () => {
  it('is never produced, even with compression enabled and the window overflowing', () => {
    expect(getCompressionBudgetPayload({ enabled: true, maxWindowToken: 1 }, longHistory)).toBe(
      undefined,
    );
    expect(getCompressionBudgetPayload(undefined, longHistory)).toBe(undefined);
  });

  it('never reaches call_llm from an agent that has compression enabled', async () => {
    const agent = new GeneralChatAgent({
      agentConfig: { maxSteps: 100 },
      compressionConfig: { enabled: true, maxWindowToken: 1, thresholdRatio: 0.01 },
      modelRuntimeConfig: { model: 'gpt-5', provider: 'openai' },
      operationId: 'msm-compression',
    });
    const state = {
      cost: { total: 0 },
      messages: longHistory,
      operationId: 'msm-compression',
      status: 'running',
      stepCount: 0,
      toolManifestMap: {},
      usage: {},
    } as unknown as AgentState;
    const context = {
      payload: { message: { content: 'next', role: 'user' } },
      phase: 'user_input',
      session: { messageCount: 40, sessionId: 'msm-compression', status: 'running', stepCount: 0 },
    } as unknown as AgentRuntimeContext;

    const instruction = (await agent.runner(context, state)) as {
      payload: Record<string, unknown>;
      type: string;
    };

    expect(instruction.type).toBe('call_llm');
    expect(instruction.payload.compressionBudget).toBeUndefined();
  });
});
