import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileText,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { ConsolidatedAnalytics } from '../lib/analyticsEngine';
import { exportPresentationToPdf, exportReportToWord } from '../lib/reportExporter';
import { MONTHS_ES } from '../types/analytics';

interface ReportsPresentationViewProps {
  analytics: ConsolidatedAnalytics;
  institutionName: string;
  monthFilter: number | 'all';
  onMonthFilterChange: (m: number | 'all') => void;
}

const BLUE_PALETTE = ['#0284C7', '#2563EB', '#1D4ED8', '#0D9488', '#38BDF8', '#1E40AF', '#60A5FA'];
const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #BFDBFE',
  borderRadius: '8px',
  color: '#0F172A',
  fontSize: '12px',
};
const fmtInt = (v: number) => Math.round(v).toLocaleString('es-CO');

export const ReportsPresentationView: React.FC<ReportsPresentationViewProps> = ({
  analytics,
  institutionName,
  monthFilter,
  onMonthFilterChange,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);

  const periodLabel =
    monthFilter === 'all' ? 'Acumulado Anual (Todos los meses)' : MONTHS_ES[monthFilter - 1];

  const totalSlides = 6;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setSlideIdx((i) => Math.min(totalSlides - 1, i + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleExportPdf = () => {
    exportPresentationToPdf(analytics, periodLabel, institutionName);
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    try {
      await exportReportToWord(analytics, periodLabel, institutionName);
    } finally {
      setExportingWord(false);
    }
  };

  const slideTitles = [
    '01. Portada Ejecutiva',
    '02. Resumen Consolidado por EPS',
    '03. Comparativo y Participación EPS',
    '04. Top Especialidades por Volumen',
    '05. Evolución Mensual por Año',
    '06. Distribución por Especialidad',
  ];

  const years = analytics.availableYears;
  const YEAR_COLORS = ['#0284C7', '#1D4ED8', '#0D9488', '#4F46E5'];
  const specialtySummaryRows = Object.entries(analytics.consolidatedAllYears.totals.specialties)
    .map(([spec, total]) => ({
      especialidad: spec,
      total,
      share:
        analytics.totalAppointmentsAllYears > 0
          ? (total / analytics.totalAppointmentsAllYears) * 100
          : 0,
    }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Informes Gerenciales · Presentación Estilo PowerPoint
          </h1>
          <p className="text-xs text-slate-500">
            Filtra por mes, navega las láminas ejecutivas y exporta tu informe a PDF o Word (.docx)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-700 font-medium">
            <span>Mes del informe:</span>
            <select
              value={String(monthFilter)}
              onChange={(e) =>
                onMonthFilterChange(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Todos los meses (Acumulado)</option>
              {MONTHS_ES.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={analytics.resumenEps.rows.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            Exportar PDF
          </button>

          <button
            type="button"
            onClick={handleExportWord}
            disabled={exportingWord || analytics.resumenEps.rows.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-900 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-4 h-4" />
            {exportingWord ? 'Generando Word...' : 'Exportar Word'}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-medium cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? 'Salir' : 'Presentar'}
          </button>
        </div>
      </div>

      {/* Presentation Workspace */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-[#EFF6FF] p-6 flex flex-col justify-between'
            : 'grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-5'
        }
      >
        {/* Thumbnail Rail */}
        {!isFullscreen && (
          <aside className="bg-white border border-blue-200/80 rounded-xl p-3 space-y-2 h-fit shadow-xs">
            <p className="text-[11px] font-semibold text-slate-500 px-2 pb-1">
              Diapositivas ({totalSlides})
            </p>
            {slideTitles.map((title, idx) => (
              <button
                key={title}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors border cursor-pointer ${
                  slideIdx === idx
                    ? 'bg-blue-700 border-blue-700 text-white font-semibold'
                    : 'bg-slate-50 border-blue-100 text-slate-700 hover:bg-blue-50 hover:text-blue-900'
                }`}
              >
                {title}
              </button>
            ))}
          </aside>
        )}

        {/* Main 16:9 Slide Stage */}
        <div className="flex flex-col gap-3 flex-1 min-h-0">
          <div className="bg-white border border-blue-200 rounded-2xl overflow-hidden min-h-[480px] flex flex-col justify-between shadow-sm">
            {/* Institutional Blue Slide Top Header */}
            <div className="bg-[#0F2A56] text-white px-6 sm:px-8 py-4 flex items-center justify-between border-b-4 border-blue-600">
              <div>
                <p className="text-[11px] font-medium text-blue-200">
                  {institutionName} · Filtro: {periodLabel}
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
                  {slideTitles[slideIdx]}
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-blue-200">
                {slideIdx + 1} / {totalSlides}
              </span>
            </div>

            {/* Slide Body */}
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-center bg-white">
              {analytics.resumenEps.rows.length === 0 ? (
                <div className="text-center text-slate-500 text-sm">
                  No hay datos habilitados para el período seleccionado ({periodLabel}).
                </div>
              ) : (
                <>
                  {slideIdx === 0 && (
                    <div className="space-y-8">
                      <div className="space-y-3 max-w-3xl">
                        <h3 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight text-balance">
                          Informe Ejecutivo de Demanda Asistencial y Producción por EPS
                        </h3>
                        <p className="text-sm sm:text-base text-slate-600">
                          Consolidado analítico basado en {analytics.enabledBatchesCount} lotes
                          documentales habilitados · Años: {years.join(', ') || '–'} · Período: {periodLabel}.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <SlideKpi label="Total Citas Cargadas" value={fmtInt(analytics.totalAppointmentsAllYears)} />
                        <SlideKpi label="EPS / Pagadores" value={String(analytics.epsList.length)} />
                        <SlideKpi label="Filas Procesadas" value={fmtInt(analytics.totalRawRowsAllYears)} accent="text-blue-700" />
                        <SlideKpi label="Lotes Activos" value={String(analytics.enabledBatchesCount)} accent="text-emerald-700" />
                      </div>
                    </div>
                  )}

                  {slideIdx === 1 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                            <th className="text-left px-3 py-2">EPS / Pagador</th>
                            {years.map((yr) => (
                              <th key={yr} className="text-right px-3 py-2">Año {yr}</th>
                            ))}
                            <th className="text-right px-3 py-2">Total Citas</th>
                            <th className="text-right px-3 py-2">% Participación</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-blue-100">
                          {analytics.consolidatedAllYears.rows.slice(0, 9).map((r, idx) => {
                            const share =
                              analytics.totalAppointmentsAllYears > 0
                                ? (r.total / analytics.totalAppointmentsAllYears) * 100
                                : 0;
                            return (
                              <tr key={r.eps} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                <td className="px-3 py-2 font-medium text-slate-900">{r.eps}</td>
                                {years.map((yr) => {
                                  const yrVal =
                                    analytics.byYearData[yr]?.rows.find((x) => x.eps === r.eps)?.total ?? 0;
                                  return (
                                    <td key={yr} className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                                      {fmtInt(yrVal)}
                                    </td>
                                  );
                                })}
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-blue-700 font-semibold">
                                  {fmtInt(r.total)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                                  {share.toFixed(1)}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-blue-100 font-bold text-blue-950 border-t-2 border-blue-600">
                            <td className="px-3 py-2">TOTAL GENERAL</td>
                            {years.map((yr) => (
                              <td key={yr} className="px-3 py-2 text-right font-mono tabular-nums">
                                {fmtInt(analytics.byYearData[yr]?.totals.total ?? 0)}
                              </td>
                            ))}
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-blue-800">
                              {fmtInt(analytics.totalAppointmentsAllYears)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">100.0%</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}

                  {slideIdx === 2 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
                      <ResponsiveContainer width="100%" height={280}>
                        <BarChart
                          data={analytics.consolidatedAllYears.rows.slice(0, 7).map((r) => {
                            const row: Record<string, string | number> = { name: r.eps.slice(0, 11) };
                            for (const yr of years) {
                              row[`y_${yr}`] =
                                analytics.byYearData[yr]?.rows.find((x) => x.eps === r.eps)?.total ?? 0;
                            }
                            return row;
                          })}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
                          <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 10 }} />
                          <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
                          <Tooltip contentStyle={tooltipStyle} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          {years.map((yr, idx) => (
                            <Bar
                              key={yr}
                              dataKey={`y_${yr}`}
                              name={`Año ${yr}`}
                              fill={YEAR_COLORS[idx % YEAR_COLORS.length]}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>

                      <ResponsiveContainer width="100%" height={280}>
                        <PieChart>
                          <Pie
                            data={analytics.consolidatedAllYears.rows.slice(0, 6).map((r) => ({
                              name: r.eps,
                              value: r.total,
                            }))}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={52}
                            outerRadius={90}
                          >
                            {analytics.consolidatedAllYears.rows.slice(0, 6).map((_, i) => (
                              <Cell key={i} fill={BLUE_PALETTE[i % BLUE_PALETTE.length]} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={tooltipStyle} />
                          <Legend wrapperStyle={{ fontSize: 10 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {slideIdx === 3 && (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart
                        data={Object.entries(analytics.consolidatedAllYears.totals.specialties)
                          .map(([spec, total]) => {
                            const row: Record<string, string | number> = {
                              name: spec.slice(0, 14),
                              total,
                            };
                            for (const yr of years) {
                              row[`y_${yr}`] =
                                analytics.byYearData[yr]?.totals.specialties[
                                  spec as keyof typeof analytics.consolidatedAllYears.totals.specialties
                                ] ?? 0;
                            }
                            return row;
                          })
                          .sort((a, b) => Number(b.total) - Number(a.total))
                          .slice(0, 10)}
                        margin={{ bottom: 28 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
                        <XAxis dataKey="name" angle={-20} textAnchor="end" height={55} tick={{ fill: '#334155', fontSize: 10 }} />
                        <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        {years.map((yr, idx) => (
                          <Bar
                            key={yr}
                            dataKey={`y_${yr}`}
                            name={`Año ${yr}`}
                            fill={YEAR_COLORS[idx % YEAR_COLORS.length]}
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  )}

                  {slideIdx === 4 && (
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart
                        data={analytics.monthlySeriesDynamic.map((pt) => {
                          const row: Record<string, string | number> = { monthShort: pt.monthShort };
                          for (const yr of Object.keys(pt.byYear)) {
                            row[`y_${yr}`] = pt.byYear[Number(yr)] ?? 0;
                          }
                          return row;
                        })}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
                        <XAxis dataKey="monthShort" tick={{ fill: '#334155', fontSize: 11 }} />
                        <YAxis tick={{ fill: '#475569', fontSize: 11 }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        {Array.from(
                          new Set(
                            analytics.monthlySeriesDynamic.flatMap((p) => Object.keys(p.byYear).map(Number)),
                          ),
                        )
                          .sort((a, b) => a - b)
                          .map((yr, idx) => (
                            <Line
                              key={yr}
                              type="monotone"
                              dataKey={`y_${yr}`}
                              name={`Año ${yr} Mensual`}
                              stroke={YEAR_COLORS[idx % YEAR_COLORS.length]}
                              strokeWidth={2.5}
                            />
                          ))}
                      </LineChart>
                    </ResponsiveContainer>
                  )}

                  {slideIdx === 5 && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-4">
                        <SlideKpi
                          label="Especialidades con Demanda"
                          value={String(specialtySummaryRows.length)}
                        />
                        <SlideKpi
                          label="Especialidad Principal"
                          value={specialtySummaryRows[0]?.especialidad.slice(0, 16) || '–'}
                        />
                        <SlideKpi
                          label="Total Citas Consolidadas"
                          value={fmtInt(analytics.totalAppointmentsAllYears)}
                          accent="text-blue-700"
                        />
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                              <th className="text-left px-3 py-2">Especialidad</th>
                              {years.map((yr) => (
                                <th key={yr} className="text-right px-3 py-2">Año {yr}</th>
                              ))}
                              <th className="text-right px-3 py-2">Total Citas</th>
                              <th className="text-right px-3 py-2">% Participación</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-blue-100">
                            {specialtySummaryRows.slice(0, 8).map((r, idx) => (
                              <tr key={r.especialidad} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                                <td className="px-3 py-1.5 font-medium text-slate-900">{r.especialidad}</td>
                                {years.map((yr) => {
                                  const yrVal =
                                    analytics.byYearData[yr]?.totals.specialties[
                                      r.especialidad as keyof typeof analytics.consolidatedAllYears.totals.specialties
                                    ] ?? 0;
                                  return (
                                    <td key={yr} className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                                      {fmtInt(yrVal)}
                                    </td>
                                  );
                                })}
                                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-blue-800 font-bold">
                                  {fmtInt(r.total)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                                  {r.share.toFixed(1)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Slide Footer / Controls */}
            <div className="flex items-center justify-between border-t border-blue-100 bg-slate-50 px-6 sm:px-8 py-3.5">
              <p className="text-xs text-slate-500">
                Usa las flechas del teclado (← / →) o los botones para avanzar en la presentación
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={slideIdx === 0}
                  onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-slate-800 text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={slideIdx === totalSlides - 1}
                  onClick={() => setSlideIdx((i) => Math.min(totalSlides - 1, i + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  Siguiente
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const SlideKpi: React.FC<{ label: string; value: string; accent?: string }> = ({
  label,
  value,
  accent = 'text-slate-900',
}) => (
  <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4">
    <span className="block text-xs text-blue-800 font-medium">{label}</span>
    <span className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 block ${accent}`}>
      {value}
    </span>
  </div>
);
