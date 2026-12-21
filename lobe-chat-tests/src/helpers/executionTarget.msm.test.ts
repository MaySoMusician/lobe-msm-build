import { RequestTrigger } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { resolveExecutionPlan, resolveExecutionTarget } from './executionTarget';

// MSM: an agent with no execution target, or a stored `none`, runs with no execution
// environment, as before upstream made `none` fall back to `auto`. Behind a device gateway
// `auto` turns on the cloud sandbox and remote-device tools whether or not either exists,
// so a plain question could cost extra model calls on tools nobody turned on.

/** The facts a server behind a device gateway passes for a web run with no device online. */
const gatewayPlan = (overrides: Partial<Parameters<typeof resolveExecutionPlan>[0]> = {}) =>
  resolveExecutionPlan({
    agencyConfig: undefined,
    canUseDevice: true,
    chatConfig: {},
    clientExecutionAvailable: true,
    defaultSandboxAvailable: false,
    onlineDeviceIds: [],
    trigger: RequestTrigger.Chat,
    wakeableDeviceIds: [],
    ...overrides,
  });

describe('msm resolveExecutionPlan behind a gateway with no device and no sandbox', () => {
  it('runs an agent with no stored target with no execution environment', () => {
    expect(gatewayPlan()).toEqual({ kind: 'none', target: 'none' });
  });

  it('does the same for a run started through the API', () => {
    expect(gatewayPlan({ trigger: RequestTrigger.Api })).toEqual({ kind: 'none', target: 'none' });
  });

  it('keeps a stored `none` for chat and bot runs alike', () => {
    const agencyConfig = { executionTarget: 'none' as const };

    expect(gatewayPlan({ agencyConfig })).toEqual({ kind: 'none', target: 'none' });
    expect(gatewayPlan({ agencyConfig, trigger: RequestTrigger.Bot })).toEqual({
      kind: 'none',
      target: 'none',
    });
  });

  it('treats a legacy Chat-mode config the same way', () => {
    expect(gatewayPlan({ chatConfig: { enableAgentMode: false } })).toEqual({
      kind: 'none',
      target: 'none',
    });
  });

  it('still honours an explicit `auto` pick', () => {
    expect(gatewayPlan({ agencyConfig: { executionTarget: 'auto' } })).toEqual({
      kind: 'device-unrouted',
      reason: 'no-online-device',
      target: 'auto',
    });
  });

  it('still honours an explicit `sandbox` pick where a sandbox exists', () => {
    expect(
      gatewayPlan({
        agencyConfig: { executionTarget: 'sandbox' },
        sandboxExecutionAvailable: true,
      }),
    ).toEqual({ kind: 'sandbox', target: 'sandbox' });
  });

  it('still routes an explicit device pick to that device while it is online', () => {
    expect(
      gatewayPlan({
        agencyConfig: { boundDeviceId: 'msm-device', executionTarget: 'device' },
        onlineDeviceIds: ['msm-device'],
      }),
    ).toMatchObject({ deviceId: 'msm-device', kind: 'device' });
  });
});

describe('msm resolveExecutionTarget', () => {
  it('keeps a stored `none` instead of falling back to `auto`', () => {
    expect(
      resolveExecutionTarget({ executionTarget: 'none' }, { clientExecutionAvailable: false }),
    ).toBe('none');
    expect(
      resolveExecutionTarget({ executionTarget: 'none' }, { clientExecutionAvailable: true }),
    ).toBe('none');
  });

  it('resolves an unset target on web to `none`', () => {
    expect(resolveExecutionTarget(undefined, { clientExecutionAvailable: false })).toBe('none');
  });

  it('still upgrades a bot run on `local` to `auto`, as upstream does', () => {
    expect(
      resolveExecutionTarget(
        { executionTarget: 'local' },
        { clientExecutionAvailable: true, trigger: RequestTrigger.Bot },
      ),
    ).toBe('auto');
  });
});
