/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/lib/api/errors';
import { createBranch, deactivateBranch, listBranches, updateBranch } from '@/lib/api/branches';
import type { Branch, BranchFormValues } from '@/lib/types/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { Spinner } from '@/components/ui/Spinner';
import { StatusBadge } from '@/components/ui/Badge';

const CONTROL_CLASS = 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15';
const EMPTY_FORM: BranchFormValues = { name: '', city: '' };

export default function BranchesPage() {
  const [items, setItems] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchFormValues>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState<Branch | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await listBranches());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar las sucursales.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.toLocaleLowerCase('es');
    return items.filter((item) => `${item.name} ${item.city}`.toLocaleLowerCase('es').includes(term));
  }, [items, search]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(item: Branch) {
    setEditing(item);
    setForm({ name: item.name, city: item.city });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { name: form.name.trim(), city: form.city.trim() };
    const errors: Record<string, string> = {};
    if (values.name.length < 2 || values.name.length > 120) errors.name = 'El nombre debe tener entre 2 y 120 caracteres.';
    if (values.city.length < 2 || values.city.length > 120) errors.city = 'La ciudad debe tener entre 2 y 120 caracteres.';
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      if (editing) await updateBranch(editing.id, values);
      else await createBranch(values);
      setModalOpen(false);
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.field === 'name') {
        setFieldErrors({ name: caught.message });
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'No se pudo guardar la sucursal.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate() {
    if (!deactivating) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deactivateBranch(deactivating.id);
      setDeactivating(null);
      await load();
    } catch (caught) {
      setDeleteError(caught instanceof ApiError ? caught.message : 'No se pudo desactivar la sucursal.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sucursales"
        description="Administra las sedes activas y su información operativa."
        actions={
          <button type="button" onClick={openCreate} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover">
            <Icon name="building" size={17} />
            Nueva sucursal
          </button>
        }
      />

      <SectionCard title="Sucursales activas" description={`${filtered.length} ${filtered.length === 1 ? 'sucursal disponible' : 'sucursales disponibles'}.`}>
        <form onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); }} className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="branch-search" className="text-sm font-medium text-text">Buscar sucursal</label>
            <input id="branch-search" name="q" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Nombre o ciudad" className={CONTROL_CLASS} />
          </div>
          <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Icon name="search" size={17} />
            Buscar
          </button>
        </form>

        {loading ? <Spinner label="Cargando sucursales…" /> : null}
        {!loading && error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
        {!loading && !error && filtered.length === 0 ? (
          <EmptyState
            title={search ? 'Sin coincidencias' : 'Sin sucursales'}
            description={search ? 'No hay sucursales activas que coincidan con la búsqueda.' : 'Crea la primera sucursal para comenzar.'}
            icon={<Icon name="building" size={21} />}
            action={search ? undefined : <button type="button" onClick={openCreate} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">Nueva sucursal</button>}
          />
        ) : null}
        {!loading && !error && filtered.length > 0 ? (
          <>
            <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
              <table className="w-full min-w-[640px] text-sm">
                <caption className="sr-only">Sucursales activas</caption>
                <thead className="bg-surface-muted text-left text-xs font-medium text-text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3">Nombre</th>
                    <th scope="col" className="px-4 py-3">Ciudad</th>
                    <th scope="col" className="px-4 py-3">Estado</th>
                    <th scope="col" className="px-5 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((item) => (
                    <tr key={item.id} className="transition-colors hover:bg-surface-muted">
                      <td className="max-w-sm break-words px-5 py-3 font-medium text-text">{item.name}</td>
                      <td className="max-w-40 break-words px-4 py-3 text-text-muted">{item.city}</td>
                      <td className="px-4 py-3"><StatusBadge tone="success">Activa</StatusBadge></td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => openEdit(item)} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-primary/30">Editar</button>
                          <button type="button" onClick={() => { setDeactivating(item); setDeleteError(null); }} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 px-3 text-sm font-medium text-danger-text hover:bg-danger-soft focus-visible:ring-2 focus-visible:ring-primary/30">Desactivar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 md:hidden">
              {filtered.map((item) => (
                <article key={item.id} className="rounded-2xl border border-slate-200 bg-surface p-4">
                  <p className="break-words font-medium text-text [overflow-wrap:anywhere]">{item.name}</p>
                  <p className="mt-1 text-sm text-text-muted">{item.city}</p>
                  <div className="mt-2"><StatusBadge tone="success">Activa</StatusBadge></div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => openEdit(item)} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-primary/30">Editar</button>
                    <button type="button" onClick={() => { setDeactivating(item); setDeleteError(null); }} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 px-3 text-sm font-medium text-danger-text hover:bg-danger-soft focus-visible:ring-2 focus-visible:ring-primary/30">Desactivar</button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : null}
      </SectionCard>

      <Modal open={modalOpen} title={editing ? 'Editar sucursal' : 'Nueva sucursal'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="branch-name" className="text-sm font-medium text-text">Nombre</label>
            <input id="branch-name" name="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? 'branch-name-error' : undefined} className={`${CONTROL_CLASS} ${fieldErrors.name ? 'border-danger' : ''}`} />
            {fieldErrors.name ? <p id="branch-name-error" className="mt-1.5 text-sm text-danger-text">{fieldErrors.name}</p> : null}
          </div>
          <div>
            <label htmlFor="branch-city" className="text-sm font-medium text-text">Ciudad</label>
            <input id="branch-city" name="city" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} maxLength={120} aria-invalid={Boolean(fieldErrors.city)} aria-describedby={fieldErrors.city ? 'branch-city-error' : undefined} className={`${CONTROL_CLASS} ${fieldErrors.city ? 'border-danger' : ''}`} />
            {fieldErrors.city ? <p id="branch-city-error" className="mt-1.5 text-sm text-danger-text">{fieldErrors.city}</p> : null}
          </div>
          {formError ? <div role="alert" className="rounded-xl border border-red-200 bg-danger-soft p-3 text-sm text-danger-text">{formError}</div> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setModalOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancelar</button>
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:bg-slate-300">{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deactivating)} title="Desactivar sucursal" onClose={() => setDeactivating(null)}>
        <p className="text-sm leading-6 text-text-muted">La sucursal <strong className="text-text">{deactivating?.name}</strong> dejará de estar disponible para nuevas asignaciones.</p>
        {deleteError ? <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-danger-soft p-3 text-sm text-danger-text">{deleteError}</div> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setDeactivating(null)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancelar</button>
          <button type="button" onClick={() => void handleDeactivate()} disabled={deleting} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:bg-slate-300">{deleting ? 'Desactivando…' : 'Confirmar desactivación'}</button>
        </div>
      </Modal>
    </div>
  );
}
