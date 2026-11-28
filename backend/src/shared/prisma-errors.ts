export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  const visited = new Set<unknown>();

  while (current && typeof current === 'object' && !visited.has(current)) {
    visited.add(current);
    if ((current as { code?: unknown }).code === 'P2002') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function isRecordNotFound(error: unknown): boolean {
  let current: unknown = error;
  const visited = new Set<unknown>();

  while (current && typeof current === 'object' && !visited.has(current)) {
    visited.add(current);
    if ((current as { code?: unknown }).code === 'P2025') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
