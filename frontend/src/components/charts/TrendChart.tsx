'use client';

import {
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { KpiSeriesPoint } from '@/lib/types/api';
import { formatChartPeriod } from '@/lib/utils/charts';

interface Props {
  points: KpiSeriesPoint[];
  label: string;
  tone: 'primary' | 'ai' | 'success';
  valueFormatter?: (value: number) => string;
}

const COLORS = {
  primary: '#2563EB',
  ai: '#4F46E5',
  success: '#059669',
};

function reducePoints(points: KpiSeriesPoint[]): KpiSeriesPoint[] {
  if (points.length <= 12) return points;
  const result: KpiSeriesPoint[] = [];
  const step = (points.length - 1) / 11;
  for (let index = 0; index < 12; index += 1) {
    result.push(points[Math.round(index * step)]);
  }
  return [...new Set(result)];
}

export default function TrendChart({
  points,
  label,
  tone,
  valueFormatter = (value) => value.toLocaleString('es-CO'),
}: Props) {
  const color = COLORS[tone];
  const data = reducePoints(points);
  const lastIndex = data.length - 1;
  const tickInterval = Math.max(1, Math.ceil(data.length / 5) - 1);

  return (
    <div data-chart-visual className="h-64 w-full min-w-0 tabular-nums">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 16, right: 16, bottom: 8, left: 0 }}
          accessibilityLayer
          role="application"
          aria-label={`Tendencia de ${label}`}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#CBD5E1" />
          <XAxis
            dataKey="period"
            tickFormatter={(value) => formatChartPeriod(String(value))}
            tick={{ fontSize: 12, fill: '#475569' }}
            interval={tickInterval}
          />
          <YAxis
            domain={[0, 'auto']}
            tickFormatter={(value) => new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value))}
            tick={{ fontSize: 12, fill: '#475569' }}
            width={52}
            allowDecimals={false}
          />
          <Tooltip
            labelFormatter={(value) => formatChartPeriod(String(value), 'long')}
            formatter={(value) => [valueFormatter(Number(value)), label]}
            contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 12, fontSize: 14, color: '#1E293B' }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2.5}
            dot={(props) => {
              const { cx, cy, index } = props;
              if (index !== lastIndex) return null;
              return <circle cx={cx} cy={cy} r={5} fill={color} stroke="#FFFFFF" strokeWidth={2} />;
            }}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#FFFFFF' }}
            label={(props) => {
              const { x, y, index, value } = props;
              if (index !== lastIndex) return null;
              return (
                <text x={x} y={Number(y) - 12} textAnchor="middle" fill={color} fontSize={13} fontWeight={700}>
                  {valueFormatter(Number(value))}
                </text>
              );
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
