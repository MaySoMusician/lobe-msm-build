import { describe, expect, it } from 'vitest';

import { DEFAULT_AGENT_CHAT_CONFIG } from './agent';

describe('msm agent chat config defaults', () => {
  it('turns automatic context compression off for new agents', () => {
    expect(DEFAULT_AGENT_CHAT_CONFIG.enableContextCompression).toBe(false);
  });
});
