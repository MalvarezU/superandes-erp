// Helpers puros del tablero en vivo: construyen y mezclan tarjetas de
// ventas y órdenes de compra a partir del estado REST y los eventos del
// namespace `/ops`. Sin sockets aquí para que la lógica sea testeable.

export interface RealtimePayload {
  id: number;
  status: string;
  total?: number;
  branchName?: string;
  occurredAt?: string;
  expectedDate?: string;
}

// Tarjeta liviana del tablero. El `status` usa los códigos del backend
// (`PENDING_PAYMENT` | `PAID` | `CANCELLED` en ventas,
// `PENDING` | `SENT` | `RECEIVED` | `CANCELLED` en compras).
export interface BoardCard {
  id: number;
  status: string;
  total?: number;
  branchName?: string;
  occurredAt?: string;
  expectedDate?: string;
}

export const BOARD_LIMIT = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

// Normaliza el payload crudo del socket a una tarjeta parcial. Devuelve
// `null` si el evento no trae los campos mínimos (`id`, `status`).
export function toBoardCard(payload: unknown): BoardCard | null {
  if (!isRecord(payload)) return null;
  const id = asNumber(payload.id);
  const status = asString(payload.status);
  if (id === undefined || status === undefined) return null;
  const card: BoardCard = { id, status };
  const total = asNumber(payload.total);
  if (total !== undefined) card.total = total;
  const branchName = asString(payload.branchName);
  if (branchName !== undefined) card.branchName = branchName;
  const occurredAt = asString(payload.occurredAt);
  if (occurredAt !== undefined) card.occurredAt = occurredAt;
  const expectedDate = asString(payload.expectedDate);
  if (expectedDate !== undefined) card.expectedDate = expectedDate;
  return card;
}

// Aplica un evento en tiempo real sobre las tarjetas actuales: si la tarjeta
// existe actualiza su estado y los campos presentes (sin borrar los que el
// evento no trae); si es nueva la agrega al inicio. Sin duplicados.
export function applyRealtimeEvent(
  cards: BoardCard[],
  event: BoardCard,
  limit: number = BOARD_LIMIT,
): BoardCard[] {
  const index = cards.findIndex((card) => card.id === event.id);
  if (index === -1) {
    return [event, ...cards].slice(0, limit);
  }
  return cards.map((card) =>
    card.id === event.id
      ? {
          ...card,
          status: event.status,
          ...(event.total !== undefined ? { total: event.total } : {}),
          ...(event.branchName !== undefined ? { branchName: event.branchName } : {}),
          ...(event.occurredAt !== undefined ? { occurredAt: event.occurredAt } : {}),
          ...(event.expectedDate !== undefined ? { expectedDate: event.expectedDate } : {}),
        }
      : card,
  );
}

// Mezcla el resultado de un re-fetch REST con las tarjetas que ya llegaron
// por socket: el servidor manda primero y las tarjetas solo-realtime se
// conservan al final. Sin duplicados por id.
export function mergeBoardCards(current: BoardCard[], fetched: BoardCard[]): BoardCard[] {
  const fetchedIds = new Set(fetched.map((card) => card.id));
  return [...fetched, ...current.filter((card) => !fetchedIds.has(card.id))];
}
