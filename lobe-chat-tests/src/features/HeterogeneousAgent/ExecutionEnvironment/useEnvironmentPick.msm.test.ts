/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useEnvironmentPick } from './useEnvironmentPick';

const mocks = vi.hoisted(() => ({ select: vi.fn(), success: vi.fn() }));

vi.mock('@lobehub/ui', () => ({ toast: { success: mocks.success } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('./useTargetName', () => ({ useTargetName: () => () => 'box' }));
vi.mock('@/features/ChatInput/hooks/useSelectExecutionTarget', () => ({
  useClearExecutionTargetOverride: () => vi.fn(),
  useSelectExecutionTarget: () => mocks.select,
}));

const toast = () => mocks.success.mock.lastCall![0];

// MSM: "Chat only" is a pick of its own for a LobeHub agent; for a CLI agent `none` still means
// that no device has been picked yet.
describe('msm useEnvironmentPick', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.select.mockResolvedValue(true);
    mocks.success.mockReturnValue({ close: vi.fn() });
  });

  it('names "Chat only" in its own words instead of "will run on No device"', async () => {
    const { result } = renderHook(() =>
      useEnvironmentPick('agent', undefined, { target: 'sandbox' }, true),
    );
    await act(() => result.current({ target: 'none' }));

    expect(mocks.select).toHaveBeenLastCalledWith('none', undefined);
    expect(toast().title).toBe('settingAgent.envPage.savedNone');
  });

  it('undoes a pick back to "Chat only" for a LobeHub agent', async () => {
    const { result } = renderHook(() =>
      useEnvironmentPick('agent', undefined, { target: 'none' }, true),
    );
    await act(() => result.current({ target: 'sandbox' }));
    expect(toast().title).toBe('settingAgent.envPage.saved');

    await act(async () => toast().actions[0].onClick());
    expect(mocks.select).toHaveBeenLastCalledWith('none', undefined);
  });

  it('offers a CLI agent no way back to "nothing picked"', async () => {
    const { result } = renderHook(() => useEnvironmentPick('agent', undefined, { target: 'none' }));
    await act(() => result.current({ target: 'sandbox' }));

    expect(toast().actions).toBeUndefined();
  });
});
