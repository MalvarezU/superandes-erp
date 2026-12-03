/**
 * Domain events broadcast over the `/ops` WebSocket namespace.
 *
 * Services emit these AFTER their database transaction commits (never
 * inside the `$transaction` callback) through `EventEmitter2`. The
 * `RealtimeListener` forwards each event to the branch room
 * (`branch:{branchId}`) and to the `global` room, and the frontend
 * filters by what it needs.
 *
 * Payloads never contain personal data (no customer/user names or emails),
 * only identifiers, statuses, totals and dates.
 */

export type DomainEventName =
  | 'sale.created'
  | 'sale.paid'
  | 'sale.cancelled'
  | 'purchase-order.created'
  | 'purchase-order.sent'
  | 'purchase-order.received'
  | 'purchase-order.cancelled';

export interface DomainEventPayload {
  id: number;
  status: string;
  total?: number;
  branchName?: string;
  occurredAt?: Date | string;
  expectedDate?: Date | string;
}

export interface DomainEventData {
  /** Short event name, e.g. `sale.paid`. The full channel is `domain.${name}`. */
  name: DomainEventName;
  branchId: number;
  payload: DomainEventPayload;
}

export const DOMAIN_EVENT_PREFIX = 'domain.';

export function domainChannel(name: DomainEventName): string {
  return `${DOMAIN_EVENT_PREFIX}${name}`;
}

export function branchRoom(branchId: number): string {
  return `branch:${branchId}`;
}

export const GLOBAL_ROOM = 'global';
