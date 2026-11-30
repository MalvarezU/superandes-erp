/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api/errors';
import { createUser, deactivateUser, listUsers, updateUser } from '@/lib/api/users';
import { listBranches } from '@/lib/api/branches';
import { useAuth } from '@/lib/auth/auth-context';
import { ROLE_LABELS } from '@/lib/auth/roles';
import type { Branch, CreateUserValues, UpdateUserValues, UserFilters, UserRecord, UserRole } from '@/lib/types/api';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { Spinner } from '@/components/ui/Spinner';

const PAGE_SIZE = 20;
const CONTROL_CLASS = 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-surface px-3 text-base text-text outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15';

interface UserFormState {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  branchId: number | null;
}

const EMPTY_FORM: UserFormState = { name: '', email: '', password: '', role: 'CASHIER', branchId: null };

export default function UsersPage() {
  const { user: currentUser, updateCurrentUser } = useAuth();
  const [items, setItems] = useState<UserRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchesError, setBranchesError] = useState<string | null>(null);
  const [branchesReload, setBranchesReload] = useState(0);
  const requestSequence = useRef(0);
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState<UserRole | undefined>();
  const [branchId, setBranchId] = useState<number | undefined>();
  const [isActive, setIsActive] = useState<boolean | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState<UserRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    const request = ++requestSequence.current;
    setLoading(true);
    setError(null);
    const filters: UserFilters = { page, pageSize: PAGE_SIZE, q, role, branchId, isActive };
    try {
      const result = await listUsers(filters);
      if (request !== requestSequence.current) return;
      setItems(result.items);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.totalPages));
    } catch (caught) {
      if (request !== requestSequence.current) return;
      setError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar los usuarios.');
    } finally {
      if (request === requestSequence.current) setLoading(false);
    }
  }, [branchId, isActive, page, q, role]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadBranches = useCallback(async () => {
    setBranchesLoading(true);
    setBranchesError(null);
    try {
      setBranches(await listBranches());
    } catch (caught) {
      setBranches([]);
      setBranchesError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar las sucursales.');
    } finally {
      setBranchesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBranches();
  }, [branchesReload, loadBranches]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(item: UserRecord) {
    setEditing(item);
    setForm({ name: item.name, email: item.email, password: '', role: item.role, branchId: item.branchId });
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function clearFilters() {
    setQInput('');
    setQ('');
    setRole(undefined);
    setBranchId(undefined);
    setIsActive(undefined);
    setPage(1);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { name: form.name.trim(), email: form.email.trim().toLowerCase(), password: form.password, role: form.role, branchId: form.branchId };
    const errors: Record<string, string> = {};
    if (values.name.length < 2 || values.name.length > 120) errors.name = 'El nombre debe tener entre 2 y 120 caracteres.';
    if (values.email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = 'Ingresa un correo electrónico válido.';
    if ((!editing || values.password) && (values.password.length < 8 || values.password.length > 128)) errors.password = 'La contraseña debe tener entre 8 y 128 caracteres.';
    if (values.role === 'MANAGER' || values.role === 'CASHIER') {
      if (branchesError || (!branchesLoading && branches.length === 0)) {
        errors.branchId = 'No hay sucursales disponibles para gerentes y cajeros.';
      } else if (values.branchId == null) {
        errors.branchId = branchesLoading ? 'Espera a que se carguen las sucursales.' : 'Selecciona una sucursal para gerentes y cajeros.';
      }
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      if (editing) {
        const payload: UpdateUserValues = { name: values.name, email: values.email, role: values.role, branchId: values.branchId };
        if (values.password) payload.password = values.password;
        const updated = await updateUser(editing.id, payload);
        if (currentUser?.id === updated.id) updateCurrentUser(updated);
      } else {
        const payload: CreateUserValues = { name: values.name, email: values.email, password: values.password, role: values.role };
        if (values.branchId != null) payload.branchId = values.branchId;
        await createUser(payload);
      }
      setModalOpen(false);
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.field && ['name', 'email', 'password', 'role', 'branchId'].includes(caught.field)) {
        setFieldErrors({ [caught.field]: caught.message });
      } else {
        setFormError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el usuario.');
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
      await deactivateUser(deactivating.id);
      setDeactivating(null);
      if (items.length === 1 && page > 1) setPage((current) => current - 1);
      else await load();
    } catch (caught) {
      setDeleteError(caught instanceof ApiError ? caught.message : 'No se pudo desactivar el usuario.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuarios"
        description="Administra accesos, roles y sucursales asignadas."
        actions={
          <button type="button" onClick={openCreate} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover">
            <Icon name="users" size={17} />
            Nuevo usuario
          </button>
        }
      />

      <SectionCard title="Filtros de usuarios" description="Busca por nombre o correo y limita el listado por permisos.">
        <form onSubmit={(event) => { event.preventDefault(); setPage(1); setQ(qInput.trim()); }} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr_auto] xl:items-end">
          <div>
            <label htmlFor="user-search" className="text-sm font-medium text-text">Buscar usuarios</label>
            <input id="user-search" name="q" value={qInput} onChange={(event) => setQInput(event.target.value)} placeholder="Nombre o correo" className={CONTROL_CLASS} />
          </div>
          <div>
            <label htmlFor="user-role-filter" className="text-sm font-medium text-text">Rol</label>
            <select id="user-role-filter" name="role" value={role ?? ''} onChange={(event) => { setRole(event.target.value ? event.target.value as UserRole : undefined); setPage(1); }} className={CONTROL_CLASS}>
              <option value="">Todos</option>
              {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="user-branch-filter" className="text-sm font-medium text-text">Sucursal</label>
            <select id="user-branch-filter" name="branchId" value={branchId ?? ''} onChange={(event) => { setBranchId(event.target.value ? Number(event.target.value) : undefined); setPage(1); }} className={CONTROL_CLASS}>
              <option value="">Todas</option>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="user-status-filter" className="text-sm font-medium text-text">Estado</label>
            <select id="user-status-filter" name="isActive" value={isActive === undefined ? '' : String(isActive)} onChange={(event) => { setIsActive(event.target.value === '' ? undefined : event.target.value === 'true'); setPage(1); }} className={CONTROL_CLASS}>
              <option value="">Todos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"><Icon name="search" size={17} />Buscar</button>
            <button type="button" onClick={clearFilters} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Limpiar filtros</button>
          </div>
        </form>
        {branchesLoading ? <div className="mt-4"><Spinner label="Cargando sucursales…" /></div> : null}
        {branchesError ? <ErrorState className="mt-4" message={branchesError} title="No se pudieron cargar las sucursales" onRetry={() => setBranchesReload((value) => value + 1)} /> : null}
      </SectionCard>

      <SectionCard title="Directorio de usuarios" description={`${total} ${total === 1 ? 'usuario encontrado' : 'usuarios encontrados'}.`} contentClassName="p-0 sm:p-0">
        {loading ? <div className="p-5 sm:p-6"><Spinner label="Cargando usuarios…" /></div> : null}
        {!loading && error ? <div className="p-5 sm:p-6"><ErrorState message={error} onRetry={() => void load()} /></div> : null}
        {!loading && !error && items.length === 0 ? (
          <div className="p-5 sm:p-6"><EmptyState title="Sin usuarios" description="No hay usuarios que coincidan con los filtros aplicados." icon={<Icon name="users" size={21} />} /></div>
        ) : null}
        {!loading && !error && items.length > 0 ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[920px] text-sm">
                <caption className="sr-only">Usuarios y permisos</caption>
                <thead className="bg-surface-muted text-left text-xs font-medium text-text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-3">Usuario</th>
                    <th scope="col" className="px-4 py-3">Correo</th>
                    <th scope="col" className="px-4 py-3">Rol</th>
                    <th scope="col" className="px-4 py-3">Sucursal</th>
                    <th scope="col" className="px-4 py-3">Estado</th>
                    <th scope="col" className="px-5 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {items.map((item) => {
                    const isSelf = currentUser?.id === item.id;
                    const assignedBranch = branches.find((branch) => branch.id === item.branchId)?.name ?? (item.branchId ? `Sucursal #${item.branchId}` : 'Sin asignar');
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-surface-muted">
                        <td className="max-w-56 px-5 py-3">
                          <div className="flex items-start gap-2"><span title={item.name} className="min-w-0 break-words font-medium text-text [overflow-wrap:anywhere]">{item.name}</span>{isSelf ? <Badge tone="primary" dot={false}>Tú</Badge> : null}</div>
                        </td>
                        <td title={item.email} className="max-w-64 break-words px-4 py-3 text-text-muted [overflow-wrap:anywhere]">{item.email}</td>
                        <td className="px-4 py-3 text-text">{ROLE_LABELS[item.role]}</td>
                        <td title={assignedBranch} className="max-w-40 break-words px-4 py-3 text-text-muted [overflow-wrap:anywhere]">{assignedBranch}</td>
                        <td className="px-4 py-3"><StatusBadge tone={item.isActive ? 'success' : 'neutral'}>{item.isActive ? 'Activo' : 'Inactivo'}</StatusBadge></td>
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => openEdit(item)} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-primary/30">Editar</button>
                            <button type="button" disabled={isSelf || !item.isActive} title={isSelf ? 'No puedes desactivar tu propio usuario' : undefined} onClick={() => { setDeactivating(item); setDeleteError(null); }} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 px-3 text-sm font-medium text-danger-text hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-primary/30">Desactivar</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 p-5 sm:p-6 md:hidden">
              {items.map((item) => {
                const isSelf = currentUser?.id === item.id;
                const assignedBranch = branches.find((branch) => branch.id === item.branchId)?.name ?? (item.branchId ? `Sucursal #${item.branchId}` : 'Sin asignar');
                return (
                  <article key={item.id} className="rounded-2xl border border-slate-200 bg-surface p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words font-medium text-text [overflow-wrap:anywhere]">{item.name}</p>
                      {isSelf ? <Badge tone="primary" dot={false}>Tú</Badge> : null}
                    </div>
                    <p className="mt-1 break-words text-sm text-text-muted [overflow-wrap:anywhere]">{item.email}</p>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div><dt className="text-text-muted">Rol</dt><dd className="font-medium text-text">{ROLE_LABELS[item.role]}</dd></div>
                      <div><dt className="text-text-muted">Sucursal</dt><dd className="font-medium text-text">{assignedBranch}</dd></div>
                      <div><dt className="text-text-muted">Estado</dt><dd><StatusBadge tone={item.isActive ? 'success' : 'neutral'}>{item.isActive ? 'Activo' : 'Inactivo'}</StatusBadge></dd></div>
                    </dl>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => openEdit(item)} className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-primary/30">Editar</button>
                      <button type="button" disabled={isSelf || !item.isActive} title={isSelf ? 'No puedes desactivar tu propio usuario' : undefined} onClick={() => { setDeactivating(item); setDeleteError(null); }} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 px-3 text-sm font-medium text-danger-text hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-primary/30">Desactivar</button>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="px-5 pb-5 sm:px-6 sm:pb-6">
              <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </div>
          </>
        ) : null}
      </SectionCard>

      <Modal open={modalOpen} title={editing ? 'Editar usuario' : 'Nuevo usuario'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="user-name" className="text-sm font-medium text-text">Nombre</label>
              <input id="user-name" name="name" autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? 'user-name-error' : undefined} className={`${CONTROL_CLASS} ${fieldErrors.name ? 'border-danger' : ''}`} />
              {fieldErrors.name ? <p id="user-name-error" className="mt-1.5 text-sm text-danger-text">{fieldErrors.name}</p> : null}
            </div>
            <div>
              <label htmlFor="user-email" className="text-sm font-medium text-text">Correo electrónico</label>
              <input id="user-email" name="email" type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={180} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'user-email-error' : undefined} className={`${CONTROL_CLASS} ${fieldErrors.email ? 'border-danger' : ''}`} />
              {fieldErrors.email ? <p id="user-email-error" role="alert" className="mt-1.5 text-sm text-danger-text">{fieldErrors.email}</p> : null}
            </div>
          </div>
          <div>
            <label htmlFor="user-password" className="text-sm font-medium text-text">Contraseña</label>
            <input id="user-password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} maxLength={128} placeholder={editing ? 'Dejar vacío para conservar la actual' : 'Mínimo 8 caracteres'} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? 'user-password-error' : 'user-password-hint'} className={`${CONTROL_CLASS} ${fieldErrors.password ? 'border-danger' : ''}`} />
            {fieldErrors.password ? <p id="user-password-error" className="mt-1.5 text-sm text-danger-text">{fieldErrors.password}</p> : <p id="user-password-hint" className="mt-1.5 text-xs text-text-muted">{editing ? 'Opcional al editar.' : 'Obligatoria al crear el usuario.'}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="user-role" className="text-sm font-medium text-text">Rol</label>
              <select id="user-role" name="role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })} aria-invalid={Boolean(fieldErrors.role)} aria-describedby={fieldErrors.role ? 'user-role-error' : undefined} className={`${CONTROL_CLASS} ${fieldErrors.role ? 'border-danger' : ''}`}>
                {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              {fieldErrors.role ? <p id="user-role-error" className="mt-1.5 text-sm text-danger-text">{fieldErrors.role}</p> : null}
            </div>
            <div>
              <label htmlFor="user-branch" className="text-sm font-medium text-text">Sucursal</label>
              <select id="user-branch" name="branchId" value={form.branchId ?? ''} onChange={(event) => setForm({ ...form, branchId: event.target.value ? Number(event.target.value) : null })} aria-invalid={Boolean(fieldErrors.branchId)} aria-describedby={fieldErrors.branchId ? 'user-branch-error' : 'user-branch-hint'} className={`${CONTROL_CLASS} ${fieldErrors.branchId ? 'border-danger' : ''}`}>
                <option value="">Selecciona una sucursal</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
              {fieldErrors.branchId ? <p id="user-branch-error" className="mt-1.5 text-sm text-danger-text">{fieldErrors.branchId}</p> : <p id="user-branch-hint" className="mt-1.5 text-xs text-text-muted">Obligatoria para gerentes y cajeros.</p>}
            </div>
          </div>
          {formError ? <div role="alert" className="rounded-xl border border-red-200 bg-danger-soft p-3 text-sm text-danger-text">{formError}</div> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setModalOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancelar</button>
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:bg-slate-300">{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deactivating)} title="Desactivar usuario" onClose={() => setDeactivating(null)}>
        <p className="text-sm leading-6 text-text-muted"><strong className="text-text">{deactivating?.name}</strong> perderá el acceso al sistema. Esta acción no elimina su historial.</p>
        {deleteError ? <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-danger-soft p-3 text-sm text-danger-text">{deleteError}</div> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setDeactivating(null)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancelar</button>
          <button type="button" onClick={() => void handleDeactivate()} disabled={deleting} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:bg-slate-300">{deleting ? 'Desactivando…' : 'Confirmar desactivación'}</button>
        </div>
      </Modal>
    </div>
  );
}
