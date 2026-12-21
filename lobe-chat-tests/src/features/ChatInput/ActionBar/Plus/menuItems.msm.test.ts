import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { type ActionDropdownMenuItems } from '../components/ActionDropdown';
import { useLauncherPlusMenuItems, useMainPlusMenuItems } from './index';

vi.mock('@/utils/client/switchLang', () => ({ switchLang: vi.fn() }));

vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/features/LibraryModal', () => ({ openAttachKnowledgeModal: vi.fn() }));
vi.mock('@/hooks/useMediaUploadAbility', () => ({
  useMediaUploadAbility: () => ({
    canUploadAudio: true,
    canUploadImage: true,
    canUploadVideo: true,
  }),
}));
vi.mock('@/hooks/useModelSupportToolUse', () => ({ useModelSupportToolUse: () => true }));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (state: object) => unknown) => selector({ agentMap: {} }),
}));
vi.mock('@/store/agent/selectors', () => ({ agentSelectors: { isAgentModeEnabled: () => true } }));
vi.mock('@/store/serverConfig', () => ({
  featureFlagsSelectors: () => ({ enableKnowledgeBase: true }),
  useServerConfigStore: (selector: (state: object) => unknown) => selector({}),
}));

vi.mock('../../hooks/useAgentId', () => ({ useAgentId: () => 'agt_home' }));
vi.mock('../../hooks/useChatInputResourceAccess', () => ({
  useChatInputResourceAccess: () => ({ canConfigureResource: true }),
}));
vi.mock('../../hooks/useChatInputUpload', () => ({ useChatInputUpload: () => vi.fn() }));
vi.mock('../../hooks/useEffectiveModel', () => ({
  useEffectiveModel: () => ({ model: 'model', provider: 'provider' }),
}));
vi.mock('../../hooks/useLargeFileLocalPath', () => ({
  useLargeFileLocalPath: () => (files: File[]) => files,
}));
// A stored "toolbar on" flag from before MSM must not bring the row back.
const chatInputState = { editor: undefined, setShowTypoBar: vi.fn(), showTypoBar: true };
vi.mock('../../store', () => ({
  useChatInputStore: (selector: (state: typeof chatInputState) => unknown) =>
    selector(chatInputState),
}));
// The add-draft rows have their own behavior test; they don't bear on the toolbar row.
vi.mock('../AddMessage/useAddDraftMessageItems', () => ({ useAddDraftMessageItems: () => [] }));
// The vault row has nothing to do with the toolbar row.
vi.mock('./useVaultMenuItem', () => ({
  useVaultMenuItem: () => ({ key: 'vault', label: 'plus.vault.title' }),
}));
vi.mock('../Knowledge/useControls', () => ({
  useControls: () => ({ enabledCount: 0, footer: undefined, items: [] }),
}));

const rowKeys = (items: ActionDropdownMenuItems) =>
  items.flatMap((item) => (item && 'key' in item && item.type !== 'divider' ? [item.key] : []));

describe('msm Plus menus never offer the formatting toolbar toggle', () => {
  it('leaves it out of the Home launcher menu', () => {
    const { result } = renderHook(() => useLauncherPlusMenuItems({ close: vi.fn() }));

    expect(rowKeys(result.current)).not.toContain('typo');
    expect(rowKeys(result.current)).toEqual(['upload-file-or-image', 'set-topic-goal']);
  });

  it('leaves it out of the conversation composer menu', () => {
    const { result } = renderHook(() => useMainPlusMenuItems({ close: vi.fn() }));

    expect(rowKeys(result.current)).not.toContain('typo');
    expect(rowKeys(result.current)).toContain('params');
  });
});
