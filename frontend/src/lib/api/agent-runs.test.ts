import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from './client';
import { listAgentRuns } from './agent-runs';
import { listAgentRuns as listAgentRunsFromAi } from './ai';

vi.mock('./client', () => ({ apiFetch: vi.fn() }));

describe('agent run listing', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue([]);
  });

  it('uses the backend root runs route', async () => {
    await listAgentRuns();

    expect(apiFetch).toHaveBeenCalledWith('/runs?limit=50');
  });

  it('keeps the AI helper aligned with the backend route', async () => {
    await listAgentRunsFromAi(20);

    expect(apiFetch).toHaveBeenCalledWith('/runs?limit=20');
  });
});
