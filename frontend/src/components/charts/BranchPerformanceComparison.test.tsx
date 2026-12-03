import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BranchPerformanceComparison } from './BranchPerformanceComparison';
import type { BranchPerformanceChartDatum } from '@/lib/utils/charts';

const data: BranchPerformanceChartDatum[] = [
  { branchId: 1, label: 'Norte', revenue: 9000, cost: 5000, margin: 4000, marginPercent: 44.44, salesCount: 120, stockoutCount: 3 },
  { branchId: 2, label: 'Sur', revenue: 4000, cost: 2500, margin: 1500, marginPercent: 37.5, salesCount: 80, stockoutCount: 9 },
];

function currency(value: number): string {
  return `$${value.toLocaleString('es-CO')}`;
}

describe('BranchPerformanceComparison', () => {
  it('selects a desktop row with Enter and Space', async () => {
    const user = userEvent.setup();
    render(<BranchPerformanceComparison data={data} currencyFormatter={currency} />);

    const bodyRows = screen.getAllByRole('row').slice(1);
    expect(bodyRows).toHaveLength(2);
    for (const row of bodyRows) {
      expect(row).toHaveAttribute('tabindex', '0');
    }

    (bodyRows[1] as HTMLElement).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Sur');

    (bodyRows[0] as HTMLElement).focus();
    await user.keyboard(' ');
    expect(screen.getByRole('status')).toHaveTextContent('Norte');
  });

  it('exposes the pressed state on the mobile cards', async () => {
    const user = userEvent.setup();
    render(<BranchPerformanceComparison data={data} currencyFormatter={currency} />);

    const surCard = screen.getByRole('button', { name: /Sur/ });
    expect(surCard).toHaveAttribute('aria-pressed', 'false');
    await user.click(surCard);
    expect(surCard).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Sur');
  });
});
