export interface AgentMetric {
  label: string;
  value: string;
}

export interface AgentRecommendation {
  status?: string;
  title?: string;
  impact?: string;
  detail?: unknown;
}

export interface AgentResultView {
  summary: string;
  metrics: AgentMetric[];
  findings: string[];
  sources: string[];
  recommendation: AgentRecommendation | null;
  raw: unknown;
}

const METRIC_KEYS = ['metrics', 'metricas', 'kpis'];
const FINDING_KEYS = ['findings', 'hallazgos', 'insights', 'issues', 'alerts'];
const SOURCE_KEYS = ['sources', 'fuentes', 'fuentesConsultadas', 'toolsInvoked', 'dataUsed'];
const SUMMARY_KEYS = ['summary', 'resumen', 'message', 'response', 'overview', 'conclusion'];
const RECOMMENDATION_KEYS = ['recommendation', 'recomendacion'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item;
        if (isRecord(item)) {
          return asString(item.label ?? item.name ?? item.text ?? item.message ?? item.title) ?? JSON.stringify(item);
        }
        return asString(item);
      })
      .filter((item): item is string => Boolean(item));
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .map(([key, val]) => {
        const text = asString(val);
        return text ? `${key}: ${text}` : null;
      })
      .filter((item): item is string => Boolean(item));
  }
  const text = asString(value);
  return text ? [text] : [];
}

function toMetrics(value: unknown): AgentMetric[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (!isRecord(item)) return null;
        const label = asString(item.label ?? item.name ?? item.key ?? item.title);
        const rawValue = item.value ?? item.valor ?? item.count ?? item.total;
        const valueText = asString(rawValue);
        if (!label || !valueText) return null;
        return { label, value: valueText };
      })
      .filter((item): item is AgentMetric => Boolean(item));
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .map(([key, val]) => {
        const text = asString(val);
        return text ? { label: key, value: text } : null;
      })
      .filter((item): item is AgentMetric => Boolean(item));
  }
  return [];
}

function pick(container: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(container, key)) return container[key];
  }
  return undefined;
}

function normalizeContainer(result: unknown): Record<string, unknown> {
  if (isRecord(result)) {
    const nested = result.output ?? result.data ?? result.result ?? result.payload;
    if (isRecord(nested) && !('summary' in result) && !('resumen' in result)) {
      return { ...nested, ...result };
    }
    return result;
  }
  return {};
}

export function normalizeAgentResult(result: unknown): AgentResultView {
  const container = normalizeContainer(result);
  const summary = asString(pick(container, SUMMARY_KEYS)) ?? 'Sin resumen disponible.';

  let metrics = toMetrics(pick(container, METRIC_KEYS));
  if (metrics.length === 0) {
    const dataUsed = container.dataUsed;
    if (isRecord(dataUsed)) metrics = toMetrics(dataUsed);
  }
  if (metrics.length === 0) {
    const ignored = new Set([...SUMMARY_KEYS, ...FINDING_KEYS, ...SOURCE_KEYS, ...METRIC_KEYS, 'recommendation', 'recomendacion', 'data', 'output', 'result', 'payload', 'dataUsed', 'toolsInvoked']);
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(container)) {
      if (!ignored.has(key)) cleaned[key] = value;
    }
    metrics = toMetrics(cleaned);
  }

  const findings = toStringList(pick(container, FINDING_KEYS));
  const sources = toStringList(pick(container, SOURCE_KEYS));

  const rawRecommendation = pick(container, RECOMMENDATION_KEYS);
  let recommendation: AgentRecommendation | null = null;
  if (isRecord(rawRecommendation)) {
    recommendation = {
      status: asString(rawRecommendation.status ?? rawRecommendation.estado) ?? undefined,
      title: asString(rawRecommendation.title ?? rawRecommendation.titulo) ?? undefined,
      impact: asString(rawRecommendation.impact ?? rawRecommendation.impacto) ?? undefined,
      detail: rawRecommendation.draft ?? rawRecommendation.detail ?? rawRecommendation.detalle ?? rawRecommendation,
    };
  } else {
    const status = asString(rawRecommendation);
    if (status) recommendation = { status };
  }

  return { summary, metrics, findings, sources, recommendation, raw: result };
}

export function agentTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    INVENTORY: 'Inventario',
    COMMERCIAL: 'Comercial',
    CONSOLIDATED: 'Consolidado',
    inventory: 'Inventario',
    commercial: 'Comercial',
    consolidated: 'Consolidado',
  };
  return labels[type] ?? type;
}

export function agentStatusTone(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized.includes('FAIL') || normalized.includes('ERROR')) return 'danger';
  if (normalized.includes('PENDING') || normalized.includes('DEGRADED')) return 'warning';
  if (normalized.includes('NONE') || normalized.includes('NO')) return 'neutral';
  if (normalized.includes('APPROV') || normalized.includes('COMPLET') || normalized.includes('OK')) return 'success';
  return 'ai';
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return 'hace un momento';
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr} h`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `hace ${diffDay} d`;
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}