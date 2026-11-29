export function ComingSoon({ title }: { title: string }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-stone-900">{title}</h1>
      <div className="rounded-lg border border-dashed border-stone-300 bg-white p-8 text-center">
        <p className="text-sm text-stone-500">Esta sección estará disponible en una próxima fase.</p>
      </div>
    </div>
  );
}
