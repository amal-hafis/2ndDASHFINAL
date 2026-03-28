import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

export default function ForecastHydrograph({ data, demoLabel = null }) {
  const rows = Array.isArray(data) && data.length ? data : [];

  if (!rows.length) {
    return (
      <div className="flex h-[280px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-[10px] font-bold uppercase tracking-widest text-slate-500">
        No hourly forecast — sync Delhi live feed
      </div>
    );
  }

  return (
    <div className="h-[280px] w-full rounded-xl border border-slate-700 bg-slate-900 px-2 pb-2 pt-3">
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-2 text-[9px] font-bold uppercase tracking-widest text-slate-400">
        <span>12h forecast · rainfall vs cumulative system stress</span>
        {demoLabel && (
          <span className="rounded border border-amber-500/60 bg-amber-500/15 px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider text-amber-200">
            {demoLabel}
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height="88%">
        <ComposedChart data={rows} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
          <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 10 }} stroke="#475569" />
          <YAxis
            yAxisId="rain"
            tick={{ fill: '#60a5fa', fontSize: 10 }}
            stroke="#3b82f6"
            width={36}
            label={{ value: 'mm/h', angle: -90, position: 'insideLeft', fill: '#60a5fa', fontSize: 9 }}
          />
          <YAxis
            yAxisId="stress"
            orientation="right"
            domain={[0, 120]}
            tick={{ fill: '#f87171', fontSize: 10 }}
            stroke="#ef4444"
            width={36}
            label={{ value: '%', angle: 90, position: 'insideRight', fill: '#f87171', fontSize: 9 }}
          />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 11 }}
            labelStyle={{ color: '#e2e8f0' }}
          />
          <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
          <ReferenceLine
            yAxisId="stress"
            y={100}
            stroke="#f43f5e"
            strokeDasharray="4 4"
            label={{ value: 'Overflow threshold', fill: '#f87171', fontSize: 10, position: 'insideTopRight' }}
          />
          <Bar yAxisId="rain" dataKey="rainfallMm" name="Rain (mm/h)" fill="#3b82f6" opacity={0.85} />
          <Line
            yAxisId="stress"
            type="monotone"
            dataKey="cumulativeStress"
            name="Cumulative stress %"
            stroke="#ef4444"
            strokeWidth={2}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
