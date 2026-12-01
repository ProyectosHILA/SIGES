import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Search, SlidersHorizontal } from 'lucide-react';
import { ConsolidatedAnalytics } from '../lib/analyticsEngine';
import { exportTableToExcel } from '../lib/excelIngestion';
import { SPECIALTIES, SpecialtyName, WorkspaceSettings } from '../types/analytics';

const BLUE_PALETTE = [
  '#0284C7',
  '#2563EB',
  '#1D4ED8',
  '#38BDF8',
  '#1E40AF',
  '#0D9488',
  '#3B82F6',
  '#4F46E5',
];

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #BFDBFE',
  borderRadius: '8px',
  color: '#0F172A',
  fontSize: '12px',
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
};

const fmtInt = (v: number) => Math.round(v).toLocaleString('es-CO');
const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
const fmtShare = (v: number) => `${v.toFixed(1)}%`;

function EmptySheetNotice() {
  return (
    <div className="bg-white border border-blue-200 rounded-2xl p-10 text-center space-y-2 shadow-xs">
      <h3 className="text-base font-semibold text-slate-900">Sin datos consolidados</h3>
      <p className="text-sm text-slate-500">
        Sube y habilita al menos un documento Excel en Gestión Documental para generar esta tabla.
      </p>
    </div>
  );
}

/* ============================================================================
 * 1. RESUMEN_EPS
 * ============================================================================ */
export const ResumenEpsView: React.FC<{ analytics: ConsolidatedAnalytics }> = ({ analytics }) => {
  const [search, setSearch] = useState('');

  const rows = useMemo(
    () =>
      analytics.resumenEps.rows.filter((r) =>
        r.eps.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [analytics.resumenEps.rows, search],
  );
  const t = analytics.resumenEps.totals;

  const handleExport = () => {
    exportTableToExcel(
      'Resumen_EPS',
      [
        'EPS / pagador',
        'Citas 2025',
        'Citas 2026 (25-nov)',
        '2026 proyectado',
        'Var. 2026 proy. vs 2025',
        '% participación 2025',
        '% participación 2026',
        'Cupo 2027 anual',
        'Cupo 2027 mensual',
        '% participación 2027',
      ],
      rows.map((r) => [
        r.eps,
        r.citas2025,
        r.citas2026Nov,
        r.proyectado2026,
        Number(r.variacionPct.toFixed(2)),
        Number(r.participacion2025.toFixed(2)),
        Number(r.participacion2026.toFixed(2)),
        r.cupo2027Anual,
        r.cupo2027Mensual,
        Number(r.participacion2027.toFixed(2)),
      ]),
      [
        t.eps,
        t.citas2025,
        t.citas2026Nov,
        t.proyectado2026,
        Number(t.variacionPct.toFixed(2)),
        Number(t.participacion2025.toFixed(2)),
        Number(t.participacion2026.toFixed(2)),
        t.cupo2027Anual,
        t.cupo2027Mensual,
        Number(t.participacion2027.toFixed(2)),
      ],
      'Resumen_EPS',
    );
  };

  if (analytics.resumenEps.rows.length === 0) return <EmptySheetNotice />;

  const chartData = rows.slice(0, 8).map((r) => ({
    name: r.eps.length > 14 ? `${r.eps.slice(0, 12)}…` : r.eps,
    citas2025: r.citas2025,
    proy2026: r.proyectado2026,
    cupo2027: r.cupo2027Anual,
  }));

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Resumen_EPS</h1>
          <p className="text-xs text-slate-500">
            Consolidado comparativo 2025, 2026 proyectado y cupos 2027 por EPS
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar EPS..."
              className="pl-9 pr-3 py-1.5 bg-white border border-blue-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* Excel-like Sheet */}
      <div className="bg-white border border-blue-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                <th className="sticky left-0 z-10 bg-[#0F2A56] text-left font-semibold px-4 py-3 whitespace-nowrap border-r border-blue-800">
                  EPS / pagador
                </th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Citas 2025</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Citas 2026 (25-nov)</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">2026 proyectado</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Var. 2026 proy. vs 2025</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">% participación 2025</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">% participación 2026</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Cupo 2027 anual</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Cupo 2027 mensual</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">% participación 2027</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100">
              {rows.map((r, idx) => (
                <tr
                  key={r.eps}
                  className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} hover:bg-blue-50/70 transition-colors`}
                >
                  <td className="sticky left-0 z-10 bg-inherit font-medium text-slate-900 px-4 py-2.5 whitespace-nowrap border-r border-blue-100">
                    {r.eps}
                  </td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.citas2025)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.citas2026Nov)}</td>
                  <td className="text-right font-mono tabular-nums text-blue-700 font-semibold px-3 py-2.5">{fmtInt(r.proyectado2026)}</td>
                  <td
                    className={`text-right font-mono tabular-nums font-semibold px-3 py-2.5 ${
                      r.variacionPct >= 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {fmtPct(r.variacionPct)}
                  </td>
                  <td className="text-right font-mono tabular-nums text-slate-600 px-3 py-2.5">{fmtShare(r.participacion2025)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-600 px-3 py-2.5">{fmtShare(r.participacion2026)}</td>
                  <td className="text-right font-mono tabular-nums text-blue-900 font-bold px-3 py-2.5">{fmtInt(r.cupo2027Anual)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.cupo2027Mensual)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-600 px-4 py-2.5">{fmtShare(r.participacion2027)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                <td className="sticky left-0 z-10 bg-blue-100 px-4 py-3 whitespace-nowrap border-r border-blue-300">
                  {t.eps}
                </td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.citas2025)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.citas2026Nov)}</td>
                <td className="text-right font-mono tabular-nums text-blue-800 px-3 py-3">{fmtInt(t.proyectado2026)}</td>
                <td className="text-right font-mono tabular-nums text-emerald-700 px-3 py-3">{fmtPct(t.variacionPct)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtShare(t.participacion2025)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtShare(t.participacion2026)}</td>
                <td className="text-right font-mono tabular-nums text-blue-950 px-3 py-3">{fmtInt(t.cupo2027Anual)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.cupo2027Mensual)}</td>
                <td className="text-right font-mono tabular-nums px-4 py-3">{fmtShare(t.participacion2027)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Dashboard after the table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Dashboard Resumen_EPS · Comparativo 2025 vs 2026 Proy vs Cupo 2027
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmtInt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="citas2025" name="Citas 2025" fill="#38BDF8" radius={[3, 3, 0, 0]} />
              <Bar dataKey="proy2026" name="2026 Proyectado" fill="#2563EB" radius={[3, 3, 0, 0]} />
              <Bar dataKey="cupo2027" name="Cupo 2027 Anual" fill="#1E3A8A" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Participación Proyectada 2027 por Asegurador
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={rows.slice(0, 7).map((r) => ({ name: r.eps, value: r.cupo2027Anual }))}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={88}
                paddingAngle={2}
              >
                {rows.slice(0, 7).map((_, i) => (
                  <Cell key={i} fill={BLUE_PALETTE[i % BLUE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmtInt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. DATOS POR AÑO Y ESPECIALIDAD (DINÁMICO SEGÚN DOCUMENTOS CARGADOS)
 * ============================================================================ */
export const DatosAnualesView: React.FC<{ analytics: ConsolidatedAnalytics }> = ({ analytics }) => {
  const [selectedTab, setSelectedTab] = useState<string>('consolidado');
  const [search, setSearch] = useState('');

  if (analytics.epsList.length === 0) return <EmptySheetNotice />;

  const years = analytics.availableYears;
  const activeTab =
    selectedTab === 'consolidado' || years.some((y) => String(y) === selectedTab)
      ? selectedTab
      : 'consolidado';

  const dataset =
    activeTab === 'consolidado'
      ? analytics.consolidatedAllYears
      : (analytics.byYearData[Number(activeTab)] ?? analytics.consolidatedAllYears);

  const filteredRows = dataset.rows.filter((r) =>
    r.eps.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const handleExport = () => {
    const sheetName = activeTab === 'consolidado' ? 'Consolidado_Total' : `Datos_${activeTab}`;
    exportTableToExcel(
      sheetName,
      ['EPS / pagador', ...SPECIALTIES, 'Total'],
      filteredRows.map((r) => [r.eps, ...SPECIALTIES.map((s) => r.specialties[s]), r.total]),
      [dataset.totals.eps, ...SPECIALTIES.map((s) => dataset.totals.specialties[s]), dataset.totals.total],
      sheetName,
    );
  };

  const specChartData = SPECIALTIES.map((s) => {
    const item: Record<string, string | number> = {
      name: s.length > 14 ? `${s.slice(0, 12)}…` : s,
    };
    if (years.length > 0) {
      for (const yr of years) {
        item[`y_${yr}`] = analytics.byYearData[yr]?.totals.specialties[s] ?? 0;
      }
    } else {
      item.total = analytics.consolidatedAllYears.totals.specialties[s] ?? 0;
    }
    return item;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">
            Tablas por Especialidad ({years.length > 0 ? years.join(' · ') : 'Consolidado'})
          </h1>
          <p className="text-xs text-slate-500">
            Desglose completo de las 18 especialidades por EPS / pagador según los años de tus archivos cargados
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap items-center p-1 bg-blue-50 border border-blue-200 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedTab('consolidado')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'consolidado' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:text-blue-900'
              }`}
            >
              Consolidado Total
            </button>
            {years.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedTab(String(yr))}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === String(yr)
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-700 hover:text-blue-900'
                }`}
              >
                Datos_{yr}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar EPS..."
            className="px-3 py-1.5 bg-white border border-blue-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      <div className="bg-white border border-blue-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                <th className="sticky left-0 z-10 bg-[#0F2A56] text-left font-semibold px-4 py-3 whitespace-nowrap border-r border-blue-800">
                  EPS / pagador
                </th>
                {SPECIALTIES.map((s) => (
                  <th key={s} className="text-right font-semibold px-2.5 py-3 whitespace-nowrap">
                    {s}
                  </th>
                ))}
                <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100">
              {filteredRows.map((r, idx) => (
                <tr
                  key={r.eps}
                  className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} hover:bg-blue-50/70`}
                >
                  <td className="sticky left-0 z-10 bg-inherit font-medium text-slate-900 px-4 py-2.5 whitespace-nowrap border-r border-blue-100">
                    {r.eps}
                  </td>
                  {SPECIALTIES.map((s) => (
                    <td key={s} className="text-right font-mono tabular-nums text-slate-700 px-2.5 py-2.5">
                      {fmtInt(r.specialties[s])}
                    </td>
                  ))}
                  <td className="text-right font-mono tabular-nums font-bold text-blue-800 px-4 py-2.5 bg-blue-50/60">
                    {fmtInt(r.total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                <td className="sticky left-0 z-10 bg-blue-100 px-4 py-3 whitespace-nowrap border-r border-blue-300">
                  {dataset.totals.eps}
                </td>
                {SPECIALTIES.map((s) => (
                  <td key={s} className="text-right font-mono tabular-nums px-2.5 py-3">
                    {fmtInt(dataset.totals.specialties[s])}
                  </td>
                ))}
                <td className="text-right font-mono tabular-nums text-blue-950 px-4 py-3 bg-blue-200/80">
                  {fmtInt(dataset.totals.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Dashboard after the table */}
      <div className="bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Demanda por Especialidad (según años cargados)
        </h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={specChartData} margin={{ top: 8, right: 8, left: -8, bottom: 32 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
            <XAxis
              dataKey="name"
              angle={-25}
              textAnchor="end"
              interval={0}
              height={60}
              tick={{ fill: '#475569', fontSize: 10 }}
            />
            <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmtInt(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {years.map((yr, idx) => (
              <Bar
                key={yr}
                dataKey={`y_${yr}`}
                name={`Citas ${yr}`}
                fill={BLUE_PALETTE[idx % BLUE_PALETTE.length]}
                radius={[3, 3, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. CUPOS_2027_ANUAL & CUPOS_2027_MENSUAL
 * ============================================================================ */
export const Cupos2027View: React.FC<{
  analytics: ConsolidatedAnalytics;
  settings: WorkspaceSettings;
  onUpdateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
}> = ({ analytics, settings, onUpdateSettings }) => {
  const [subTab, setSubTab] = useState<'anual' | 'mensual'>('anual');
  const [growthInput, setGrowthInput] = useState<string>(String(settings.defaultGrowth2027Pct));
  const [saving, setSaving] = useState(false);

  if (analytics.epsList.length === 0) return <EmptySheetNotice />;

  const applyGrowth = async () => {
    const val = Math.max(-50, Math.min(200, Number(growthInput) || 0));
    setSaving(true);
    try {
      await onUpdateSettings({ defaultGrowth2027Pct: val });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (subTab === 'anual') {
      exportTableToExcel(
        'Cupos_2027_Anual',
        ['EPS / pagador', ...SPECIALTIES, 'Total', '% del total'],
        analytics.cupos2027Anual.rows.map((r) => [
          r.eps,
          ...SPECIALTIES.map((s) => r.specialties[s]),
          r.total,
          Number(r.porcentajeTotal.toFixed(2)),
        ]),
        [
          analytics.cupos2027Anual.totals.eps,
          ...SPECIALTIES.map((s) => analytics.cupos2027Anual.totals.specialties[s]),
          analytics.cupos2027Anual.totals.total,
          100,
        ],
        'Cupos_2027_Anual',
      );
    } else {
      exportTableToExcel(
        'Cupos_2027_Mensual',
        ['EPS / pagador', ...SPECIALTIES, 'Total'],
        analytics.cupos2027Mensual.rows.map((r) => [
          r.eps,
          ...SPECIALTIES.map((s) => r.specialties[s]),
          r.total,
        ]),
        [
          analytics.cupos2027Mensual.totals.eps,
          ...SPECIALTIES.map((s) => analytics.cupos2027Mensual.totals.specialties[s]),
          analytics.cupos2027Mensual.totals.total,
        ],
        'Cupos_2027_Mensual',
      );
    }
  };

  const chartData = analytics.cupos2027Anual.rows.slice(0, 8).map((r, idx) => ({
    name: r.eps.length > 14 ? `${r.eps.slice(0, 12)}…` : r.eps,
    anual: r.total,
    mensual: analytics.cupos2027Mensual.rows[idx]?.total ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {subTab === 'anual' ? 'Cupos_2027_Anual' : 'Cupos_2027_Mensual'}
          </h1>
          <p className="text-xs text-slate-500">
            Proyección de cupos 2027 sobre 2026 proyectado (+{settings.defaultGrowth2027Pct}% crecimiento)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-blue-50 border border-blue-200 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('anual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'anual' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:text-blue-900'
              }`}
            >
              Cupos_2027_Anual
            </button>
            <button
              type="button"
              onClick={() => setSubTab('mensual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subTab === 'mensual' ? 'bg-blue-700 text-white' : 'text-slate-700 hover:text-blue-900'
              }`}
            >
              Cupos_2027_Mensual
            </button>
          </div>

          <div className="flex items-center gap-2 bg-blue-50/70 border border-blue-200 rounded-lg px-3 py-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700" />
            <span className="text-xs text-slate-700">Crecimiento 2027 (%):</span>
            <input
              type="number"
              value={growthInput}
              onChange={(e) => setGrowthInput(e.target.value)}
              className="w-16 bg-white border border-blue-200 rounded px-2 py-1 text-xs text-slate-900 font-mono tabular-nums"
            />
            <button
              type="button"
              disabled={saving}
              onClick={applyGrowth}
              className="px-2.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {saving ? '...' : 'Aplicar'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-blue-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                <th className="sticky left-0 z-10 bg-[#0F2A56] text-left font-semibold px-4 py-3 whitespace-nowrap border-r border-blue-800">
                  EPS / pagador
                </th>
                {SPECIALTIES.map((s) => (
                  <th key={s} className="text-right font-semibold px-2.5 py-3 whitespace-nowrap">
                    {s}
                  </th>
                ))}
                <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">Total</th>
                {subTab === 'anual' && (
                  <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">
                    % del total
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100">
              {(subTab === 'anual'
                ? analytics.cupos2027Anual.rows
                : analytics.cupos2027Mensual.rows
              ).map((r, idx) => (
                <tr
                  key={r.eps}
                  className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} hover:bg-blue-50/70`}
                >
                  <td className="sticky left-0 z-10 bg-inherit font-medium text-slate-900 px-4 py-2.5 whitespace-nowrap border-r border-blue-100">
                    {r.eps}
                  </td>
                  {SPECIALTIES.map((s) => (
                    <td key={s} className="text-right font-mono tabular-nums text-slate-700 px-2.5 py-2.5">
                      {fmtInt(r.specialties[s])}
                    </td>
                  ))}
                  <td className="text-right font-mono tabular-nums font-bold text-blue-800 px-4 py-2.5 bg-blue-50/60">
                    {fmtInt(r.total)}
                  </td>
                  {subTab === 'anual' && 'porcentajeTotal' in r && (
                    <td className="text-right font-mono tabular-nums text-slate-700 px-4 py-2.5 bg-blue-50/60">
                      {fmtShare((r as { porcentajeTotal: number }).porcentajeTotal)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                <td className="sticky left-0 z-10 bg-blue-100 px-4 py-3 whitespace-nowrap border-r border-blue-300">
                  TOTAL GENERAL
                </td>
                {SPECIALTIES.map((s) => (
                  <td key={s} className="text-right font-mono tabular-nums px-2.5 py-3">
                    {fmtInt(
                      subTab === 'anual'
                        ? analytics.cupos2027Anual.totals.specialties[s]
                        : analytics.cupos2027Mensual.totals.specialties[s],
                    )}
                  </td>
                ))}
                <td className="text-right font-mono tabular-nums text-blue-950 px-4 py-3 bg-blue-200/80">
                  {fmtInt(
                    subTab === 'anual'
                      ? analytics.cupos2027Anual.totals.total
                      : analytics.cupos2027Mensual.totals.total,
                  )}
                </td>
                {subTab === 'anual' && (
                  <td className="text-right font-mono tabular-nums text-blue-950 px-4 py-3 bg-blue-200/80">
                    100.0%
                  </td>
                )}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Dashboard after table */}
      <div className="bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Dashboard Cupos 2027 · Capacidad Anual vs Promedio Mensual por EPS
        </h3>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={chartData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
            <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 10 }} />
            <YAxis yAxisId="left" tick={{ fill: '#475569', fontSize: 10 }} />
            <YAxis yAxisId="right" orientation="right" tick={{ fill: '#0284C7', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmtInt(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar yAxisId="left" dataKey="anual" name="Cupo Anual 2027" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
            <Line yAxisId="right" type="monotone" dataKey="mensual" name="Cupo Mensual 2027" stroke="#0284C7" strokeWidth={2.5} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. ESPECIALISTAS_2027
 * ============================================================================ */
export const Especialistas2027View: React.FC<{
  analytics: ConsolidatedAnalytics;
  settings: WorkspaceSettings;
  onUpdateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
}> = ({ analytics, settings, onUpdateSettings }) => {
  const [workingDays, setWorkingDays] = useState(String(settings.workingDaysPerYear));
  const [hoursTc, setHoursTc] = useState(String(settings.hoursPerSpecialistYear));
  const [saving, setSaving] = useState(false);

  if (analytics.epsList.length === 0) return <EmptySheetNotice />;

  const handleSaveGlobalParams = async () => {
    setSaving(true);
    try {
      await onUpdateSettings({
        workingDaysPerYear: Math.max(100, Math.min(365, Number(workingDays) || 240)),
        hoursPerSpecialistYear: Math.max(500, Math.min(3000, Number(hoursTc) || 1920)),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangeMinutes = async (spec: SpecialtyName, val: number) => {
    const clean = Math.max(5, Math.min(120, Math.round(val) || 20));
    await onUpdateSettings({
      specialtyMinutes: {
        ...settings.specialtyMinutes,
        [spec]: clean,
      },
    });
  };

  const t = analytics.especialistas2027.totals;

  const handleExport = () => {
    exportTableToExcel(
      'Especialistas_2027',
      [
        'Especialidad / subespecialidad',
        'Citas 2025',
        'Citas 2026 (25-nov)',
        '2026 proyectado',
        'Var. 2026 proy. vs 2025',
        'Cupos 2027',
        'Cupos 2027 / mes',
        'Citas por día hábil',
        'Min/consulta',
        'Horas/año',
        'Especialistas TC',
      ],
      analytics.especialistas2027.rows.map((r) => [
        r.especialidad,
        r.citas2025,
        r.citas2026Nov,
        r.proyectado2026,
        Number(r.variacionPct.toFixed(2)),
        r.cupos2027,
        r.cupos2027Mes,
        Number(r.citasPorDiaHabil.toFixed(2)),
        r.minPorConsulta,
        Math.round(r.horasAnio),
        Number(r.especialistasTC.toFixed(2)),
      ]),
      [
        t.especialidad,
        t.citas2025,
        t.citas2026Nov,
        t.proyectado2026,
        Number(t.variacionPct.toFixed(2)),
        t.cupos2027,
        t.cupos2027Mes,
        Number(t.citasPorDiaHabil.toFixed(2)),
        Number(t.minPorConsulta.toFixed(1)),
        Math.round(t.horasAnio),
        Number(t.especialistasTC.toFixed(2)),
      ],
      'Especialistas_2027',
    );
  };

  const chartData = [...analytics.especialistas2027.rows]
    .sort((a, b) => b.especialistasTC - a.especialistasTC)
    .map((r) => ({
      name: r.especialidad.length > 14 ? `${r.especialidad.slice(0, 12)}…` : r.especialidad,
      tc: Number(r.especialistasTC.toFixed(2)),
      horas: Math.round(r.horasAnio),
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Especialistas_2027</h1>
          <p className="text-xs text-slate-500">
            Dimensionamiento de agenda, minutos por consulta editables, horas anuales y Especialistas TC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-700 bg-blue-50/70 border border-blue-200 rounded-lg px-2.5 py-1.5">
            <span>Días hábiles/año:</span>
            <input
              type="number"
              value={workingDays}
              onChange={(e) => setWorkingDays(e.target.value)}
              className="w-14 bg-white border border-blue-200 rounded px-1.5 py-0.5 text-slate-900 font-mono tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-700 bg-blue-50/70 border border-blue-200 rounded-lg px-2.5 py-1.5">
            <span>Horas/TC año:</span>
            <input
              type="number"
              value={hoursTc}
              onChange={(e) => setHoursTc(e.target.value)}
              className="w-16 bg-white border border-blue-200 rounded px-1.5 py-0.5 text-slate-900 font-mono tabular-nums"
            />
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveGlobalParams}
            className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-800 text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Recalcular TC'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      <div className="bg-white border border-blue-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                <th className="sticky left-0 z-10 bg-[#0F2A56] text-left font-semibold px-4 py-3 whitespace-nowrap border-r border-blue-800">
                  Especialidad / subespecialidad
                </th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Citas 2025</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Citas 2026 (25-nov)</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">2026 proyectado</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Var. 2026 proy. vs 2025</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Cupos 2027</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Cupos 2027 / mes</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Citas por día hábil</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Min/consulta</th>
                <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">Horas/año</th>
                <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">Especialistas TC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100">
              {analytics.especialistas2027.rows.map((r, idx) => (
                <tr
                  key={r.especialidad}
                  className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} hover:bg-blue-50/70`}
                >
                  <td className="sticky left-0 z-10 bg-inherit font-medium text-slate-900 px-4 py-2.5 whitespace-nowrap border-r border-blue-100">
                    {r.especialidad}
                  </td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.citas2025)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.citas2026Nov)}</td>
                  <td className="text-right font-mono tabular-nums text-blue-700 font-semibold px-3 py-2.5">{fmtInt(r.proyectado2026)}</td>
                  <td
                    className={`text-right font-mono tabular-nums font-semibold px-3 py-2.5 ${
                      r.variacionPct >= 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {fmtPct(r.variacionPct)}
                  </td>
                  <td className="text-right font-mono tabular-nums text-blue-900 font-semibold px-3 py-2.5">{fmtInt(r.cupos2027)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.cupos2027Mes)}</td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{r.citasPorDiaHabil.toFixed(1)}</td>
                  <td className="text-right px-3 py-1.5">
                    <input
                      type="number"
                      min={5}
                      max={120}
                      defaultValue={r.minPorConsulta}
                      onBlur={(e) => {
                        const next = Number(e.target.value);
                        if (next !== r.minPorConsulta) {
                          void handleChangeMinutes(r.especialidad, next);
                        }
                      }}
                      className="w-14 text-right bg-white border border-blue-200 rounded px-1.5 py-1 font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </td>
                  <td className="text-right font-mono tabular-nums text-slate-700 px-3 py-2.5">{fmtInt(r.horasAnio)}</td>
                  <td className="text-right font-mono tabular-nums font-bold text-blue-900 px-4 py-2.5 bg-blue-50/70">
                    {r.especialistasTC.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                <td className="sticky left-0 z-10 bg-blue-100 px-4 py-3 whitespace-nowrap border-r border-blue-300">
                  {t.especialidad}
                </td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.citas2025)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.citas2026Nov)}</td>
                <td className="text-right font-mono tabular-nums text-blue-800 px-3 py-3">{fmtInt(t.proyectado2026)}</td>
                <td className="text-right font-mono tabular-nums text-emerald-700 px-3 py-3">{fmtPct(t.variacionPct)}</td>
                <td className="text-right font-mono tabular-nums text-blue-950 px-3 py-3">{fmtInt(t.cupos2027)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.cupos2027Mes)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{t.citasPorDiaHabil.toFixed(1)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{t.minPorConsulta.toFixed(0)}</td>
                <td className="text-right font-mono tabular-nums px-3 py-3">{fmtInt(t.horasAnio)}</td>
                <td className="text-right font-mono tabular-nums text-blue-950 px-4 py-3 bg-blue-200/80">
                  {t.especialistasTC.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Dashboard after table */}
      <div className="bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Dashboard Especialistas_2027 · Requerimiento Tiempo Completo (TC) por Especialidad
        </h3>
        <ResponsiveContainer width="100%" height={270}>
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 32 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
            <XAxis
              dataKey="name"
              angle={-25}
              textAnchor="end"
              interval={0}
              height={60}
              tick={{ fill: '#475569', fontSize: 10 }}
            />
            <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="tc" name="Especialistas TC" fill="#2563EB" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
