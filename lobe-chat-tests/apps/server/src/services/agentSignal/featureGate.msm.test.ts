// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { isNightlyReviewEnabledInPreference } from './featureGate';

// MSM: the nightly review reads conversations and can save skills that then appear in the
// agent's prompt, so it runs only for users who switched it on.
describe('msm nightly review gate', () => {
  it.each([
    [undefined, false],
    [null, false],
    [{}, false],
    [{ lab: { enableSelfLearning: true } }, false],
    [{ lab: { enableNightlyReview: false } }, false],
    [{ lab: { enableNightlyReview: true } }, true],
  ])('reads %j as %s', (preference, expected) => {
    expect(isNightlyReviewEnabledInPreference(preference as never)).toBe(expected);
  });
});
