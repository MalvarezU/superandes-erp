'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import HorizontalBarChart from './HorizontalBarChart';

export interface VerticalBarDatum {
  label: string;
  value: number;
  color?: string;
}

interface Props {
  data: VerticalBarDatum[];
  valueFormatter?: (value: number) => string;
  emptyMessage?: string;
  label?: string;
}

export default function VerticalBarChart({
  data,
  valueFormatter = (value) => value.toLocaleString('es-CO'),
  emptyMessage = 'Sin datos para mostrar.',
  label = 'Gráfico de barras verticales',
}: Props) {
  if (!data || data.length === 0) {
    return <p className="text-sm text-text-muted">{emptyMessage}</p>;
  }

  if (data.length > 4) {
    return (
      <HorizontalBarChart
        data={data.map((item) => ({ label: item.label, value: item.value }))}
        color={data[0]?.color ?? '#2563EB'}
        valueFormatter={valueFormatter}
        emptyMessage={emptyMessage}
        label={label}
      />
    );
  }

  return (
    <div data-chart-visual className="min-w-0 tabular-nums" style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 28, right: 8, bottom: 8, left: 0 }}
          accessibilityLayer
          role="application"
          aria-label={label}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#CBD5E1" />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} interval={0} />
          <YAxis domain={[0, 'auto']} tick={{ fontSize: 12, fill: '#475569' }} allowDecimals={false} width={40} />
          <Tooltip
            formatter={(value) => valueFormatter(Number(value))}
            cursor={{ fill: 'rgba(37,99,235,0.06)' }}
            contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 12, fontSize: 13, color: '#1E293B' }}
          />
          <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={56} isAnimationActive={false}>
            {data.map((entry, index) => (
              <Cell key={`${entry.label}-${index}`} fill={entry.color ?? '#2563EB'} />
            ))}
            <LabelList
              dataKey="value"
              position="top"
              formatter={(value) => valueFormatter(Number(value))}
              fill="#1E293B"
              fontSize={12}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
