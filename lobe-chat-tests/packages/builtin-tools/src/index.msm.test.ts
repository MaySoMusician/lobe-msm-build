import { SkillsManifest } from '@lobechat/builtin-tool-skills';
import { describe, expect, it } from 'vitest';

import { alwaysOnToolIds, builtinTools } from './index';

describe('msm alwaysOnToolIds', () => {
  it('keeps always-on tools empty', () => {
    expect(alwaysOnToolIds).toEqual([]);
  });
});

describe('msm opt-in tool visibility', () => {
  it.each(['builtin-verify', 'lobe-activator', 'lobe-user-interaction', SkillsManifest.identifier])(
    'exposes %s',
    (identifier) => {
      const tool = builtinTools.find((item) => item.identifier === identifier);

      expect(tool).toBeDefined();
      expect(tool?.hidden).not.toBe(true);
      expect(tool?.discoverable).not.toBe(false);
    },
  );
});

describe('msm getUnavailableBuiltinToolIds', () => {
  it('keeps on-demand builtins the agent did not turn on unavailable in Agent mode', async () => {
    const { getUnavailableBuiltinToolIds, onDemandBuiltinToolIds } = await import('./index');

    const unavailable = getUnavailableBuiltinToolIds(['lobe-activator'], { enableAgentMode: true });

    expect(onDemandBuiltinToolIds).toContain(SkillsManifest.identifier);
    expect(unavailable).toContain(SkillsManifest.identifier);
    expect(unavailable).not.toContain('lobe-activator');
    // The inbox's ask-user-question tool is off until the agent turns it on.
    expect(onDemandBuiltinToolIds).toContain('lobe-user-interaction');
    expect(unavailable).toContain('lobe-user-interaction');
  });
});
