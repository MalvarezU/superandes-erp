/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listCategories } from '@/lib/api/categories';
import {
  chat,
  runInventoryAgent,
  runCommercialAgent,
  runConsolidatedAgent,
  approveAgentRun,
  listAgentRuns,
} from '@/lib/api/ai';
import type { AgentRun, Branch, ChatResult, ConsolidatedResult } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { JsonBlock } from '@/components/ui/JsonBlock';
import { Modal } from '@/components/ui/Modal';
import { AgentFlowDiagram } from '@/components/agentes/AgentFlowDiagram';
import {
  normalizeAgentResult,
  agentTypeLabel,
  agentStatusTone,
  formatRelativeTime,
} from '@/lib/utils/agents';

type AgentKey = 'inventory' | 'commercial' | 'consolidated';

const AGENT_META: Record<AgentKey, { title: string; description: string; icon: 'layers' | 'chart' | 'sparkles' }> = {
  inventory: { title: 'Inventario', description: 'Detecta quiebres, stock bajo y reposición.', icon: 'layers' },
  commercial: { title: 'Comercial', description: 'Resume ventas, margen y tendencias.', icon: 'chart' },
  consolidated: { title: 'Consolidado', description: 'Combina inventario y comercial para decidir compras.', icon: 'sparkles' },
};

const CONSOLIDATED_STEPS = ['Analizar', 'Proponer', 'Revisar', 'Aprobar', 'Crear orden'];

export default function AgentesPage() {
  const { user } = useAuth();
  const canInventory = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'BUYER';
  const canCommercial = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canApprove = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [activeAgent, setActiveAgent] = useState<AgentKey>('inventory');

  // inventory
  const [invBranchId, setInvBranchId] = useState<number | undefined>(undefined);
  const [invCategoryId, setInvCategoryId] = useState<number | undefined>(undefined);
  const [invResult, setInvResult] = useState<unknown>(null);
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState<string | null>(null);

  // commercial
  const [comBranchId, setComBranchId] = useState<number | undefined>(undefined);
  const [comPeriodo, setComPeriodo] = useState('mes actual');
  const [comResult, setComResult] = useState<unknown>(null);
  const [comLoading, setComLoading] = useState(false);
  const [comError, setComError] = useState<string | null>(null);

  // consolidated
  const [conBranchId, setConBranchId] = useState<number | undefined>(undefined);
  const [conCategoryId, setConCategoryId] = useState<number | undefined>(undefined);
  const [conPeriodo, setConPeriodo] = useState('mes actual');
  const [conResult, setConResult] = useState<ConsolidatedResult | null>(null);
  const [conLoading, setConLoading] = useState(false);
  const [conError, setConError] = useState<string | null>(null);
  const [conStep, setConStep] = useState(0);
  const [approving, setApproving] = useState(false);
  const [approveMsg, setApproveMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // chatbot shortcut
  const [chatQuestion, setChatQuestion] = useState('');
  const [chatResult, setChatResult] = useState<ChatResult | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // runs
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsError, setRunsError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [approvedFilter, setApprovedFilter] = useState('');
  const [expandedRun, setExpandedRun] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([listBranches(), listCategories()])
      .then(([bs, cs]) => {
        setBranches(bs);
        setCategories(cs);
        if (user?.branchId) {
          setInvBranchId(user.branchId);
          setComBranchId(user.branchId);
          setConBranchId(user.branchId);
        } else if (bs.length > 0) {
          setInvBranchId(bs[0].id);
          setComBranchId(bs[0].id);
          setConBranchId(bs[0].id);
        }
      })
      .catch((err) => setSetupError(err instanceof ApiError ? err.message : 'No se pudieron cargar sucursales y categorías'));
  }, [user?.branchId]);

  const loadRuns = useCallback(async () => {
    if (!canApprove) return;
    setRunsLoading(true);
    setRunsError(null);
    try {
      const res = await listAgentRuns(50);
      setRuns(res);
    } catch (err) {
      setRunsError(err instanceof ApiError ? err.message : 'No se pudieron cargar las ejecuciones');
    } finally {
      setRunsLoading(false);
    }
  }, [canApprove]);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  async function handleChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatQuestion.trim()) return;
    setChatLoading(true);
    setChatError(null);
    setChatResult(null);
    try {
      const res = await chat(chatQuestion.trim());
      setChatResult(res);
    } catch (err) {
      setChatError(err instanceof ApiError ? err.message : 'No se pudo consultar el chatbot');
    } finally {
      setChatLoading(false);
    }
  }

  async function handleInvRun(e: React.FormEvent) {
    e.preventDefault();
    setInvLoading(true);
    setInvError(null);
    setInvResult(null);
    try {
      const res = await runInventoryAgent({ branchId: invBranchId, categoryId: invCategoryId });
      setInvResult(res);
    } catch (err) {
      setInvError(err instanceof ApiError ? err.message : 'No se pudo ejecutar el agente');
    } finally {
      setInvLoading(false);
    }
  }

  async function handleComRun(e: React.FormEvent) {
    e.preventDefault();
    setComLoading(true);
    setComError(null);
    setComResult(null);
    try {
      const res = await runCommercialAgent({ branchId: comBranchId, periodo: comPeriodo });
      setComResult(res);
    } catch (err) {
      setComError(err instanceof ApiError ? err.message : 'No se pudo ejecutar el agente');
    } finally {
      setComLoading(false);
    }
  }

  async function handleConRun(e: React.FormEvent) {
    e.preventDefault();
    setConLoading(true);
    setConError(null);
    setConResult(null);
    setApproveMsg(null);
    setConStep(0);
    try {
      const res = await runConsolidatedAgent({ branchId: conBranchId, categoryId: conCategoryId, periodo: conPeriodo });
      setConResult(res);
      setConStep(1);
    } catch (err) {
      setConError(err instanceof ApiError ? err.message : 'No se pudo ejecutar el consolidado');
    } finally {
      setConLoading(false);
    }
  }

  async function handleApprove() {
    if (!conResult?.runId) return;
    setApproving(true);
    setApproveMsg(null);
    try {
      const res = await approveAgentRun(conResult.runId);
      setApproveMsg(`Orden de compra #${(res.purchaseOrder as { id?: number })?.id ?? ''} creada y ejecución aprobada.`);
      setConStep(4);
      await loadRuns();
    } catch (err) {
      setApproveMsg(err instanceof ApiError ? err.message : 'No se pudo aprobar');
    } finally {
      setApproving(false);
      setConfirmOpen(false);
    }
  }

  const invView = invResult ? normalizeAgentResult(invResult) : null;
  const comView = comResult ? normalizeAgentResult(comResult) : null;
  const conView = conResult ? normalizeAgentResult(conResult) : null;

  const filteredRuns = runs.filter((run) => {
    if (typeFilter && run.agentType !== typeFilter) return false;
    if (statusFilter && run.status !== statusFilter) return false;
    if (approvedFilter === 'yes' && !run.approved) return false;
    if (approvedFilter === 'no' && run.approved) return false;
    return true;
  });

  const aiState = conLoading || invLoading || comLoading || chatLoading
    ? { label: 'IA ejecutando', tone: 'ai' }
    : conError || invError || comError || chatError
      ? { label: 'IA con error', tone: 'danger' }
      : conResult?.degraded || invResult && (invResult as { degraded?: boolean })?.degraded || comResult && (comResult as { degraded?: boolean })?.degraded
        ? { label: 'Modo degradado', tone: 'warning' }
        : { label: 'Lista para ejecutar', tone: 'ai' };

  const runTypes = Array.from(new Set(runs.map((r) => r.agentType)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agentes"
        description="Centro de agentes de IA para inventario, comercial y decisiones consolidadas."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={aiState.tone}>{aiState.label}</StatusBadge>
            <Link
              href="/chatbot"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Icon name="sparkles" size={16} />
              Abrir asistente
            </Link>
          </div>
        }
      />

      {setupError ? <ErrorState message={setupError} onRetry={() => window.location.reload()} /> : null}

      {/* Catalog */}
      <section aria-label="Catálogo de agentes" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(AGENT_META) as AgentKey[]).map((key) => {
          const meta = AGENT_META[key];
          const available =
            key === 'inventory' ? canInventory : canCommercial;
          if (!available) return null;
          const active = activeAgent === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveAgent(key)}
              aria-pressed={active}
              className={`flex min-h-[112px] flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors ${
                active
                  ? 'border-ai bg-ai-soft text-ai-text'
                  : 'border-slate-200 bg-surface text-text hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon name={meta.icon} size={18} className={active ? 'text-ai' : 'text-slate-500'} />
                <span className="text-sm font-semibold">{meta.title}</span>
              </div>
              <p className="text-xs leading-5 text-text-muted">{meta.description}</p>
            </button>
          );
        })}
      </section>

      {/* Workspace */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <SectionCard title="Configuración" description={`Agente seleccionado: ${AGENT_META[activeAgent].title}`}>
          {activeAgent === 'inventory' && (
            <form onSubmit={handleInvRun} className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Sucursal</span>
                <select
                  value={invBranchId ?? ''}
                  onChange={(e) => setInvBranchId(e.target.value ? Number(e.target.value) : undefined)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Todas</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Categoría</span>
                <select
                  value={invCategoryId ?? ''}
                  onChange={(e) => setInvCategoryId(e.target.value ? Number(e.target.value) : undefined)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Todas</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                disabled={invLoading}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
              >
                {invLoading ? 'Ejecutando…' : 'Ejecutar agente'}
              </button>
            </form>
          )}

          {activeAgent === 'commercial' && (
            <form onSubmit={handleComRun} className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Sucursal</span>
                <select
                  value={comBranchId ?? ''}
                  onChange={(e) => setComBranchId(e.target.value ? Number(e.target.value) : undefined)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Todas</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Periodo</span>
                <input
                  type="text"
                  value={comPeriodo}
                  onChange={(e) => setComPeriodo(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <button
                type="submit"
                disabled={comLoading}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
              >
                {comLoading ? 'Ejecutando…' : 'Ejecutar agente'}
              </button>
            </form>
          )}

          {activeAgent === 'consolidated' && (
            <form onSubmit={handleConRun} className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Sucursal</span>
                <select
                  value={conBranchId ?? ''}
                  onChange={(e) => setConBranchId(e.target.value ? Number(e.target.value) : undefined)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Todas</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Categoría</span>
                <select
                  value={conCategoryId ?? ''}
                  onChange={(e) => setConCategoryId(e.target.value ? Number(e.target.value) : undefined)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Todas</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-text">Periodo</span>
                <input
                  type="text"
                  value={conPeriodo}
                  onChange={(e) => setConPeriodo(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <button
                type="submit"
                disabled={conLoading}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
              >
                {conLoading ? 'Ejecutando…' : 'Ejecutar consolidado'}
              </button>
            </form>
          )}
        </SectionCard>

        <SectionCard title="Resultado" description="Salida estructurada del agente seleccionado.">
          {activeAgent === 'inventory' && (
            <>
              {invLoading && <div className="flex justify-center py-8"><Spinner label="Ejecutando agente…" /></div>}
              {invError && <ErrorState message={invError} onRetry={() => void handleInvRun({ preventDefault() {} } as React.FormEvent)} />}
              {!invLoading && !invError && !invView && <EmptyState title="Sin resultado" description="Ejecuta el agente para ver el análisis." />}
              {invView && <AgentResult view={invView} />}
            </>
          )}
          {activeAgent === 'commercial' && (
            <>
              {comLoading && <div className="flex justify-center py-8"><Spinner label="Ejecutando agente…" /></div>}
              {comError && <ErrorState message={comError} onRetry={() => void handleComRun({ preventDefault() {} } as React.FormEvent)} />}
              {!comLoading && !comError && !comView && <EmptyState title="Sin resultado" description="Ejecuta el agente para ver el análisis." />}
              {comView && <AgentResult view={comView} />}
            </>
          )}
          {activeAgent === 'consolidated' && (
            <>
              {conLoading && <div className="flex justify-center py-8"><Spinner label="Ejecutando consolidado…" /></div>}
              {conError && <ErrorState message={conError} onRetry={() => void handleConRun({ preventDefault() {} } as React.FormEvent)} />}
              {!conLoading && !conError && !conView && <EmptyState title="Sin resultado" description="Ejecuta el consolidado para ver la recomendación." />}
              {conView && (
                <div className="space-y-4">
                  {/* stepper */}
                  <ol className="flex flex-wrap gap-2" aria-label="Flujo del consolidado">
                    {CONSOLIDATED_STEPS.map((step, index) => {
                      const done = conStep > index || (index === 4 && approveMsg?.includes('creada'));
                      const current = conStep === index;
                      return (
                        <li key={step} className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                              done
                                ? 'bg-success-soft text-success-text'
                                : current
                                  ? 'bg-ai-soft text-ai-text'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {index + 1}
                          </span>
                          <span className={`text-xs font-medium ${current ? 'text-text' : 'text-text-muted'}`}>{step}</span>
                          {index < CONSOLIDATED_STEPS.length - 1 && <Icon name="chevron-right" size={14} className="text-slate-400" />}
                        </li>
                      );
                    })}
                  </ol>

                  <AgentResult view={conView} />

                  {conView.recommendation && (
                    <div className="rounded-2xl border border-ai/30 bg-ai-soft p-5">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ai text-white">
                          <Icon name="sparkles" size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold uppercase tracking-wide text-ai-text">Recomendación destacada</p>
                          <h3 className="mt-1 text-base font-semibold text-text">
                            {conView.recommendation.title ?? 'Aprobar compra recomendada'}
                          </h3>
                          <p className="mt-1 text-sm leading-6 text-text-muted">
                            Estado: {conView.recommendation.status ?? 'PENDING'}
                            {conView.recommendation.impact ? ` · Impacto: ${conView.recommendation.impact}` : ''}
                          </p>
                          {conView.recommendation.detail !== undefined && (
                            <JsonBlock value={conView.recommendation.detail} summary="Ver detalle técnico" />
                          )}
                        </div>
                      </div>
                      {canApprove && conResult?.recommendation.status === 'PENDING' && conResult?.runId && (
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => { setConStep(3); setConfirmOpen(true); }}
                            disabled={approving}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-success px-4 text-sm font-semibold text-white hover:bg-success/90 disabled:opacity-60"
                          >
                            {approving ? 'Aprobando…' : 'Aprobar y crear orden'}
                          </button>
                          {approveMsg && <span className="text-sm text-text">{approveMsg}</span>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </SectionCard>
      </div>

      {/* Chatbot shortcut */}
      <SectionCard title="Asistente conversacional" description="Acceso breve al chatbot sin duplicar la experiencia.">
        <form onSubmit={handleChat} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={chatQuestion}
            onChange={(e) => setChatQuestion(e.target.value)}
            placeholder="Pregunta rápida al asistente…"
            className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          <button
            type="submit"
            disabled={chatLoading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {chatLoading ? 'Consultando…' : 'Enviar'}
          </button>
        </form>
        {chatError && <p className="mt-3 text-sm text-danger-text">{chatError}</p>}
        {chatResult && (
          <div className="mt-3 rounded-xl bg-surface-muted p-3 text-sm text-text">
            <p className="whitespace-pre-wrap">{chatResult.response}</p>
            <p className="mt-2 text-xs text-text-muted">
              {chatResult.status} · {chatResult.degraded ? 'Degradado' : 'Completo'} · {chatResult.toolsInvoked.join(', ') || 'sin herramientas'}
            </p>
          </div>
        )}
      </SectionCard>

      {/* Flow diagram */}
      <AgentFlowDiagram />

      {/* History */}
      {canApprove && (
        <SectionCard title="Historial de ejecuciones" description="Badges semánticos, fecha relativa y detalle expandible.">
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="mb-1.5 block font-medium text-text">Tipo</span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="">Todos</option>
                {runTypes.map((type) => (
                  <option key={type} value={type}>{agentTypeLabel(type)}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1.5 block font-medium text-text">Estado</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="">Todos</option>
                {Array.from(new Set(runs.map((r) => r.status))).map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1.5 block font-medium text-text">Aprobación</span>
              <select
                value={approvedFilter}
                onChange={(e) => setApprovedFilter(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="">Todas</option>
                <option value="yes">Aprobadas</option>
                <option value="no">Pendientes</option>
              </select>
            </label>
          </div>

          {runsLoading && <div className="flex justify-center py-8"><Spinner label="Cargando historial…" /></div>}
          {runsError && <ErrorState message={runsError} onRetry={() => void loadRuns()} />}
          {!runsLoading && !runsError && filteredRuns.length === 0 && (
            <EmptyState title="Sin ejecuciones" description="No hay ejecuciones para los filtros aplicados." />
          )}
          {!runsLoading && !runsError && filteredRuns.length > 0 && (
            <ul className="space-y-3">
              {filteredRuns.map((run) => (
                <li key={run.id} className="rounded-2xl border border-slate-200 bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-text">#{run.id}</span>
                    <Badge tone="ai">{agentTypeLabel(run.agentType)}</Badge>
                    <StatusBadge tone={agentStatusTone(run.status)}>{run.status}</StatusBadge>
                    <Badge tone={run.approved ? 'success' : 'warning'} dot={false}>
                      {run.approved ? 'Aprobada' : 'Pendiente'}
                    </Badge>
                    <span className="text-xs text-text-muted">{formatRelativeTime(run.createdAt)}</span>
                  </div>
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRun(expandedRun === run.id ? null : run.id)}
                      className="inline-flex min-h-9 items-center text-sm font-medium text-primary hover:underline"
                    >
                      {expandedRun === run.id ? 'Ocultar detalle' : 'Ver detalle'}
                    </button>
                    {expandedRun === run.id && (
                      <JsonBlock value={run.output ?? run.dataUsed ?? run.parameters} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      <Modal open={confirmOpen} title="Confirmar aprobación" onClose={() => setConfirmOpen(false)}>
        <p className="text-sm leading-6 text-text">
          Se creará una orden de compra con la recomendación del consolidado. ¿Deseas continuar?
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmOpen(false)}
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleApprove()}
            disabled={approving}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-success px-4 text-sm font-semibold text-white hover:bg-success/90 disabled:opacity-60"
          >
            {approving ? 'Aprobando…' : 'Confirmar'}
          </button>
        </div>
      </Modal>
    </div>
  );
}

function AgentResult({ view }: { view: ReturnType<typeof normalizeAgentResult> }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-text">Resumen</h3>
        <p className="mt-1 text-sm leading-6 text-text-muted">{view.summary}</p>
      </div>

      {view.metrics.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-text">Métricas</h3>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            {view.metrics.map((metric) => (
              <div key={metric.label} className="rounded-xl bg-surface-muted px-3 py-2">
                <dt className="text-xs text-text-muted">{metric.label}</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-text">{metric.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {view.findings.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-text">Hallazgos</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-text-muted">
            {view.findings.map((finding, index) => (
              <li key={index}>{finding}</li>
            ))}
          </ul>
        </div>
      )}

      {view.sources.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-text">Fuentes consultadas</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {view.sources.map((source) => (
              <Badge key={source} tone="neutral" dot={false}>{source}</Badge>
            ))}
          </div>
        </div>
      )}

      <JsonBlock value={view.raw} />
    </div>
  );
}