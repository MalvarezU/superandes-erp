import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { WsAuthenticator } from '@nestjs/authentication';
import type { Server, Socket } from 'socket.io';
import type { AuthUser } from '../auth/auth.types';
import { GLOBAL_ROOM, branchRoom } from './realtime.events';

/**
 * Parses the same `CORS_ORIGINS` variable the HTTP layer uses in
 * `configureApp` (comma-separated, trimmed, non-empty), so the WebSocket
 * handshake accepts exactly the same origins as the REST API.
 */
function parseCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS ?? 'http://localhost:3000';
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : ['http://localhost:3000'];
}

export interface SocketAuthData {
  userId: number;
  role: AuthUser['role'];
  branchId: number | null;
}

/**
 * Real-time gateway for operations dashboards (`/ops` namespace).
 *
 * Handshake authentication reuses the project's authentication scheme:
 * `WsAuthenticator` runs the registered `JwtAuth` (JwtBearer) provider,
 * which reads `client.handshake.auth.token` (sent by the frontend from
 * `localStorage 'sa_access_token'`) or the `Authorization: Bearer`
 * header. Connections with a missing or invalid token are rejected
 * (`client.disconnect()`), so no unauthenticated socket stays open.
 *
 * Room assignment is server-side only: the client can never choose its
 * room. Cashiers/managers with a branch join `branch:{branchId}`;
 * admins (and branch-less roles such as buyers) join `global`.
 */
@WebSocketGateway({
  namespace: '/ops',
  cors: { origin: parseCorsOrigins(), credentials: true },
})
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly wsAuth: WsAuthenticator) {}

  async handleConnection(client: Socket): Promise<void> {
    let user: AuthUser | null = null;
    try {
      const result = await this.wsAuth.authenticateConnection(client as never);
      if (result?.user) user = result.user as AuthUser;
    } catch (error) {
      this.logger.warn(
        `Handshake authentication failed: ${(error as Error)?.message ?? error}`,
      );
      user = null;
    }

    if (!user) {
      try {
        client.disconnect(true);
      } catch (error) {
        this.logger.warn(
          `Failed to disconnect unauthenticated socket: ${(error as Error)?.message ?? error}`,
        );
      }
      return;
    }

    const authData: SocketAuthData = {
      userId: user.id,
      role: user.role,
      branchId: user.branchId,
    };
    client.data.user = authData;

    try {
      if (authData.branchId !== null && authData.branchId !== undefined) {
        await client.join(branchRoom(authData.branchId));
      }
      if (
        authData.role === 'ADMIN' ||
        authData.branchId === null ||
        authData.branchId === undefined
      ) {
        await client.join(GLOBAL_ROOM);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to join room for user ${authData.userId}: ${(error as Error)?.message ?? error}`,
      );
      try {
        client.disconnect(true);
      } catch {
        // The socket is already half-closed; nothing else to do.
      }
    }
  }

  broadcastToBranch(
    branchId: number,
    event: string,
    payload: unknown,
  ): void {
    try {
      this.server?.to(branchRoom(branchId)).emit(event, payload);
    } catch (error) {
      this.logger.warn(
        `Broadcast to branch ${branchId} failed for event ${event}: ${(error as Error)?.message ?? error}`,
      );
    }
  }

  broadcastGlobal(event: string, payload: unknown): void {
    try {
      this.server?.to(GLOBAL_ROOM).emit(event, payload);
    } catch (error) {
      this.logger.warn(
        `Global broadcast failed for event ${event}: ${(error as Error)?.message ?? error}`,
      );
    }
  }
}
