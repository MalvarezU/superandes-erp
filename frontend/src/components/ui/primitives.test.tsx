import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Badge, StatusBadge } from './Badge';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Modal } from './Modal';

describe('reusable UI primitives', () => {
  it('keeps status text accessible while hiding the decorative dot', () => {
    render(<StatusBadge tone="warning">Stock bajo</StatusBadge>);

    expect(screen.getByText('Stock bajo')).toBeInTheDocument();
    const badge = screen.getByText('Stock bajo').parentElement;
    expect(badge).toHaveClass('bg-warning-soft', 'text-warning-text');
    expect(badge?.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('renders an empty-state action', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<EmptyState title="Sin productos" description="Prueba otros filtros." action={<button onClick={onAction}>Limpiar filtros</button>} />);

    expect(screen.getByText('Sin productos')).toBeInTheDocument();
    expect(screen.getByText('Prueba otros filtros.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('announces errors and exposes a retry action', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<ErrorState message="No se pudo cargar el inventario." onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el inventario.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('supports semantic badge tones without relying on color alone', () => {
    render(<Badge tone="success" dot>Completada</Badge>);

    expect(screen.getByText('Completada')).toBeInTheDocument();
  });

  it('exposes an accessible modal dialog and close action', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Modal open title="Editar categoría" onClose={onClose}><p>Contenido</p></Modal>);

    expect(screen.getByRole('dialog', { name: 'Editar categoría' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps the dialog mounted and returns focus to its invoker', async () => {
    function ModalHarness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Abrir modal</button>
          <Modal open={open} title="Editar categoría" onClose={() => setOpen(false)}><p>Contenido</p></Modal>
        </>
      );
    }

    const user = userEvent.setup();
    const { container } = render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Abrir modal' });
    trigger.focus();
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Editar categoría' });

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(container.querySelector('dialog')).toBe(dialog);
  });
});
