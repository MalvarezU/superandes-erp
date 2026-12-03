import { describe, expect, it } from 'vitest';
import {
  applyRealtimeEvent,
  mergeBoardCards,
  toBoardCard,
  type BoardCard,
} from './board';

function card(overrides: Partial<BoardCard> & { id: number; status: string }): BoardCard {
  return { ...overrides };
}

describe('toBoardCard', () => {
  it('normaliza un payload completo del socket', () => {
    expect(
      toBoardCard({ id: 7, status: 'PAID', total: 8400, branchName: 'Norte', occurredAt: '2026-01-01T10:00:00Z' }),
    ).toEqual({ id: 7, status: 'PAID', total: 8400, branchName: 'Norte', occurredAt: '2026-01-01T10:00:00Z' });
  });

  it('rechaza eventos sin id o status válidos', () => {
    expect(toBoardCard(null)).toBeNull();
    expect(toBoardCard({ id: 1 })).toBeNull();
    expect(toBoardCard({ status: 'PAID' })).toBeNull();
    expect(toBoardCard({ id: 'x', status: 'PAID' })).toBeNull();
  });
});

describe('applyRealtimeEvent', () => {
  it('inserta la tarjeta nueva al inicio sin duplicar', () => {
    const current = [card({ id: 2, status: 'PAID' })];
    const next = applyRealtimeEvent(current, card({ id: 1, status: 'PENDING_PAYMENT', total: 5000 }));

    expect(next.map((c) => c.id)).toEqual([1, 2]);
    expect(next).toHaveLength(2);
  });

  it('mueve la tarjeta al cambiar su estado y conserva los campos que el evento no trae', () => {
    const current = [
      card({ id: 1, status: 'PENDING_PAYMENT', total: 5000, branchName: 'Norte', occurredAt: 'ayer' }),
    ];
    const next = applyRealtimeEvent(current, card({ id: 1, status: 'PAID' }));

    expect(next).toHaveLength(1);
    expect(next[0]).toEqual({
      id: 1,
      status: 'PAID',
      total: 5000,
      branchName: 'Norte',
      occurredAt: 'ayer',
    });
  });

  it('actualiza los campos presentes en el evento', () => {
    const current = [card({ id: 4, status: 'PENDING', branchName: 'Sur' })];
    const next = applyRealtimeEvent(
      current,
      card({ id: 4, status: 'SENT', expectedDate: '2026-02-01' }),
    );

    expect(next[0]).toEqual({ id: 4, status: 'SENT', branchName: 'Sur', expectedDate: '2026-02-01' });
  });

  it('respeta el límite de tarjetas', () => {
    const current = [card({ id: 1, status: 'PAID' }), card({ id: 2, status: 'PAID' })];
    const next = applyRealtimeEvent(current, card({ id: 3, status: 'PAID' }), 2);

    expect(next.map((c) => c.id)).toEqual([3, 1]);
  });
});

describe('mergeBoardCards', () => {
  it('mezcla el re-fetch sin duplicados y conserva las tarjetas solo-realtime', () => {
    const current = [
      card({ id: 1, status: 'PAID' }),
      card({ id: 9, status: 'PENDING_PAYMENT', total: 100 }),
    ];
    const fetched = [card({ id: 1, status: 'CANCELLED' }), card({ id: 2, status: 'PAID' })];

    expect(mergeBoardCards(current, fetched).map((c) => c.id)).toEqual([1, 2, 9]);
    // El servidor manda: el estado fresco gana sobre el local.
    expect(mergeBoardCards(current, fetched)[0]).toEqual({ id: 1, status: 'CANCELLED' });
  });

  it('no duplica cuando no hay tarjetas nuevas', () => {
    const current = [card({ id: 1, status: 'PAID' })];
    expect(mergeBoardCards(current, [...current])).toHaveLength(1);
  });
});
