import { describe, expect, it } from 'vitest';
import {
  agentStatusTone,
  agentTypeLabel,
  formatRelativeTime,
  normalizeAgentResult,
} from './agents';

describe('agent result helpers', () => {
  it('normalizes structured agent output', () => {
    const result = normalizeAgentResult({
      summary: 'Hay 2 productos críticos.',
      metrics: [{ label: 'Críticos', value: '2' }],
      findings: ['Arroz bajo'],
      sources: ['Inventario'],
      recommendation: { status: 'PENDING', impact: 'Medio', draft: { quantity: 10 } },
    });

    expect(result.summary).toBe('Hay 2 productos críticos.');
    expect(result.metrics).toEqual([{ label: 'Críticos', value: '2' }]);
    expect(result.findings).toEqual(['Arroz bajo']);
    expect(result.sources).toEqual(['Inventario']);
    expect(result.recommendation?.status).toBe('PENDING');
    expect(result.recommendation?.impact).toBe('Medio');
  });

  it('extracts nested output and tools', () => {
    const result = normalizeAgentResult({
      output: { resumen: 'OK', hallazgos: ['a'], fuentesConsultadas: ['ERP'] },
      toolsInvoked: ['inventory.stock'],
      degraded: false,
    });

    expect(result.summary).toBe('OK');
    expect(result.findings).toEqual(['a']);
    expect(result.sources).toContain('ERP');
  });

  it('falls back gracefully for unknown shapes', () => {
    const result = normalizeAgentResult({ foo: 1 });
    expect(result.summary).toBe('Sin resumen disponible.');
    expect(result.metrics).toEqual([{ label: 'foo', value: '1' }]);
    expect(result.findings).toEqual([]);
  });

  it('labels agent types', () => {
    expect(agentTypeLabel('CONSOLIDATED')).toBe('Consolidado');
    expect(agentTypeLabel('unknown')).toBe('unknown');
  });

  it('maps statuses to tones', () => {
    expect(agentStatusTone('PENDING')).toBe('warning');
    expect(agentStatusTone('COMPLETED')).toBe('success');
    expect(agentStatusTone('FAILED')).toBe('danger');
  });

  it('formats relative time', () => {
    const now = new Date().toISOString();
    expect(formatRelativeTime(now)).toBe('hace un momento');
    expect(formatRelativeTime('not-a-date')).toBe('not-a-date');
    expect(formatRelativeTime(null)).toBe('—');
  });
});