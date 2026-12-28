import { AgentEmailIdentifier } from '@lobechat/builtin-tool-agent-email';
import { McpEventsIdentifier } from '@lobechat/builtin-tool-mcp-events';
import { getUnavailableBuiltinToolIds } from '@lobechat/builtin-tools';
import { describe, expect, it } from 'vitest';

import { areLibraryToolsMerged, resolveToolRules } from './resolveToolRules';
import type { ResolvedToolRules, ToolRuleRequest } from './types';

const CLOUD_SANDBOX = 'lobe-cloud-sandbox';
const IMAGE_GENERATION = 'lobe-image-generation';
const REMOTE_DEVICE = 'lobe-remote-device';
const WEB_BROWSING = 'lobe-web-browsing';

const request = (overrides: Partial<ToolRuleRequest> = {}): ToolRuleRequest => ({
  agent: { chatConfig: {}, plugins: [] },
  executionTarget: 'sandbox',
  localExecutionReady: false,
  model: { canUseFC: true },
  ...overrides,
});

/** The tools a run gets without anything being activated: default pool, rule on, not walled. */
const enabledByDefault = (resolved: ResolvedToolRules) =>
  resolved.defaultToolIds.filter(
    (id) => resolved.rules[id] && !resolved.excludedIdentifiers.has(id),
  );

/**
 * What a server behind a device gateway with no device online asks for: the agent turned
 * nothing on, search and memory are off, no knowledge base or oversized file.
 */
const gatewayRequest = (overrides: Partial<ToolRuleRequest> = {}): ToolRuleRequest =>
  request({
    agent: { chatConfig: { searchMode: 'off' }, plugins: [] },
    device: { autoActivated: false, deviceOnline: false, supportedTools: [] },
    deviceAccess: { canUseDevice: true, deviceLocked: false },
    executionTarget: 'none',
    hasEnabledKnowledgeBases: false,
    hasOversizedFiles: false,
    memoryEnabled: false,
    useApplicationBuiltinSearchTool: false,
    ...overrides,
  });

describe('msm resolveToolRules — agent email tool stays user-controlled', () => {
  it('does not add the email tool to the default pool when the agent owns a mail account', () => {
    const resolved = resolveToolRules(request({ hasMailAccount: true }));

    expect(resolved.defaultToolIds).not.toContain(AgentEmailIdentifier);
  });

  it('keeps the email rule as a gate only: allowed with an account, blocked without', () => {
    expect(resolveToolRules(request({ hasMailAccount: true })).rules[AgentEmailIdentifier]).toBe(
      true,
    );
    expect(resolveToolRules(request()).rules[AgentEmailIdentifier]).toBe(false);
  });
});

describe('msm resolveToolRules — MCP Events tool stays user-controlled', () => {
  it('does not add MCP Events to the default pool when the agent has an event connector', () => {
    const resolved = resolveToolRules(request({ hasEventConnector: true }));

    expect(resolved.defaultToolIds).not.toContain(McpEventsIdentifier);
  });

  it('keeps the MCP Events rule as a gate only: allowed with a connector, excluded without', () => {
    const withConnector = resolveToolRules(request({ hasEventConnector: true }));
    expect(withConnector.rules[McpEventsIdentifier]).toBe(true);
    expect(withConnector.excludedIdentifiers.has(McpEventsIdentifier)).toBe(false);

    const without = resolveToolRules(request());
    expect(without.rules[McpEventsIdentifier]).toBe(false);
    expect(without.excludedIdentifiers.has(McpEventsIdentifier)).toBe(true);
  });
});

describe('msm resolveToolRules — image generation only when pinned (every agent runs in Agent mode)', () => {
  it('leaves image generation off when the agent did not pin it', () => {
    const resolved = resolveToolRules(request());

    expect(resolved.rules[IMAGE_GENERATION]).toBeFalsy();
    expect(enabledByDefault(resolved)).not.toContain(IMAGE_GENERATION);
  });

  it('turns image generation on when pinned for a function-calling model', () => {
    const resolved = resolveToolRules(
      request({ agent: { chatConfig: {}, plugins: [IMAGE_GENERATION] } }),
    );

    expect(resolved.rules[IMAGE_GENERATION]).toBe(true);
  });

  it('treats a legacy Chat-mode config the same way', () => {
    const resolved = resolveToolRules(
      request({ agent: { chatConfig: { enableAgentMode: false }, plugins: [] } }),
    );

    expect(resolved.toolMode).toBe('agent');
    expect(resolved.rules[IMAGE_GENERATION]).toBeFalsy();
  });
});

describe('msm resolveToolRules — behind a gateway with no device, one question gets one answer', () => {
  it('offers no tool at all to an agent with nothing turned on and the `none` target', () => {
    const resolved = resolveToolRules(gatewayRequest());

    expect(resolved.rules[CLOUD_SANDBOX]).toBe(false);
    expect(resolved.rules[REMOTE_DEVICE]).toBe(false);
    expect(resolved.deviceCapable).toBe(false);
    expect(enabledByDefault(resolved)).toEqual([]);
  });

  it('documents why the target stays `none`: `auto` would turn on the sandbox and device picker', () => {
    const resolved = resolveToolRules(gatewayRequest({ executionTarget: 'auto' }));

    expect(resolved.rules[CLOUD_SANDBOX]).toBe(true);
    expect(resolved.rules[REMOTE_DEVICE]).toBe(true);
  });

  it('offers only web search when search is Smart and the model has no search of its own', () => {
    const resolved = resolveToolRules(
      gatewayRequest({
        agent: { chatConfig: { searchMode: 'auto' }, plugins: [] },
        useApplicationBuiltinSearchTool: true,
      }),
    );

    expect(enabledByDefault(resolved)).toEqual([WEB_BROWSING]);
  });
});

describe('msm merged library tool stays user-controlled', () => {
  // Both hosts wall off the on-demand builtins the agent did not turn on before they ask
  // whether documents and knowledge bases become one tool.
  const merged = (turnedOn: string[]) =>
    areLibraryToolsMerged({
      chatConfig: { enableAgentMode: true },
      disabledPluginIds: getUnavailableBuiltinToolIds(turnedOn, { enableAgentMode: true }),
      enabled: true,
    });

  it('does not bring in Agent Documents for an agent that only links a knowledge base', () => {
    expect(merged([])).toBe(false);
    expect(merged(['builtin-knowledge-base'])).toBe(false);
  });

  it('merges once the agent turned Agent Documents on', () => {
    expect(merged(['lobe-agent-documents'])).toBe(true);
  });
});
