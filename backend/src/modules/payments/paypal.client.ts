import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiException } from '../../shared/api-exception';

interface TokenResponse {
  access_token: string;
  expires_in: number;
}

@Injectable()
export class PaypalClient {
  private readonly logger = new Logger(PaypalClient.name);
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string {
    return (
      this.config.get<string>('PAYPAL_API_BASE') ??
      'https://api-m.sandbox.paypal.com'
    );
  }

  private get clientId(): string | undefined {
    return this.config.get<string>('PAYPAL_CLIENT_ID');
  }

  private get clientSecret(): string | undefined {
    return this.config.get<string>('PAYPAL_CLIENT_SECRET');
  }

  private ensureConfigured(): void {
    if (!this.clientId || !this.clientSecret) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'PASARELA_NO_CONFIGURADA',
        'La pasarela de pagos no está configurada',
        null,
      );
    }
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs = 15000,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async getAccessToken(): Promise<string> {
    this.ensureConfigured();
    const now = Date.now();
    if (this.accessToken && this.tokenExpiresAt - 60_000 > now) {
      return this.accessToken;
    }

    const auth = Buffer.from(
      `${this.clientId}:${this.clientSecret}`,
    ).toString('base64');

    const response = await this.fetchWithTimeout(
      `${this.baseUrl}/v1/oauth2/token`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      },
    );

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(
        `PayPal token request failed: ${response.status} ${text}`,
      );
      throw new ApiException(
        HttpStatus.BAD_GATEWAY,
        'PASARELA_ERROR',
        'No se pudo obtener el token de acceso de PayPal',
        null,
      );
    }

    const data = (await response.json()) as TokenResponse;
    this.accessToken = data.access_token;
    const expiresInMs = (data.expires_in ?? 3600) * 1000;
    this.tokenExpiresAt = now + expiresInMs;
    return this.accessToken;
  }

  async createOrder(input: {
    amount: string;
    currency: string;
    referenceId: string;
    saleId?: number;
  }): Promise<{ orderId: string; approvalUrl: string }> {
    const token = await this.getAccessToken();
    const response = await this.fetchWithTimeout(
      `${this.baseUrl}/v2/checkout/orders`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [
            {
              reference_id: input.referenceId,
              amount: {
                value: input.amount,
                currency_code: input.currency,
              },
            },
          ],
          application_context: {
            return_url:
              this.config.get<string>('PAYPAL_RETURN_URL') ??
              `${this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000'}/ventas?cobro=${input.saleId ?? input.referenceId.replace(/^SALE-/, '')}`,
            cancel_url:
              this.config.get<string>('PAYPAL_CANCEL_URL') ??
              `${this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000'}/ventas?cobro=${input.saleId ?? input.referenceId.replace(/^SALE-/, '')}&estado=cancelada`,
          },
        }),
      },
    );

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(
        `PayPal createOrder failed: ${response.status} ${text}`,
      );
      throw new ApiException(
        HttpStatus.BAD_GATEWAY,
        'PASARELA_ERROR',
        'No se pudo crear la orden en PayPal',
        null,
      );
    }

    const data = (await response.json()) as {
      id: string;
      links?: Array<{ rel: string; href: string }>;
    };
    const approvalUrl =
      data.links?.find((link) => link.rel === 'approve')?.href ?? '';
    return { orderId: data.id, approvalUrl };
  }

  async captureOrder(
    orderId: string,
  ): Promise<{
    status: string;
    captureId: string;
    amount: string;
    currency: string;
  }> {
    const token = await this.getAccessToken();
    const response = await this.fetchWithTimeout(
      `${this.baseUrl}/v2/checkout/orders/${orderId}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      },
    );

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(
        `PayPal captureOrder failed: ${response.status} ${text}`,
      );
      throw new ApiException(
        HttpStatus.BAD_GATEWAY,
        'PASARELA_ERROR',
        'No se pudo capturar la orden en PayPal',
        null,
      );
    }

    const data = (await response.json()) as {
      status: string;
      purchase_units?: Array<{
        amount?: { value: string; currency_code: string };
        payments?: {
          captures?: Array<{
            id: string;
            amount?: { value: string; currency_code: string };
          }>;
        };
      }>;
    };
    const unit = data.purchase_units?.[0];
    const capture = unit?.payments?.captures?.[0];
    return {
      status: data.status,
      captureId: capture?.id ?? '',
      amount: capture?.amount?.value ?? unit?.amount?.value ?? '',
      currency:
        capture?.amount?.currency_code ?? unit?.amount?.currency_code ?? '',
    };
  }
}
