'use client';

import { useState } from 'react';

interface JsonBlockProps {
  value: unknown;
  summary?: string;
  defaultOpen?: boolean;
}

export function JsonBlock({ value, summary = 'Ver datos técnicos', defaultOpen = false }: JsonBlockProps) {
  const [copied, setCopied] = useState(false);
  const text = JSON.stringify(value, null, 2);

  async function handleCopy() {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <details open={defaultOpen}>
      <summary className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-text-muted outline-none focus-visible:ring-2 focus-visible:ring-primary/30">{summary}</summary>
      <div className="mt-2 space-y-2">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 bg-surface px-3 text-xs font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {copied ? 'Copiado' : 'Copiar JSON'}
        </button>
        <pre className="max-h-72 overflow-auto rounded-xl bg-surface-muted p-3 text-xs text-text focus:outline-none" tabIndex={0}>
          {text}
        </pre>
      </div>
    </details>
  );
}