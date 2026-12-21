import { describe, expect, it } from 'vitest';

import type { UIChatMessage } from '@/types/index';

import { MessagesEngine } from './MessagesEngine';
import type { MessagesEngineParams } from './types';

describe('msm MessagesEngine additives', () => {
  const messages: UIChatMessage[] = [
    {
      content: 'Hello',
      createdAt: Date.now(),
      id: 'msg-1',
      role: 'user',
      updatedAt: Date.now(),
    } as UIChatMessage,
  ];

  const createParams = (overrides?: Partial<MessagesEngineParams>): MessagesEngineParams => ({
    messages,
    model: 'gpt-4',
    modelDisplayName: 'Fable 5',
    modelKnowledgeCutoff: '2026-01',
    provider: 'openai',
    systemRole: 'You are a helpful assistant',
    ...overrides,
  });

  it('does not inject system date or model info additives into the system prompt', async () => {
    const result = await new MessagesEngine(createParams()).process();
    const system = result.messages.find((m) => m.role === 'system');
    const content = String(system?.content ?? '');

    expect(content).toContain('You are a helpful assistant');
    expect(content).not.toContain('Current date:');
    expect(content).not.toContain('Current model:');
    expect(content).not.toContain('Model knowledge cutoff:');
    expect(content).not.toContain('Preferred reply language:');
    expect(result.metadata?.systemDateInjected).toBeUndefined();
    expect(result.metadata?.modelInfoInjected).toBeUndefined();
  });

  it('does not inject the agent identity / inbox block, even in agent mode with an account', async () => {
    const result = await new MessagesEngine(
      createParams({
        agentAccountContext: {
          accounts: [
            {
              capabilities: { receive: true, send: true },
              displayName: 'Toby mailbox',
              identifier: 'toby-agent@lobe.id',
              kind: 'mail',
              provider: 'agent-mail',
              status: 'active',
            },
          ],
          inbox: { unreadCount: 3 },
          toolAvailable: true,
        } as any,
        enableAgentMode: true,
      }),
    ).process();
    const content = String(result.messages.find((m) => m.role === 'system')?.content ?? '');

    expect(content).toContain('You are a helpful assistant');
    expect(content).not.toContain('<agent_identity>');
    expect(content).not.toContain('toby-agent@lobe.id');
    expect(content).not.toContain('<inbox');
  });

  it('does not render an eval session date into the system prompt', async () => {
    const result = await new MessagesEngine(
      createParams({ evalContext: { sessionDate: '2024-02-29T12:00:00.000Z' } as any }),
    ).process();
    const content = String(result.messages.find((m) => m.role === 'system')?.content ?? '');

    expect(content).not.toContain('2024');
    expect(content).not.toContain('Current date:');
  });

  it('does not replay runtime configuration (environment, device, reply language) as a message', async () => {
    const result = await new MessagesEngine(
      createParams({
        contextReplay: {
          invocationId: 'msm-invocation',
          runtimeContext: {
            deviceId: 'msm-device-1',
            environment: 'local',
            replyLanguage: 'ja-JP',
          },
        },
      }),
    ).process();
    const serialized = JSON.stringify(result.messages);

    expect(result.messages.filter((m) => m.role === 'user')).toHaveLength(1);
    expect(serialized).not.toContain('runtime_configuration');
    expect(serialized).not.toContain('runtime_context');
    expect(serialized).not.toContain('replyLanguage');
    expect(serialized).not.toContain('ja-JP');
    expect(serialized).not.toContain('msm-device-1');
    expect(JSON.stringify(result.metadata?.contextReplaySnapshot ?? {})).not.toContain('ja-JP');
  });

  it('does not tag a user message with the device it was sent from', async () => {
    const result = await new MessagesEngine(
      createParams({
        messages: [
          {
            ...messages[0],
            metadata: {
              sourceDevice: { id: 'msm-source-device', name: 'MSM Mac', platform: 'darwin' },
            },
          } as UIChatMessage,
        ],
      }),
    ).process();
    const serialized = JSON.stringify(result.messages);

    expect(serialized).toContain('Hello');
    expect(serialized).not.toContain('sent_from_device');
    expect(serialized).not.toContain('msm-source-device');
    expect(serialized).not.toContain('MSM Mac');
  });

  it('does not tag a user message with the time it was sent', async () => {
    const result = await new MessagesEngine(
      createParams({
        messages: [
          {
            ...messages[0],
            metadata: { sentAt: { time: '2026-12-21T09:00:00+09:00', timezone: 'Asia/Tokyo' } },
          } as UIChatMessage,
        ],
      }),
    ).process();
    const serialized = JSON.stringify(result.messages);

    expect(serialized).toContain('Hello');
    expect(serialized).not.toContain('<sent_at');
    expect(serialized).not.toContain('2026-12-21T09:00:00');
    expect(serialized).not.toContain('Asia/Tokyo');
  });

  describe('bound agent documents', () => {
    const boundDocument = {
      content: 'MSM BOUND DOCUMENT RULE',
      filename: 'rules.md',
      id: 'msm-doc-1',
      loadPosition: 'system-append' as const,
      policyLoad: 'always' as const,
      title: 'MSM Rules',
    };

    it('keeps them out of the prompt unless the agent turned on the Agent Documents tool', async () => {
      const result = await new MessagesEngine(
        createParams({ agentDocuments: [boundDocument] as any, enableAgentMode: true }),
      ).process();

      expect(JSON.stringify(result.messages)).not.toContain('MSM BOUND DOCUMENT RULE');
    });

    it('injects them once the agent turned on the Agent Documents tool', async () => {
      const result = await new MessagesEngine(
        createParams({
          agentDocuments: [boundDocument] as any,
          enableAgentMode: true,
          toolsConfig: { manifests: [], tools: ['lobe-agent-documents'] },
        }),
      ).process();

      expect(JSON.stringify(result.messages)).toContain('MSM BOUND DOCUMENT RULE');
    });
  });
});
