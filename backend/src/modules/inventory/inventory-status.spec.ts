import { getInventoryStatus } from './inventory-status';

describe('getInventoryStatus (RN-08)', () => {
  it('prioritizes stock-out over the minimum threshold', () => {
    expect(getInventoryStatus(0, 0)).toBe('agotado');
    expect(getInventoryStatus(0, 8)).toBe('agotado');
  });

  it('marks positive stock at or below the minimum as low', () => {
    expect(getInventoryStatus(1, 8)).toBe('bajo');
    expect(getInventoryStatus(8, 8)).toBe('bajo');
  });

  it('marks stock above the minimum as normal', () => {
    expect(getInventoryStatus(9, 8)).toBe('normal');
    expect(getInventoryStatus(1, 0)).toBe('normal');
  });
});
