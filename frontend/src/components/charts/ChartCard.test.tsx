import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChartCard } from './ChartCard';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ChartCard', () => {
  it('shows the chart title, description, period, source and alternative table', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard
        title="Ventas por sucursal"
        description="Ingresos del periodo."
        period="1–30 nov 2026"
        source="API de reportes"
        tableRows={[{ label: 'Centro', value: '$5.200' }]}
        exportName="ventas-por-sucursal"
      >
        <span>Gráfico de prueba</span>
      </ChartCard>,
    );

    expect(screen.getByRole('heading', { name: 'Ventas por sucursal' })).toBeInTheDocument();
    expect(screen.getByText(/1–30 nov 2026/)).toBeInTheDocument();
    expect(screen.getByText(/API de reportes/)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Ventas por sucursal' }).closest('details')).not.toHaveAttribute('open');

    await user.click(screen.getByText('Ver datos del gráfico'));

    expect(screen.getByRole('table', { name: 'Ventas por sucursal' }).closest('details')).toHaveAttribute('open');
    expect(screen.getByRole('cell', { name: 'Centro' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '$5.200' })).toBeInTheDocument();
  });

  it('renders additional metric columns in the alternative table', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard
        title="Rendimiento por categoría"
        tableRows={[{
          label: 'Abarrotes',
          value: '$5.200',
          details: { Costo: '$3.600', 'Margen %': '30,77 %', Cuadrante: 'Líder' },
        }]}
      >
        <svg viewBox="0 0 640 240" aria-label="Rendimiento por categoría" />
      </ChartCard>,
    );

    await user.click(screen.getByText('Ver datos del gráfico'));

    expect(screen.getByRole('columnheader', { name: 'Costo' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Margen %' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '$3.600' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '30,77 %' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Líder' })).toBeInTheDocument();
  });

  it('announces its loading state and hides data actions', () => {
    render(<ChartCard title="Ventas" loading />);

    expect(screen.getByRole('status', { name: 'Cargando Ventas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Descargar SVG/ })).not.toBeInTheDocument();
  });

  it('shows an empty state without a misleading chart or export', () => {
    render(<ChartCard title="Ventas" emptyMessage="No hay ventas en este periodo." exportName="ventas">
      <svg />
    </ChartCard>);

    expect(screen.getByText('No hay ventas en este periodo.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Descargar SVG/ })).not.toBeInTheDocument();
  });

  it('shows a recoverable error state', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ChartCard title="Ventas" error="No se pudo consultar la API." onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo consultar la API.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('exports the individual chart as a titled SVG', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:chart');
    const revokeObjectURL = vi.fn<(url: string) => void>(() => undefined);
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(
      <ChartCard title="Ventas por sucursal" exportName="ventas-por-sucursal">
        <svg viewBox="0 0 640 240"><title>Original</title><path d="M0 0h10v10z" fill="#2563EB" /></svg>
      </ChartCard>,
    );

    await user.click(screen.getByRole('button', { name: 'Descargar SVG: Ventas por sucursal' }));

    expect(createObjectURL).toHaveBeenCalledOnce();
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('image/svg+xml;charset=utf-8');
    expect(await blob.text()).toContain('<title>Ventas por sucursal</title>');
    expect(await blob.text()).toContain('width="640"');
    expect(anchorClick).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:chart');
  });
});

describe('ChartCard expanded view', () => {
  it('opens the expanded modal when clicking the card body', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard title="Ventas por sucursal" tableRows={[{ label: 'Centro', value: '$5.200' }]}>
        <span>Gráfico de prueba</span>
      </ChartCard>,
    );

    expect(screen.queryByRole('dialog', { name: 'Ventas por sucursal' })).not.toBeInTheDocument();

    await user.click(screen.getByText('Gráfico de prueba'));

    const dialog = screen.getByRole('dialog', { name: 'Ventas por sucursal' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Centro')).toBeInTheDocument();
  });

  it('does not open the expanded modal when clicking an interactive element inside the body', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard title="Ventas por sucursal">
        <button type="button">Control interactivo</button>
      </ChartCard>,
    );

    await user.click(screen.getByRole('button', { name: 'Control interactivo' }));

    expect(screen.queryByRole('dialog', { name: 'Ventas por sucursal' })).not.toBeInTheDocument();
  });

  it('closes the expanded modal via the close button', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard title="Ventas por sucursal">
        <span>Gráfico de prueba</span>
      </ChartCard>,
    );

    await user.click(screen.getByText('Gráfico de prueba'));
    expect(screen.getByRole('dialog', { name: 'Ventas por sucursal' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog', { name: 'Ventas por sucursal' })).not.toBeInTheDocument();
  });

  it('does not open a modal when expandable is false', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard title="Ventas por sucursal" expandable={false}>
        <span>Gráfico de prueba</span>
      </ChartCard>,
    );

    await user.click(screen.getByText('Gráfico de prueba'));

    expect(screen.queryByRole('dialog', { name: 'Ventas por sucursal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ampliar/ })).not.toBeInTheDocument();
  });

  it('renders a single SVG while the modal is open (card shows a placeholder)', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard title="Ventas por sucursal" exportName="ventas-por-sucursal">
        <svg viewBox="0 0 640 240" aria-label="Ventas por sucursal"><path d="M0 0h10v10z" /></svg>
      </ChartCard>,
    );

    await user.click(screen.getByRole('button', { name: 'Ampliar Ventas por sucursal' }));

    expect(screen.getByText('Gráfico abierto en vista ampliada')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-chart-visual] svg')).toHaveLength(1);
  });

  it('exports the modal SVG even when the card is on the data tab', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:chart');
    const revokeObjectURL = vi.fn<(url: string) => void>(() => undefined);
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(
      <ChartCard
        title="Ventas por sucursal"
        tableRows={[{ label: 'Centro', value: '$5.200' }]}
        exportName="ventas-por-sucursal"
      >
        <svg viewBox="0 0 640 240"><title>Original</title><path d="M0 0h10v10z" fill="#2563EB" /></svg>
      </ChartCard>,
    );

    await user.click(screen.getByRole('button', { name: 'Datos' }));
    await user.click(screen.getByRole('button', { name: 'Ampliar Ventas por sucursal' }));

    const dialog = screen.getByRole('dialog', { name: 'Ventas por sucursal' });
    await user.click(within(dialog).getByRole('button', { name: 'Descargar SVG: Ventas por sucursal' }));

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(await (createObjectURL.mock.calls[0][0] as Blob).text()).toContain('<title>Ventas por sucursal</title>');
    expect(anchorClick).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:chart');
  });

  it('hints that the chart can be expanded and toggles data with accessible buttons', () => {
    render(
      <ChartCard title="Ventas por sucursal" tableRows={[{ label: 'Centro', value: '$5.200' }]}>
        <span>Gráfico de prueba</span>
      </ChartCard>,
    );

    expect(screen.getByText('Haz clic en el gráfico para ampliarlo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gráfico' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Datos' })).toHaveAttribute('aria-pressed', 'false');
  });
});
