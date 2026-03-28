import { Waves } from 'lucide-react';

export default function YamunaGauge({ discharge, dangerLevel, criticalLevel, status }) {
  const d = discharge != null ? Number(discharge) : null;
  const warn = dangerLevel != null ? Number(dangerLevel) : 6000;
  const crit = criticalLevel != null ? Number(criticalLevel) : 12000;

  const overWarn = d != null && d >= warn;
  const overCrit = d != null && d >= crit;
  const isCrisis = status === 'CRISIS' || overCrit;
  const isElevated = status === 'ELEVATED' || (overWarn && !overCrit);

  const maxBar = crit * 1.15;
  const pct = d != null && maxBar > 0 ? Math.min(100, (d / maxBar) * 100) : 0;
  const warnPct = (warn / maxBar) * 100;
  const critPct = (crit / maxBar) * 100;

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        isCrisis
          ? 'border-rose-400 bg-rose-950/40'
          : isElevated
            ? 'border-amber-400/80 bg-amber-950/20'
            : 'border-cyan-900/50 bg-slate-900/40'
      }`}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-widest text-slate-300">
          <Waves size={12} className="text-cyan-400" />
          Yamuna telemetry (GloFAS)
        </div>
        <span
          className={`rounded px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${
            isCrisis
              ? 'bg-rose-600 text-white'
              : isElevated
                ? 'bg-amber-500 text-slate-900'
                : 'bg-emerald-700/80 text-emerald-50'
          }`}
        >
          {status || 'NORMAL'}
        </span>
      </div>

      <div className="relative mb-1 h-3 overflow-hidden rounded-full bg-slate-800">
        <div
          className="absolute bottom-0 top-0 w-px bg-amber-400/90"
          style={{ left: `${warnPct}%` }}
          title="Danger threshold"
        />
        <div
          className="absolute bottom-0 top-0 w-px bg-rose-500"
          style={{ left: `${critPct}%` }}
          title="Critical threshold"
        />
        <div
          className={`h-full rounded-full transition-all duration-700 ${
            isCrisis ? 'bg-rose-500' : isElevated ? 'bg-amber-400' : 'bg-cyan-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[10px] text-slate-300">
        <span>
          Discharge:{' '}
          <span className="font-mono font-bold text-white">{d != null ? `${d.toLocaleString()} m³/s` : '—'}</span>
        </span>
        <span className="text-slate-500">
          Warn / crit:{' '}
          <span className="font-mono text-slate-400">
            {warn.toLocaleString()} / {crit.toLocaleString()}
          </span>
        </span>
      </div>
      {(isCrisis || isElevated) && (
        <p className="mt-1 text-[9px] leading-snug text-rose-200/90">
          River stress is elevating basin risk — downstream urban cells and Yamuna-corridor grids receive boosted scores in
          simulation.
        </p>
      )}
    </div>
  );
}
