import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiFetch,
  clearRoleCookie,
  clearToken,
  getApiBaseUrl,
  getToken,
  setRoleCookie,
  setToken,
} from './client';
import { ApiError } from './errors';

describe('API client helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test/api/v1/');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('normalizes the API base URL and rejects a missing value', () => {
    expect(getApiBaseUrl()).toBe('http://api.test/api/v1');

    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    expect(() => getApiBaseUrl()).toThrow('NEXT_PUBLIC_API_URL is not defined');
  });

  it('stores and clears the auth token and role cookie', () => {
    setToken('token with spaces');
    setRoleCookie('ADMIN');

    expect(getToken()).toBe('token with spaces');
    expect(document.cookie).toContain('sa_access_token=token%20with%20spaces');
    expect(document.cookie).toContain('sa_role=ADMIN');

    clearToken();
    clearRoleCookie();

    expect(getToken()).toBeNull();
    expect(document.cookie).not.toContain('sa_access_token=token');
    expect(document.cookie).not.toContain('sa_role=ADMIN');
  });

  it('sends JSON and bearer authentication headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    setToken('test-token');

    await expect(apiFetch('/items', { method: 'POST', body: { name: 'Item' } })).resolves.toEqual({ id: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    const headers = new Headers(init.headers);
    expect(url).toBe('http://api.test/api/v1/items');
    expect(headers.get('Authorization')).toBe('Bearer test-token');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init.body).toBe(JSON.stringify({ name: 'Item' }));
  });

  it('omits authentication when explicitly disabled', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    setToken('test-token');

    await apiFetch('/public', { auth: false });

    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.has('Authorization')).toBe(false);
  });

  it('maps network failures to a stable ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(apiFetch('/items')).rejects.toMatchObject({
      status: 0,
      code: 'RED_NO_DISPONIBLE',
      message: 'No se pudo conectar con el servidor',
    });
  });

  it('maps structured backend errors and status helpers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: { codigo: 'VALIDACION', mensaje: 'Stock insuficiente', campo: 'quantity' } }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const error = await apiFetch('/sales').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: 'VALIDACION',
      message: 'Stock insuficiente',
      field: 'quantity',
      isUnprocessable: true,
      isForbidden: false,
      isServiceUnavailable: false,
    });
  });

  it('returns undefined for a 204 response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(apiFetch('/items/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});
