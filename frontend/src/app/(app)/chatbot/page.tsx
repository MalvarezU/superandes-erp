'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/lib/api/errors';
import { chat } from '@/lib/api/ai';
import { listBranches } from '@/lib/api/branches';
import { useAuth } from '@/lib/auth/auth-context';
import type { Branch, ChatResult } from '@/lib/types/api';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  result?: ChatResult;
  createdAt: string;
}

interface ChatError {
  message: string;
  question: string;
}

const SUGGESTED_QUESTIONS = [
  '¿Cuál es el estado del inventario?',
  '¿Cómo van las ventas de este mes?',
  '¿Qué pedidos de compra están atrasados?',
  '¿Qué productos tienen baja rotación?',
];

const STATUS_LABELS: Record<ChatResult['status'], string> = {
  COMPLETED: 'Completada',
  FAILED: 'Fallida',
  INSUFFICIENT_DATA: 'Datos insuficientes',
};

function statusTone(result: ChatResult): string {
  if (result.degraded) return 'warning';
  if (result.status === 'FAILED') return 'danger';
  if (result.status === 'INSUFFICIENT_DATA') return 'warning';
  return 'success';
}

function periodLabel(question: string): string {
  const normalized = question.toLocaleLowerCase('es');
  if (normalized.includes('hoy')) return 'Hoy';
  if (normalized.includes('ayer')) return 'Ayer';
  if (normalized.includes('30 días') || normalized.includes('30 dias')) return 'Últimos 30 días';
  if (normalized.includes('semana')) return 'Esta semana';
  if (normalized.includes('mes pasado')) return 'Mes pasado';
  if (normalized.includes('mes')) return 'Este mes';
  if (normalized.includes('trimestre')) return 'Trimestre';
  if (normalized.includes('año') || normalized.includes('ano')) return 'Este año';
  return 'Definida en la pregunta';
}

function toolLabel(tool: string): string {
  return tool
    .replace(/[_.-]+/g, ' ')
    .replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase('es'));
}

interface ContextPanelProps {
  latestResult: ChatResult | null;
  latestQuestion: string;
  branchLabel: string;
  messageCount: number;
}

function ContextPanel({ latestResult, latestQuestion, branchLabel, messageCount }: ContextPanelProps) {
  return (
    <SectionCard
      title="Contexto de la consulta"
      description="Describe la última interacción de esta sesión."
      className="bg-surface-muted"
    >
      <div className="space-y-5">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-text">
            <Icon name="sparkles" size={17} className="text-ai" />
            Herramientas
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {latestResult?.toolsInvoked.length ? (
              latestResult.toolsInvoked.map((tool) => (
                <Badge key={tool} tone="ai" dot={false} className="max-w-full">
                  <span className="break-words [overflow-wrap:anywhere]" title={toolLabel(tool)}>{toolLabel(tool)}</span>
                </Badge>
              ))
            ) : (
              <Badge tone="neutral" dot={false}>Detección automática</Badge>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-text">
            <Icon name="calendar" size={17} className="text-slate-500" />
            Periodo
          </div>
          <div className="mt-2.5">
            <Badge tone="neutral" dot={false}>{latestQuestion ? periodLabel(latestQuestion) : 'Sin consulta aún'}</Badge>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-text">
            <Icon name="building" size={17} className="text-slate-500" />
            Sucursal
          </div>
          <div className="mt-2.5">
            <Badge tone="neutral" dot={false} title={branchLabel}><span className="break-words [overflow-wrap:anywhere]">{branchLabel}</span></Badge>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-text">
            <Icon name="activity" size={17} className="text-slate-500" />
            Estado
          </div>
          <div className="mt-2.5">
            <StatusBadge tone={latestResult ? statusTone(latestResult) : 'neutral'}>
              {latestResult ? STATUS_LABELS[latestResult.status] : 'En espera'}
            </StatusBadge>
          </div>
        </div>

        {latestResult ? (
          <dl className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4">
            <div>
              <dt className="text-xs text-text-muted">Latencia</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-text">
                {latestResult.latencyMs.toLocaleString('es-CO')} ms
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-muted">Tokens</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-text">
                {latestResult.totalTokens.toLocaleString('es-CO')}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-text-muted">Modelo</dt>
              <dd className="mt-1 break-words text-sm font-medium text-text">{latestResult.model ?? 'No informado'}</dd>
            </div>
          </dl>
        ) : null}

        {latestResult?.degraded ? (
          <div role="status" className="rounded-xl border border-amber-200 bg-warning-soft p-3 text-sm leading-5 text-warning-text">
            <p className="font-semibold">Respuesta en modo degradado</p>
            <p className="mt-1">El asistente respondió con capacidades limitadas. Verifica la información antes de actuar.</p>
          </div>
        ) : null}

        {latestResult?.status === 'INSUFFICIENT_DATA' ? (
          <div role="status" className="rounded-xl border border-amber-200 bg-warning-soft p-3 text-sm leading-5 text-warning-text">
            No hay datos suficientes para responder con precisión. Prueba con otro periodo o una consulta más específica.
          </div>
        ) : null}

        <div className="border-t border-slate-200 pt-4 text-xs leading-5 text-text-muted">
          {messageCount} {messageCount === 1 ? 'mensaje en la sesión' : 'mensajes en la sesión'}. El historial se conserva mientras esta página permanezca abierta.
        </div>
      </div>
    </SectionCard>
  );
}

export default function ChatbotPage() {
  const { user } = useAuth();
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [latestResult, setLatestResult] = useState<ChatResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const messageId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    listBranches()
      .then((items) => {
        if (!cancelled) setBranches(items);
      })
      .catch(() => {
        if (!cancelled) setBranches([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, loading]);

  const latestQuestion = useMemo(
    () => [...messages].reverse().find((message) => message.role === 'user')?.content ?? '',
    [messages],
  );

  const branchLabel = useMemo(() => {
    if (user?.branchId != null) {
      return branches.find((branch) => branch.id === user.branchId)?.name ?? `Sucursal #${user.branchId}`;
    }
    if (user?.role === 'ADMIN' || user?.role === 'MANAGER') return 'Todas las sucursales';
    if (user?.role === 'CASHIER' || user?.role === 'BUYER') return 'Sin sucursal asignada';
    return 'No disponible';
  }, [branches, user]);

  const assistantState = error
    ? { label: 'IA con error', tone: 'danger' }
    : loading
      ? { label: 'IA consultando', tone: 'ai' }
      : latestResult?.degraded
        ? { label: 'Modo degradado', tone: 'warning' }
        : latestResult?.status === 'FAILED'
          ? { label: 'Respuesta fallida', tone: 'danger' }
          : latestResult?.status === 'INSUFFICIENT_DATA'
            ? { label: 'Datos insuficientes', tone: 'warning' }
            : latestResult
              ? { label: 'Respuesta completada', tone: 'success' }
              : { label: 'Lista para consultar', tone: 'ai' };

  async function ask(rawQuestion: string, appendUser = true) {
    const trimmed = rawQuestion.trim();
    if (!trimmed || loading) return;

    setError(null);
    setQuestion('');
    if (appendUser) {
      setMessages((current) => [
        ...current,
        {
          id: `message-${messageId.current++}`,
          role: 'user',
          content: trimmed,
          createdAt: new Date().toISOString(),
        },
      ]);
    }
    setLoading(true);

    try {
      const result = await chat(trimmed);
      setLatestResult(result);
      setMessages((current) => [
        ...current,
        {
          id: `message-${messageId.current++}`,
          role: 'assistant',
          content: result.response || 'La consulta no produjo una respuesta.',
          result,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : 'No se pudo consultar el asistente. Inténtalo de nuevo.',
        question: trimmed,
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  function resetConversation() {
    setMessages([]);
    setLatestResult(null);
    setError(null);
    setQuestion('');
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Asistente SuperAndes"
        description="Consulta ventas, inventario y compras en lenguaje natural. El asistente utiliza los datos disponibles en el ERP."
      />

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section
          aria-label="Conversación con el asistente"
          className="flex min-h-[640px] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-surface xl:h-[calc(100dvh-12rem)] xl:min-h-[620px] xl:max-h-[840px]"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ai-soft text-ai">
                <Icon name="bot" size={21} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-text">Conversación</h2>
                <p className="text-xs text-text-muted">Sesión actual: {messages.length} {messages.length === 1 ? 'mensaje' : 'mensajes'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge tone={assistantState.tone}>{assistantState.label}</StatusBadge>
              <button
                type="button"
                onClick={resetConversation}
                disabled={loading || messages.length === 0}
                aria-label="Limpiar conversación"
                title="Limpiar conversación"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-text disabled:opacity-40"
              >
                <Icon name="refresh" size={18} />
              </button>
            </div>
          </div>

          <div className="chat-scroll min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6" aria-busy={loading}>
            {messages.length === 0 && !loading ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ai-soft text-ai">
                  <Icon name="sparkles" size={27} />
                </div>
                <h3 className="mt-5 text-xl font-semibold tracking-tight text-text">¿Qué necesitas consultar?</h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-text-muted">
                  Pregunta por el negocio en tus propias palabras. Revisaré los datos del ERP y te mostraré las herramientas utilizadas.
                </p>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  {SUGGESTED_QUESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void ask(suggestion)}
                      className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-surface px-4 py-3 text-left text-sm font-medium leading-5 text-slate-700 transition-colors hover:border-indigo-200 hover:bg-ai-soft hover:text-ai-text"
                    >
                      <span>{suggestion}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <ol aria-label="Historial de mensajes de la sesión" aria-live="polite" aria-relevant="additions" className="space-y-5">
              {messages.map((message) => (
                <li key={message.id} className={`flex items-start gap-3 ${message.role === 'user' ? 'justify-end' : ''}`}>
                  {message.role === 'assistant' ? (
                    <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ai-soft text-ai">
                      <Icon name="sparkles" size={18} />
                    </div>
                  ) : null}
                  <div className={`min-w-0 ${message.role === 'user' ? 'max-w-[88%] sm:max-w-[78%]' : 'flex-1'}`}>
                    <div
                      className={
                        message.role === 'user'
                          ? 'rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm leading-6 text-white shadow-sm'
                          : 'rounded-2xl rounded-tl-md border border-slate-200 bg-surface-muted px-4 py-3.5 text-sm leading-6 text-text'
                      }
                    >
                      <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.content}</p>
                    </div>
                    <div className={`mt-2 flex flex-wrap items-center gap-2 ${message.role === 'user' ? 'justify-end' : ''}`}>
                      <span className="text-xs text-text-muted">
                        {message.role === 'user' ? 'Tú' : 'Asistente IA'}
                      </span>
                      {message.result ? (
                        <>
                          <StatusBadge tone={statusTone(message.result)} className="px-2 py-0.5 text-xs">
                            {STATUS_LABELS[message.result.status]}
                          </StatusBadge>
                          {message.result.degraded ? <Badge tone="warning" dot={false}>Modo degradado</Badge> : null}
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            {loading ? (
              <div className="mt-5 flex items-center gap-3" role="status" aria-label="El asistente está escribiendo">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ai-soft text-ai">
                  <Icon name="sparkles" size={18} />
                </div>
                <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-surface-muted px-4 py-3.5">
                  <span className="sr-only">El asistente está escribiendo</span>
                  <div className="flex gap-1.5" aria-hidden="true">
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ai" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ai" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ai" />
                  </div>
                </div>
              </div>
            ) : null}

            {error ? (
              <div id="chat-error" role="alert" className="mt-5 rounded-2xl border border-red-200 bg-danger-soft p-4">
                <div className="flex items-start gap-3">
                  <Icon name="alert" size={19} className="mt-0.5 shrink-0 text-danger-text" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-danger-text">No se pudo completar la consulta</p>
                    <p className="mt-1 break-words text-sm leading-6 text-danger-text">{error.message}</p>
                    <button
                      type="button"
                      onClick={() => void ask(error.question, false)}
                      className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-lg border border-red-300 bg-surface px-3 text-sm font-medium text-danger-text transition-colors hover:bg-red-100"
                    >
                      <Icon name="refresh" size={16} />
                      Reintentar consulta
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <form onSubmit={handleSubmit} className="shrink-0 border-t border-slate-200 bg-surface px-4 py-4 sm:px-5" aria-busy={loading}>
            <label htmlFor="chat-question" className="sr-only">Escribe tu consulta</label>
            <div className="rounded-2xl border border-slate-300 bg-surface p-2 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
              <textarea
                id="chat-question"
                name="question"
                value={question}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'chat-composer-hint chat-error' : 'chat-composer-hint'}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void ask(question);
                  }
                }}
                rows={2}
                placeholder="Pregunta sobre el ERP…"
                className="block max-h-40 min-h-14 w-full resize-none bg-transparent px-2 py-1.5 text-base leading-6 text-text outline-none placeholder:text-slate-500"
              />
              <div className="flex items-end justify-between gap-3 px-1 pb-0.5 pt-1">
                <p id="chat-composer-hint" className="pb-2 text-xs leading-4 text-text-muted">
                  Enter para enviar. Shift+Enter para una nueva línea.
                </p>
                <button
                  type="submit"
                  disabled={loading || !question.trim()}
                  aria-label="Enviar consulta"
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:bg-slate-300"
                >
                  <Icon name="send" size={17} />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </div>
            </div>
          </form>
        </section>

        <aside className="hidden min-w-0 xl:block" aria-label="Contexto del asistente">
          <ContextPanel
            latestResult={latestResult}
            latestQuestion={latestQuestion}
            branchLabel={branchLabel}
            messageCount={messages.length}
          />
        </aside>
      </div>

      <details className="group xl:hidden">
        <summary className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-surface px-5 text-sm font-semibold text-text [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Icon name="panel-right" size={18} className="text-ai" />
            Ver contexto de la consulta
          </span>
          <Icon name="chevron-right" size={18} className="text-slate-500 transition-transform group-open:rotate-90" />
        </summary>
        <div className="mt-3">
          <ContextPanel
            latestResult={latestResult}
            latestQuestion={latestQuestion}
            branchLabel={branchLabel}
            messageCount={messages.length}
          />
        </div>
      </details>
    </div>
  );
}
