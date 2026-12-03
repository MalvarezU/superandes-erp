import { RealtimeListener } from './realtime.listener';

function makeListener() {
  const gateway = {
    broadcastToBranch: jest.fn(),
    broadcastGlobal: jest.fn(),
  } as any;
  const listener = new RealtimeListener(gateway);
  return { listener, gateway };
}

describe('RealtimeListener', () => {
  it('forwards each domain event to the branch room and the global room', () => {
    const { listener, gateway } = makeListener();
    const data = {
      name: 'sale.paid',
      branchId: 1,
      payload: { id: 10, status: 'PAID', total: 8400 },
    } as any;

    listener.handleDomainEvent(data);

    expect(gateway.broadcastToBranch).toHaveBeenCalledWith(
      1,
      'sale.paid',
      data.payload,
    );
    expect(gateway.broadcastGlobal).toHaveBeenCalledWith(
      'sale.paid',
      data.payload,
    );
  });

  it('ignores malformed events without broadcasting', () => {
    const { listener, gateway } = makeListener();

    listener.handleDomainEvent(null as any);
    listener.handleDomainEvent({} as any);
    listener.handleDomainEvent({
      name: 'sale.paid',
      payload: { id: 1 },
    } as any);

    expect(gateway.broadcastToBranch).not.toHaveBeenCalled();
    expect(gateway.broadcastGlobal).not.toHaveBeenCalled();
  });

  it('never throws when the gateway broadcast fails', () => {
    const { listener, gateway } = makeListener();
    gateway.broadcastToBranch.mockImplementation(() => {
      throw new Error('socket.io unavailable');
    });
    const data = {
      name: 'purchase-order.received',
      branchId: 2,
      payload: { id: 4, status: 'RECEIVED' },
    } as any;

    expect(() => listener.handleDomainEvent(data)).not.toThrow();
  });
});
