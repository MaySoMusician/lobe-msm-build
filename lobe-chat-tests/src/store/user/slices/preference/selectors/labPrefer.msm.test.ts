import { describe, expect, it } from 'vitest';

import type { UserState } from '@/store/user/initialState';

import { labPreferSelectors } from './labPrefer';

const state = (lab?: Record<string, boolean>) => ({ preference: { lab } }) as unknown as UserState;

describe('msm nightly review switch', () => {
  it('is off until the user turns it on, like the server gate', () => {
    expect(labPreferSelectors.enableNightlyReview(state())).toBe(false);
    expect(labPreferSelectors.enableNightlyReview(state({ enableNightlyReview: true }))).toBe(true);
  });
});
