/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const select = vi.hoisted(() => ({ props: undefined as any }));

vi.mock('@lobehub/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  Select: (props: any) => {
    select.props = props;
    const option = { label: undefined, value: props.value };
    return <div data-testid="trigger">{props.value && props.labelRender(option)}</div>;
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/business/client/features/ManagedDeviceCreateEntry', () => ({ default: () => null }));
vi.mock('@/features/DeviceManager/devicePicker', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isCurrentMachineDevice: () => false,
  useCurrentMachine: () => undefined,
}));
vi.mock('@/features/ResourcePermission/useAgentManagementAccess', () => ({
  useAgentManagementAccess: () => ({ canManageAgent: true }),
}));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => vi.fn(),
}));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (s: unknown) => unknown) => selector({ agentMap: {} }),
}));
vi.mock('@/store/device', () => ({
  useDeviceList: () => ({ data: [], isConfirmed: true, isLoading: false }),
}));
vi.mock('@/store/serverConfig', () => ({
  serverConfigSelectors: { enableBusinessFeatures: () => false },
  useServerConfigStore: (selector: (s: unknown) => unknown) => selector({}),
}));

import EnvironmentTargetSelect from './EnvironmentTargetSelect';

const values = () => {
  const walk = (options: any[]): string[] =>
    options.flatMap((option) => (option.options ? walk(option.options) : [option.value]));
  return walk(select.props.options);
};

const renderSelect = (props: Partial<Parameters<typeof EnvironmentTargetSelect>[0]> = {}) => {
  const onPick = vi.fn();
  const wrapper = ({ children }: { children?: ReactNode }) => <>{children}</>;
  render(<EnvironmentTargetSelect agentId={'agent'} id={'env'} onPick={onPick} {...props} />, {
    wrapper,
  });
  return onPick;
};

// MSM: an agent with no target runs with no execution environment, so the picker has to offer
// that choice, show it when it is the current one, and save it.
describe('msm EnvironmentTargetSelect', () => {
  it('shows "Chat only" for a LobeHub agent that has no target', () => {
    renderSelect({ value: { target: 'none' } });

    expect(select.props.value).toBe('target:none');
    expect(screen.getByTestId('trigger')).toHaveTextContent(
      'settingAgent.envPage.modes.none.title',
    );
  });

  it('offers "Chat only" next to Auto-select and passes the pick on', () => {
    const onPick = renderSelect({ value: { target: 'sandbox' } });

    expect(values()).toEqual(expect.arrayContaining(['target:none', 'target:auto']));
    select.props.onChange('target:none');
    expect(onPick).toHaveBeenCalledWith({ target: 'none' });
  });

  it('offers it to no CLI agent, whose `none` is still "nothing picked"', () => {
    renderSelect({ providerType: 'claude-code', value: { target: 'none' } });

    expect(values()).not.toContain('target:none');
    expect(select.props.value).toBeUndefined();
  });
});
