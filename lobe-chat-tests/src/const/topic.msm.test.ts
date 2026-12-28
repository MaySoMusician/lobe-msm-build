import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SIDEBAR_TOPIC_SOURCES,
  matchesTopicTriggerFilter,
  normalizeSidebarTopicSources,
  sidebarTopicTriggerFilter,
} from './topic';

// MSM: the agent sidebar lists topics started through the API by default, next to chats
// and bot conversations. An agent whose sources were already picked keeps its own choice.

describe('msm default sidebar topic sources', () => {
  it('lists Chat, Channel, Bot and API topics by default', () => {
    expect(DEFAULT_SIDEBAR_TOPIC_SOURCES).toEqual(['chat', 'channel', 'bot', 'api']);
    expect(normalizeSidebarTopicSources(undefined)).toEqual(['chat', 'channel', 'bot', 'api']);
  });

  it('falls back to that default when a saved choice lists no topic-list source', () => {
    expect(normalizeSidebarTopicSources(['channel'])).toEqual(['chat', 'channel', 'bot', 'api']);
    expect(normalizeSidebarTopicSources(['unknown-source'])).toEqual(['chat', 'channel', 'bot', 'api']);
  });

  it('keeps API topics in the default list while webhook, task and eval stay out', () => {
    const filter = sidebarTopicTriggerFilter(DEFAULT_SIDEBAR_TOPIC_SOURCES);

    expect(filter.excludeTriggers).not.toContain('api');
    expect(filter.excludeTriggers).toEqual(
      expect.arrayContaining(['webhook', 'task', 'eval', 'channel', 'cron', 'document']),
    );
    expect(matchesTopicTriggerFilter('api', filter)).toBe(true);
    expect(matchesTopicTriggerFilter('bot', filter)).toBe(true);
    expect(matchesTopicTriggerFilter(null, filter)).toBe(true);
    expect(matchesTopicTriggerFilter('webhook', filter)).toBe(false);
  });

  it('leaves a saved Chat + Bot choice without API topics', () => {
    const saved = normalizeSidebarTopicSources(['chat', 'bot']);

    expect(saved).toEqual(['chat', 'bot']);
    expect(sidebarTopicTriggerFilter(saved).excludeTriggers).toContain('api');
    expect(matchesTopicTriggerFilter('api', sidebarTopicTriggerFilter(saved))).toBe(false);
  });
});
