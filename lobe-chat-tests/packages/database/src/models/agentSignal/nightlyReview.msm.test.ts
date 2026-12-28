// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import { users } from '../../schemas';
import type { LobeChatDatabase } from '../../type';
import { AgentSignalNightlyReviewModel } from './nightlyReview';

const serverDB: LobeChatDatabase = await getTestDB();

beforeEach(async () => {
  await serverDB.delete(users);
});

// MSM: the scheduler's user query must agree with the server gate, or it would start one
// workflow run per user only for the gate to drop it.
describe('msm nightly review scheduling', () => {
  it('lists only users who switched nightly review on, whitelist runs included', async () => {
    await serverDB.insert(users).values([
      { id: 'msm-nightly-unset' },
      { id: 'msm-nightly-labs', preference: { lab: { enableSelfLearning: true } } },
      { id: 'msm-nightly-off', preference: { lab: { enableNightlyReview: false } } },
      { id: 'msm-nightly-on', preference: { lab: { enableNightlyReview: true } } },
    ]);
    const model = new AgentSignalNightlyReviewModel(serverDB);

    expect((await model.listEligibleUsers()).map((user) => user.id)).toEqual(['msm-nightly-on']);
    expect(await model.listEligibleUsers({ whitelist: ['msm-nightly-unset'] })).toEqual([]);
  });
});
