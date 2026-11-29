'use client';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold text-stone-900">Algo salió mal</h1>
      <p className="max-w-md text-sm text-stone-500">{error.message}</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800"
      >
        Reintentar
      </button>
    </div>
  );
}
