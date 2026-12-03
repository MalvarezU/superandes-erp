import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { DomainEventData } from './realtime.events';
import { RealtimeGateway } from './realtime.gateway';

/**
 * Decouples domain writes from real-time delivery: services emit
 * `domain.*` events through `EventEmitter2` after their transaction
 * commits, and this listener forwards each event to the branch room
 * (`branch:{branchId}`) plus the `global` room (admin dashboards).
 *
 * Forwarding never throws: a broadcast failure is logged and swallowed
 * so event delivery problems can never break the request that emitted
 * the event.
 */
@Injectable()
export class RealtimeListener {
  private readonly logger = new Logger(RealtimeListener.name);

  constructor(private readonly gateway: RealtimeGateway) {}

  @OnEvent('domain.*')
  handleDomainEvent(data: DomainEventData): void {
    if (
      !data ||
      typeof data.name !== 'string' ||
      typeof data.branchId !== 'number' ||
      !data.payload
    ) {
      this.logger.warn('Ignoring malformed domain event');
      return;
    }
    try {
      this.gateway.broadcastToBranch(data.branchId, data.name, data.payload);
      this.gateway.broadcastGlobal(data.name, data.payload);
    } catch (error) {
      this.logger.warn(
        `Failed to forward domain event ${data.name}: ${(error as Error)?.message ?? error}`,
      );
    }
  }
}
