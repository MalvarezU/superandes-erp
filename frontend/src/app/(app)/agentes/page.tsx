/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { ApiError } from '@/lib/api/errors';
import { listBranches } from '@/lib/api/branches';
import { listCategories } from '@/lib/api/categories';
import { chat, runInventoryAgent, runCommercialAgent, runConsolidatedAgent, approveAgentRun, listAgentRuns } from '@/lib/api/ai';
import type { AgentRun, Branch, ChatResult, ConsolidatedResult } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';



export default function AgentesPage() {
  const { user } = useAuth();
  const canInventory = user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'BUYER';
  const canCommercial = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canApprove = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);

  // chatbot
  const [question, setQuestion] = useState('');
  const [chatResult, setChatResult] = useState<ChatResult | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // inventory agent
  const [invBranchId, setInvBranchId] = useState<number | undefined>(undefined);
  const [invCategoryId, setInvCategoryId] = useState<number | undefined>(undefined);
  const [invResult, setInvResult] = useState<unknown>(null);
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState<string | null>(null);

  // commercial agent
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
  const [approving, setApproving] = useState(false);
  const [approveMsg, setApproveMsg] = useState<string | null>(null);

  // runs
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(false);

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
      .catch(() => {});
  }, [user?.branchId]);

  const loadRuns = useCallback(async () => {
    if (!canApprove) return;
    setRunsLoading(true);
    try {
      const res = await listAgentRuns(20);
      setRuns(res);
    } catch {
      // non-blocking
    } finally {
      setRunsLoading(false);
    }
  }, [canApprove]);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  async function handleChat(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setChatLoading(true);
    setChatError(null);
    setChatResult(null);
    try {
      const res = await chat(question.trim());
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
    try {
      const res = await runConsolidatedAgent({ branchId: conBranchId, categoryId: conCategoryId, periodo: conPeriodo });
      setConResult(res);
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
      await loadRuns();
    } catch (err) {
      setApproveMsg(err instanceof ApiError ? err.message : 'No se pudo aprobar');
    } finally {
      setApproving(false);
    }
  }

  const invData = (invResult as { data?: unknown })?.data;
  const invOutput = (invResult as { output?: unknown })?.output;
  const invDegraded = (invResult as { degraded?: boolean })?.degraded;

  const comData = (comResult as { data?: unknown })?.data;
  const comOutput = (comResult as { output?: unknown })?.output;
  const comDegraded = (comResult as { degraded?: boolean })?.degraded;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-stone-900">Agentes</h1>

      {/* Chatbot */}
      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="text-base font-semibold text-stone-900">Chatbot</h2>
        <form onSubmit={handleChat} className="mt-3 flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Pregunta sobre el ERP…"
            className="flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
          <button
            type="submit"
            disabled={chatLoading}
            className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
          >
            {chatLoading ? 'Consultando…' : 'Enviar'}
          </button>
        </form>
        {chatError && <p className="mt-3 text-sm text-red-600">{chatError}</p>}
        {chatResult && (
          <div className="mt-3 space-y-2">
            <div className="rounded-md bg-stone-50 p-3 text-sm text-stone-800 whitespace-pre-wrap">
              {chatResult.response}
            </div>
            <p className="text-xs text-stone-500">
              Estado: {chatResult.status} · Degradado: {chatResult.degraded ? 'sí' : 'no'} · Herramientas:{' '}
              {chatResult.toolsInvoked.length ? chatResult.toolsInvoked.join(', ') : 'ninguna'}
            </p>
          </div>
        )}
      </section>

      {/* Inventory agent */}
      {canInventory && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="text-base font-semibold text-stone-900">Agente de inventario</h2>
          <form onSubmit={handleInvRun} className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600">Sucursal</label>
              <select
                value={invBranchId ?? ''}
                onChange={(e) => setInvBranchId(e.target.value ? Number(e.target.value) : undefined)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Todas</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600">Categoría</label>
              <select
                value={invCategoryId ?? ''}
                onChange={(e) => setInvCategoryId(e.target.value ? Number(e.target.value) : undefined)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Todas</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={invLoading}
              className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
            >
              {invLoading ? 'Ejecutando…' : 'Ejecutar'}
            </button>
          </form>
          {invError && <p className="mt-3 text-sm text-red-600">{invError}</p>}
          {invLoading && <Spinner />}
          {!!invResult && !invLoading && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-stone-500">
                Degradado: {invDegraded ? 'sí' : 'no'} · Modelo: {(invResult as { model?: string })?.model ?? ''}
              </p>
              {invOutput ? (
                <pre className="overflow-x-auto rounded-md bg-stone-50 p-3 text-xs text-stone-800">
                  {JSON.stringify(invOutput, null, 2)}
                </pre>
              ) : (
                <pre className="overflow-x-auto rounded-md bg-stone-50 p-3 text-xs text-stone-800">
                  {JSON.stringify(invData, null, 2)}
                </pre>
              )}
            </div>
          )}
        </section>
      )}

      {/* Commercial agent */}
      {canCommercial && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="text-base font-semibold text-stone-900">Agente comercial</h2>
          <form onSubmit={handleComRun} className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600">Sucursal</label>
              <select
                value={comBranchId ?? ''}
                onChange={(e) => setComBranchId(e.target.value ? Number(e.target.value) : undefined)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Todas</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600">Periodo</label>
              <input
                type="text"
                value={comPeriodo}
                onChange={(e) => setComPeriodo(e.target.value)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>
            <button
              type="submit"
              disabled={comLoading}
              className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
            >
              {comLoading ? 'Ejecutando…' : 'Ejecutar'}
            </button>
          </form>
          {comError && <p className="mt-3 text-sm text-red-600">{comError}</p>}
          {comLoading && <Spinner />}
          {!!comResult && !comLoading && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-stone-500">
                Degradado: {comDegraded ? 'sí' : 'no'} · Modelo: {(comResult as { model?: string })?.model ?? ''}
              </p>
              {comOutput ? (
                <pre className="overflow-x-auto rounded-md bg-stone-50 p-3 text-xs text-stone-800">
                  {JSON.stringify(comOutput, null, 2)}
                </pre>
              ) : (
                <pre className="overflow-x-auto rounded-md bg-stone-50 p-3 text-xs text-stone-800">
                  {JSON.stringify(comData, null, 2)}
                </pre>
              )}
            </div>
          )}
        </section>
      )}

      {/* Consolidated */}
      {canCommercial && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="text-base font-semibold text-stone-900">Análisis consolidado</h2>
          <form onSubmit={handleConRun} className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600">Sucursal</label>
              <select
                value={conBranchId ?? ''}
                onChange={(e) => setConBranchId(e.target.value ? Number(e.target.value) : undefined)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Todas</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600">Categoría</label>
              <select
                value={conCategoryId ?? ''}
                onChange={(e) => setConCategoryId(e.target.value ? Number(e.target.value) : undefined)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                <option value="">Todas</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600">Periodo</label>
              <input
                type="text"
                value={conPeriodo}
                onChange={(e) => setConPeriodo(e.target.value)}
                className="mt-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>
            <button
              type="submit"
              disabled={conLoading}
              className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
            >
              {conLoading ? 'Ejecutando…' : 'Ejecutar'}
            </button>
          </form>
          {conError && <p className="mt-3 text-sm text-red-600">{conError}</p>}
          {conLoading && <Spinner />}
          {conResult && !conLoading && (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-stone-500">
                Degradado: {conResult.degraded ? 'sí' : 'no'} · Modelo: {conResult.model} · Run ID:{' '}
                {conResult.runId ?? '—'}
              </p>
              <div className="grid gap-3 lg:grid-cols-2">
                <div>
                  <h3 className="text-sm font-medium text-stone-700">Inventario</h3>
                  <pre className="mt-1 overflow-x-auto rounded-md bg-stone-50 p-3 text-xs text-stone-800">
                    {JSON.stringify(conResult.inventory, null, 2)}
                  </pre>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-stone-700">Comercial</h3>
                  <pre className="mt-1 overflow-x-auto rounded-md bg-stone-50 p-3 text-xs text-stone-800">
                    {JSON.stringify(conResult.commercial, null, 2)}
                  </pre>
                </div>
              </div>
              <div className="rounded-md border border-stone-200 bg-stone-50 p-3">
                <h3 className="text-sm font-medium text-stone-700">Recomendación</h3>
                <p className="mt-1 text-sm text-stone-800">
                  Estado: {conResult.recommendation.status}
                </p>
                {conResult.recommendation.draft && (
                  <pre className="mt-2 overflow-x-auto rounded-md bg-white p-3 text-xs text-stone-800">
                    {JSON.stringify(conResult.recommendation.draft, null, 2)}
                  </pre>
                )}
                {canApprove && conResult.recommendation.status === 'PENDING' && conResult.runId && (
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleApprove}
                      disabled={approving}
                      className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {approving ? 'Aprobando…' : 'Aprobar y crear orden'}
                    </button>
                    {approveMsg && <span className="text-sm text-stone-700">{approveMsg}</span>}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Runs */}
      {canApprove && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="text-base font-semibold text-stone-900">Ejecuciones recientes</h2>
          {runsLoading && <Spinner />}
          {!runsLoading && runs.length === 0 && (
            <EmptyState title="Sin ejecuciones" description="No hay ejecuciones registradas." />
          )}
          {!runsLoading && runs.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-stone-50 text-left text-xs font-medium uppercase tracking-wide text-stone-500">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Aprobada</th>
                    <th className="px-4 py-3">Creada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {runs.map((r) => (
                    <tr key={r.id} className="hover:bg-stone-50">
                      <td className="px-4 py-3 font-mono text-xs text-stone-700">{r.id}</td>
                      <td className="px-4 py-3 text-stone-900">{r.agentType}</td>
                      <td className="px-4 py-3 text-stone-600">{r.status}</td>
                      <td className="px-4 py-3 text-stone-600">{r.approved ? 'Sí' : 'No'}</td>
                      <td className="px-4 py-3 text-stone-600">
                        {new Date(r.createdAt).toLocaleString('es-CO')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}