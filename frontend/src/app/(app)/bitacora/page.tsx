'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listAuditLogs } from '@/lib/api/audit';
import { listAgentRuns } from '@/lib/api/agent-runs';
import type { AgentRun, AuditLogEntry } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { SectionCard } from '@/components/ui/SectionCard';
import { JsonBlock } from '@/components/ui/JsonBlock';
import { formatDate } from '@/lib/utils/format';

type Tab = 'operations' | 'agents';

const PAGE_SIZE = 20;

export default function BitacoraPage() {
  const { user } = useAuth();
  const canReadAudit = user?.role === 'ADMIN';
  const canReadAgents = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [tab, setTab] = useState<Tab>(canReadAudit ? 'operations' : 'agents');

  const [auditItems, setAuditItems] = useState<AuditLogEntry[]>([]);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [agentItems, setAgentItems] = useState<AgentRun[]>([]);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);

  const [userIdFilter, setUserIdFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [fromFilter, setFromFilter] = useState('');
  const [toFilter, setToFilter] = useState('');

  const [expanded, setExpanded] = useState<number | null>(null);

  const loadAudit = useCallback(async () => {
    if (!canReadAudit) return;
    setAuditLoading(true);
    setAuditError(null);
    try {
      const result = await listAuditLogs({
        page: auditPage,
        pageSize: PAGE_SIZE,
        userId: userIdFilter ? Number(userIdFilter) : undefined,
        action: actionFilter || undefined,
        entityType: entityFilter || undefined,
        from: fromFilter ? `${fromFilter}T00:00:00.000Z` : undefined,
        to: toFilter ? `${toFilter}T23:59:59.999Z` : undefined,
      });
      setAuditItems(result.items);
      setAuditTotalPages(result.totalPages || 1);
    } catch (err) {
      setAuditError(err instanceof ApiError ? err.message : 'No se pudo cargar la bitácora');
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, canReadAudit, userIdFilter, actionFilter, entityFilter, fromFilter, toFilter]);

  const loadAgents = useCallback(async () => {
    if (!canReadAgents) return;
    setAgentLoading(true);
    setAgentError(null);
    try {
      const result = await listAgentRuns(50);
      setAgentItems(result);
    } catch (err) {
      setAgentError(err instanceof ApiError ? err.message : 'No se pudieron cargar las ejecuciones');
    } finally {
      setAgentLoading(false);
    }
  }, [canReadAgents]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (tab === 'operations') void loadAudit();
      else void loadAgents();
    }, 0);
    return () => clearTimeout(timer);
  }, [tab, loadAudit, loadAgents]);

  function clearFilters() {
    setUserIdFilter('');
    setActionFilter('');
    setEntityFilter('');
    setFromFilter('');
    setToFilter('');
    setAuditPage(1);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bitácora"
        description="Operaciones críticas y ejecuciones de agentes, con fecha, usuario y resultado."
      />

      <div className="flex gap-2 border-b border-slate-200">
        {canReadAudit && (
          <button
            type="button"
            onClick={() => setTab('operations')}
            className={`inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors ${
              tab === 'operations'
                ? 'border-primary text-primary-text'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            Operaciones
          </button>
        )}
        {canReadAgents && (
          <button
            type="button"
            onClick={() => setTab('agents')}
            className={`inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors ${
              tab === 'agents'
                ? 'border-primary text-primary-text'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            Agentes
          </button>
        )}
      </div>

      {tab === 'operations' && (
        <>
          <SectionCard title="Filtros de operaciones" description="Acota el historial por usuario, acción, entidad o fecha.">
            <div className="grid gap-4 md:grid-cols-5">
              <label className="text-sm">
                <span className="mb-1.5 block font-medium text-text">Usuario ID</span>
                <input value={userIdFilter} onChange={(e) => setUserIdFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
              <label className="text-sm">
                <span className="mb-1.5 block font-medium text-text">Acción</span>
                <input value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
              <label className="text-sm">
                <span className="mb-1.5 block font-medium text-text">Entidad</span>
                <input value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
              <label className="text-sm">
                <span className="mb-1.5 block font-medium text-text">Desde</span>
                <input type="date" value={fromFilter} onChange={(e) => setFromFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
              <label className="text-sm">
                <span className="mb-1.5 block font-medium text-text">Hasta</span>
                <input type="date" value={toFilter} onChange={(e) => setToFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => { setAuditPage(1); void loadAudit(); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">
                <Icon name="filter" size={17} />
                Aplicar filtros
              </button>
              <button type="button" onClick={clearFilters} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Limpiar</button>
            </div>
          </SectionCard>

          {auditLoading && (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          )}

          {auditError && <ErrorState message={auditError} onRetry={() => void loadAudit()} />}

          {!auditLoading && !auditError && auditItems.length === 0 && (
            <EmptyState title="Sin operaciones" description="No hay registros para los filtros aplicados." />
          )}

          {!auditLoading && !auditError && auditItems.length > 0 && (
            <>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-surface" tabIndex={0} role="region" aria-label="Tabla de operaciones de bitácora">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-surface-muted text-left text-xs font-medium text-text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium text-stone-700">Fecha</th>
                      <th className="px-3 py-2 text-left font-medium text-stone-700">Usuario</th>
                      <th className="px-3 py-2 text-left font-medium text-stone-700">Acción</th>
                      <th className="px-3 py-2 text-left font-medium text-stone-700">Entidad</th>
                      <th className="px-3 py-2 text-left font-medium text-stone-700">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {auditItems.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="px-3 py-2 whitespace-nowrap text-stone-600">
                          {formatDate(item.createdAt)}
                        </td>
                        <td className="break-words px-3 py-2 text-stone-700 [overflow-wrap:anywhere]">
                          {item.user.name}
                          <span className="block text-xs text-stone-500">{item.user.role}</span>
                        </td>
                        <td className="break-words px-3 py-2 font-medium text-stone-900 [overflow-wrap:anywhere]">{item.action}</td>
                        <td className="break-words px-3 py-2 text-stone-600 [overflow-wrap:anywhere]">
                          {item.entityType}
                          {item.entityId !== null && <span className="block text-xs">#{item.entityId}</span>}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                            className="inline-flex min-h-9 items-center text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
                          >
                            {expanded === item.id ? 'Ocultar' : 'Ver detalle'}
                          </button>
                          {expanded === item.id && (
                            <JsonBlock value={item.detail} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination page={auditPage} totalPages={auditTotalPages} onChange={setAuditPage} />
            </>
          )}
        </>
      )}

      {tab === 'agents' && (
        <>
          {agentLoading && (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          )}

          {agentError && <ErrorState message={agentError} onRetry={() => void loadAgents()} />}

          {!agentLoading && !agentError && agentItems.length === 0 && (
            <EmptyState title="Sin ejecuciones" description="No hay ejecuciones de agentes registradas." />
          )}

          {!agentLoading && !agentError && agentItems.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-surface" tabIndex={0} role="region" aria-label="Tabla de ejecuciones de agentes">
              <table className="min-w-full divide-y divide-stone-200 text-xs">
                <thead className="bg-surface-muted text-left text-xs font-medium text-text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-stone-700">Fecha</th>
                    <th className="px-3 py-2 text-left font-medium text-stone-700">Agente</th>
                    <th className="px-3 py-2 text-left font-medium text-stone-700">Estado</th>
                    <th className="px-3 py-2 text-left font-medium text-stone-700">Aprobado</th>
                    <th className="px-3 py-2 text-left font-medium text-stone-700">Modelo</th>
                    <th className="px-3 py-2 text-left font-medium text-stone-700">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {agentItems.map((item) => (
                    <tr key={item.id} className="align-top">
                      <td className="px-3 py-2 whitespace-nowrap text-stone-600">
                        {formatDate(item.createdAt)}
                      </td>
                      <td className="break-words px-3 py-2 font-medium text-stone-900 [overflow-wrap:anywhere]">{item.agentType}</td>
                      <td className="px-3 py-2">
                        <Badge tone="active">{item.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-stone-600">{item.approved ? 'Sí' : 'No'}</td>
                      <td className="break-words px-3 py-2 text-stone-600 [overflow-wrap:anywhere]">{item.model ?? '—'}</td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                          className="inline-flex min-h-9 items-center text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
                        >
                          {expanded === item.id ? 'Ocultar' : 'Ver detalle'}
                        </button>
                        {expanded === item.id && (
                          <JsonBlock value={item.output ?? item.dataUsed} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {!canReadAudit && !canReadAgents && (
        <EmptyState title="Sin acceso" description="No tienes permisos para consultar la bitácora." />
      )}
    </div>
  );
}
