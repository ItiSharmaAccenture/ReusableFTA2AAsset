import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CopilotEvent } from '@/types/copilot';

const mode = vi.hoisted(() => ({ current: 'live' as 'live' | 'scripted' }));
const agent = vi.hoisted(() => ({ requestUpsellRecommendations: vi.fn() }));

vi.mock('@/lib/copilot-mode', () => ({ getCopilotMode: async () => mode.current }));

// The real script's typing delays add several seconds per turn; the content is what is under test.
vi.mock('@/data/scripted-responses.json', async (importOriginal) => {
  const original = (await importOriginal<{ default: Record<string, unknown> }>()).default;
  return { default: { ...original, thinkingDelayMs: 0, streamDelayMs: 0 } };
});

// Unconfigured, so the live path answers without any network; and the request
// is a spy, so a demo turn that reached the agent would be caught.
vi.mock('@/lib/upsell-agent', () => ({
  upsellAgentConfigured: () => false,
  requestUpsellRecommendations: agent.requestUpsellRecommendations,
  UpsellAgentError: class extends Error {},
}));

const technician = { id: 'TCH-7842', fullName: 'Admin User', firstName: 'Admin' };

async function textOf(message: string): Promise<string> {
  const { runCopilotTurn } = await import('@/lib/copilot');
  let text = '';
  for await (const event of runCopilotTurn(technician, { message, history: [] }) as AsyncGenerator<CopilotEvent>) {
    if (event.type === 'delta') text += event.text;
  }
  return text;
}

afterEach(() => {
  mode.current = 'live';
  agent.requestUpsellRecommendations.mockReset();
});

describe('upsell in demo mode', () => {
  it('answers the Upsell tab button from the scripted upsell entry, without the agent', async () => {
    mode.current = 'scripted';
    const text = await textOf('Recommend upsell products');

    expect(text).toContain('Door/Window Sensor');
    expect(text).toContain('Fire Alarm 3rd Gen');
    expect(agent.requestUpsellRecommendations).not.toHaveBeenCalled();
  });

  it('still delegates in live mode', async () => {
    mode.current = 'live';
    const text = await textOf('Recommend upsell products');

    // With no agent configured the live path says so, rather than reading the script.
    expect(text).toContain('Property Upsell Agent is not configured');
    expect(text).not.toContain('Door/Window Sensor');
  });
});
