const tones: Record<string, string> = {
  normal: 'bg-emerald-100 text-emerald-800',
  bajo: 'bg-amber-100 text-amber-800',
  agotado: 'bg-red-100 text-red-800',
  active: 'bg-sky-100 text-sky-800',
  inactive: 'bg-stone-200 text-stone-700',
};

export function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone] ?? 'bg-stone-100 text-stone-700'}`}>
      {children}
    </span>
  );
}
