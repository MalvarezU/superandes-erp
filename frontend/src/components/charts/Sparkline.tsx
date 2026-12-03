'use client';

import { useId } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { formatChartPeriod } from '@/lib/utils/charts';

interface Point {
  period: string;
  value: number;
}

interface Props {
  points: Point[];
  color?: string;
  label?: string;
  valueFormatter?: (value: number) => string;
}

export default function Sparkline({
  points,
  color = '#2563EB',
  label = 'Indicador',
  valueFormatter = (value) => value.toLocaleString('es-CO'),
}: Props) {
  const descriptionId = useId();
  if (!points || points.length === 0) return null;
  const data = points.map((point) => ({ x: point.period, y: point.value }));

  return (
    <div className="mt-2 min-w-0 tabular-nums">
      <p id={descriptionId} className="sr-only">Usá las flechas izquierda y derecha para recorrer los valores del periodo.</p>
      <div className="h-11 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 3, right: 3, bottom: 3, left: 3 }}
            accessibilityLayer
            role="application"
            aria-label={`Sparkline de ${label}`}
            aria-describedby={descriptionId}
          >
            <YAxis hide domain={[0, (dataMax: number) => Math.max(dataMax, 1)]} />
            <Tooltip
              labelFormatter={(value) => formatChartPeriod(String(value), 'long')}
              formatter={(value) => [valueFormatter(Number(value)), 'Valor']}
              contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 12, fontSize: 12, color: '#1E293B' }}
            />
            <Line
              type="monotone"
              dataKey="y"
              stroke={color}
              strokeWidth={1.75}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 1.5, stroke: '#FFFFFF' }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
