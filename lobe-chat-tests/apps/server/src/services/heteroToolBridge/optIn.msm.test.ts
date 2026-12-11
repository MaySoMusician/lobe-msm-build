import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  callConnectorToolById: vi.fn(),
  composioManifests: vi.fn(),
  executeTool: vi.fn(),
  getAgentToolPolicy: vi.fn(),
  getAgentVisibility: vi.fn(),
  queryByConnector: vi.fn(),
  resolveByIdentifiers: vi.fn(),
  resolveRunSettings: vi.fn(),
  resolveTopicWorkspace: vi.fn(),
  resolveToolSets: vi.fn(),
  skillManifests: vi.fn(),
}));

vi.mock('@/server/routers/lambda/aiAgent/guards', () => ({
  resolveHeteroTopicWorkspace: mocks.resolveTopicWorkspace,
}));
vi.mock('@/server/services/aiAgent/pipeline/runSettings', () => ({
  resolveRunSettings: mocks.resolveRunSettings,
}));
vi.mock('@/server/services/aiAgent/runFacts', () => ({ createRunFacts: () => ({}) }));
vi.mock('@/server/featureFlags', () => ({
  getServerFeatureFlagsStateFromRuntimeConfig: async () => ({}),
}));
vi.mock('@lobechat/builtin-tools/featureGates', () => ({ getFeatureDisabledToolIds: () => [] }));
vi.mock('@lobechat/builtin-tools', () => ({
  getUnavailableBuiltinToolIds: (_: unknown, __: unknown, uninstalled: string[]) => uninstalled,
  builtinTools: [
    ...[
      { discoverable: false, identifier: 'agent-signal-review' },
      { identifier: 'lobe-agent' },
      { identifier: 'lobe-user-memory' },
    ].map((tool) => ({
      ...tool,
      manifest: {
        api: [{ description: 'Internal', name: 'run', parameters: {} }],
        identifier: tool.identifier,
        meta: { title: tool.identifier },
      },
    })),
    {
      identifier: 'lobe-knowledge-base',
      manifest: {
        api: [{ description: 'Search knowledge', name: 'search', parameters: {} }],
        identifier: 'lobe-knowledge-base',
        meta: { title: 'Knowledge Base' },
      },
      title: 'Knowledge Base',
    },
  ],
}));
vi.mock('@/server/services/toolExecution/serverRuntimes', () => ({
  hasServerRuntime: () => true,
}));
vi.mock('@/server/services/contextReplay/toolDispatch', () => ({
  createToolDispatchFilter: async () => () => true,
}));
vi.mock('@/server/services/toolExecution', () => ({
  ToolExecutionService: class {
    executeTool = mocks.executeTool;
  },
}));
vi.mock('@/server/services/toolExecution/builtin', () => ({ BuiltinToolsExecutor: class {} }));
vi.mock('@/server/services/mcp', () => ({ mcpService: {} }));
vi.mock('@/server/services/mcp/featureGate', () => ({ isMcpAppsEnabled: async () => false }));
vi.mock('@/server/services/connector/exec', () => ({
  callConnectorToolById: mocks.callConnectorToolById,
}));
vi.mock('@/server/services/composio', () => ({
  ComposioService: class {
    getComposioManifests = mocks.composioManifests;
  },
}));
vi.mock('@/server/services/market', () => ({
  MarketService: class {
    getLobehubSkillManifests = mocks.skillManifests;
  },
}));
vi.mock('@/database/models/user', () => ({
  UserModel: class {
    getUserSettings = async () => ({});
  },
}));
vi.mock('@/database/models/agent', () => ({
  AgentModel: class {
    existsById = async () => true;
    getAgentToolPolicy = mocks.getAgentToolPolicy;
    getAgentVisibility = mocks.getAgentVisibility;
  },
}));
vi.mock('@/database/models/connector', () => ({
  ConnectorModel: class {
    resolveByIdentifiers = mocks.resolveByIdentifiers;
    resolveToolSets = mocks.resolveToolSets;
  },
}));
vi.mock('@/database/models/connectorTool', () => ({
  ConnectorToolModel: class {
    queryAllByConnectorIds = mocks.queryByConnector;
  },
}));
vi.mock('@/database/models/connectorLink', () => ({ ConnectorLinkModel: class {} }));
vi.mock('@/database/models/plugin', () => ({ PluginModel: class {} }));
vi.mock('@/server/modules/KeyVaultsEncrypt', () => ({
  KeyVaultsGateKeeper: { initWithEnvKey: async () => ({}) },
}));

const { HeteroToolBridge } = await import('./index');

const run = { agentId: 'agt_1', operationId: 'op_1', topicId: 'tpc_1', userId: 'u_1' };
const bridge = () => new HeteroToolBridge({} as any, run);

const manifest = (identifier: string, api: string) => ({
  api: [{ description: `${api} on ${identifier}`, name: api, parameters: { type: 'object' } }],
  identifier,
  meta: { title: identifier },
});

const categories = async () =>
  ((await bridge().search({})) as { categories: { identifier: string }[] }).categories.map(
    (category) => category.identifier,
  );

const turnOn = (...identifiers: string[]) =>
  mocks.getAgentToolPolicy.mockResolvedValue({
    chatConfig: { enableAgentMode: true },
    plugins: identifiers.map((identifier) => ({ identifier, mode: 'auto' })),
  });

describe('msm HeteroToolBridge connector opt-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.executeTool.mockResolvedValue({ content: 'done', success: true });
    mocks.getAgentVisibility.mockResolvedValue('private');
    mocks.resolveByIdentifiers.mockResolvedValue([]);
    mocks.resolveRunSettings.mockResolvedValue({
      globalMemoryEnabled: true,
      uninstalledBuiltinIds: [],
    });
    // A catalog MCP connector (not user-defined), a Composio app and a LobeHub Skill.
    mocks.resolveToolSets.mockResolvedValue([
      {
        id: 'c1',
        identifier: 'linear',
        isEnabled: true,
        mcpServerUrl: 'https://mcp.linear.app',
        name: 'Linear',
        sourceType: 'marketplace',
        status: 'connected',
        toolIdentifier: 'linear',
      },
    ]);
    mocks.queryByConnector.mockResolvedValue([
      { permission: 'auto', toolName: 'list_issues', userConnectorId: 'c1' },
    ]);
    mocks.composioManifests.mockResolvedValue([manifest('gmail', 'GMAIL_SEND_EMAIL')]);
    mocks.skillManifests.mockResolvedValue([manifest('github', 'list_issues')]);
    turnOn();
  });

  it('lists no connector, Composio app or LobeHub Skill the agent did not turn on', async () => {
    const ids = await categories();

    expect(ids).not.toContain('linear');
    expect(ids).not.toContain('gmail');
    expect(ids).not.toContain('github');
  });

  it('refuses to run a Composio app the agent did not turn on', async () => {
    await expect(
      bridge().exec({ api: 'GMAIL_SEND_EMAIL', arguments: {}, identifier: 'gmail' }),
    ).rejects.toThrow();
    expect(mocks.executeTool).not.toHaveBeenCalled();
  });

  it('lists exactly the ones the agent turned on', async () => {
    turnOn('linear', 'github');

    const ids = await categories();

    expect(ids).toContain('linear');
    expect(ids).toContain('github');
    expect(ids).not.toContain('gmail');
  });
});
