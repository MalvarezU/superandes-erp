'use client';

import { useState } from 'react';
import { ApiError } from '@/lib/api/errors';
import { chat } from '@/lib/api/ai';
import type { ChatResult } from '@/lib/types/api';
import { Spinner } from '@/components/ui/Spinner';

export default function ChatbotPage() {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<ChatResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await chat(question.trim());
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo consultar el chatbot');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-stone-900">Chatbot</h1>
      <form onSubmit={handle} className="flex gap-2 rounded-lg border border-stone-200 bg-white p-4">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Pregunta sobre el ERP…"
          className="flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-sky-700 px-3 py-2 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-60"
        >
          {loading ? 'Consultando…' : 'Enviar'}
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && <Spinner />}
      {result && !loading && (
        <div className="space-y-2 rounded-lg border border-stone-200 bg-white p-4">
          <div className="whitespace-pre-wrap text-sm text-stone-800">{result.response}</div>
          <p className="text-xs text-stone-500">
            Estado: {result.status} · Degradado: {result.degraded ? 'sí' : 'no'} · Herramientas:{' '}
            {result.toolsInvoked.length ? result.toolsInvoked.join(', ') : 'ninguna'}
          </p>
        </div>
      )}
    </div>
  );
}