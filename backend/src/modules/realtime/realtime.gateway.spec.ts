import { RealtimeGateway } from './realtime.gateway';

function makeClient(overrides: Record<string, unknown> = {}) {
  return {
    data: {},
    handshake: { auth: {}, headers: {} },
    join: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn(),
    ...overrides,
  } as any;
}

function makeGateway(authResult: unknown) {
  const wsAuth = {
    authenticateConnection: jest.fn().mockResolvedValue(authResult),
  } as any;
  const gateway = new RealtimeGateway(wsAuth);
  return { gateway, wsAuth };
}

describe('RealtimeGateway', () => {
  it('cashier with branch joins branch room and stores auth data', async () => {
    const user = {
      id: 3,
      name: 'Cajero',
      email: 'cashier@superandes.test',
      role: 'CASHIER',
      branchId: 1,
      isActive: true,
    };
    const { gateway, wsAuth } = makeGateway({ user });
    const client = makeClient();

    await gateway.handleConnection(client);

    expect(wsAuth.authenticateConnection).toHaveBeenCalledWith(client);
    expect(client.data.user).toEqual({
      userId: 3,
      role: 'CASHIER',
      branchId: 1,
    });
    expect(client.join).toHaveBeenCalledWith('branch:1');
    expect(client.join).not.toHaveBeenCalledWith('global');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('admin without branch joins the global room', async () => {
    const user = {
      id: 1,
      name: 'Admin',
      email: 'admin@superandes.test',
      role: 'ADMIN',
      branchId: null,
      isActive: true,
    };
    const { gateway } = makeGateway({ user });
    const client = makeClient();

    await gateway.handleConnection(client);

    expect(client.data.user).toMatchObject({ userId: 1, role: 'ADMIN' });
    expect(client.join).toHaveBeenCalledWith('global');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('buyer without branch joins the global room', async () => {
    const user = {
      id: 7,
      name: 'Comprador',
      email: 'buyer@superandes.test',
      role: 'BUYER',
      branchId: null,
      isActive: true,
    };
    const { gateway } = makeGateway({ user });
    const client = makeClient();

    await gateway.handleConnection(client);

    expect(client.join).toHaveBeenCalledWith('global');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('invalid token disconnects the socket without joining rooms', async () => {
    const { gateway } = makeGateway(null);
    const client = makeClient();

    await gateway.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.data.user).toBeUndefined();
  });

  it('authenticator failure disconnects the socket', async () => {
    const wsAuth = {
      authenticateConnection: jest
        .fn()
        .mockRejectedValue(new Error('store unavailable')),
    } as any;
    const gateway = new RealtimeGateway(wsAuth);
    const client = makeClient();

    await gateway.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
  });

  it('broadcastToBranch emits to the branch room', () => {
    const { gateway } = makeGateway({ user: null });
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    gateway.server = { to } as any;

    gateway.broadcastToBranch(2, 'sale.paid', { id: 10 });

    expect(to).toHaveBeenCalledWith('branch:2');
    expect(emit).toHaveBeenCalledWith('sale.paid', { id: 10 });
  });

  it('broadcastGlobal emits to the global room', () => {
    const { gateway } = makeGateway({ user: null });
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    gateway.server = { to } as any;

    gateway.broadcastGlobal('sale.paid', { id: 10 });

    expect(to).toHaveBeenCalledWith('global');
    expect(emit).toHaveBeenCalledWith('sale.paid', { id: 10 });
  });
});
