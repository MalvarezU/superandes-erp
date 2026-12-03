import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from './client';
import {
  cancelSale,
  capturePayment,
  cashPayment,
  createPaymentOrder,
  getSalePayment,
} from './sales';

vi.mock('./client', () => ({ apiFetch: vi.fn() }));

const mockedFetch = vi.mocked(apiFetch);

describe('sales payment API contracts', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedFetch.mockResolvedValue(undefined);
  });

  it('uses the expected payment endpoints and methods', async () => {
    await createPaymentOrder(7);
    await capturePayment(7);
    await cashPayment(7);
    await cancelSale(7);
    await getSalePayment(7);

    expect(mockedFetch).toHaveBeenNthCalledWith(1, '/sales/7/payments/order', { method: 'POST' });
    expect(mockedFetch).toHaveBeenNthCalledWith(2, '/sales/7/payments/capture', { method: 'POST' });
    expect(mockedFetch).toHaveBeenNthCalledWith(3, '/sales/7/payments/cash', { method: 'POST' });
    expect(mockedFetch).toHaveBeenNthCalledWith(4, '/sales/7/cancel', { method: 'PATCH' });
    expect(mockedFetch).toHaveBeenNthCalledWith(5, '/sales/7/payment');
  });
});
