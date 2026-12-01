import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Funnel,
  FunnelChart,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { ConsolidatedAnalytics } from '../lib/analyticsEngine';
import { DEFAULT_SPECIALTY_MINUTES, MONTHS_ES, SPECIALTIES } from '../types/analytics';

interface Dashboard15ChartsProps {
  analytics: ConsolidatedAnalytics;
  monthFilter: number | 'all';
  onMonthFilterChange: (month: number | 'all') => void;
  onGoToDocuments?: () => void;
}

const BLUE_PALETTE = [
  '#0284C7',
  '#2563EB',
  '#1D4ED8',
  '#38BDF8',
  '#1E40AF',
  '#0D9488',
  '#3B82F6',
  '#4F46E5',
  '#0369A1',
  '#60A5FA',
];

const YEAR_COLORS = ['#0284C7', '#1D4ED8', '#0D9488', '#4F46E5'];

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #BFDBFE',
  borderRadius: '8px',
  color: '#0F172A',
  fontSize: '12px',
  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
};

const fmtInt = (v: unknown) => Number(v ?? 0).toLocaleString('es-CO');

export const Dashboard15Charts: React.FC<Dashboard15ChartsProps> = ({
  analytics,
  monthFilter,
  onMonthFilterChange,
  onGoToDocuments,
}) => {
  const [selectedEps, setSelectedEps] = useState<string>('all');

  const years = analytics.availableYears;

  const filteredConsolidatedRows = useMemo(() => {
    const base =
      selectedEps === 'all'
        ? analytics.consolidatedAllYears.rows
        : analytics.consolidatedAllYears.rows.filter((r) => r.eps === selectedEps);
    return base.slice(0, 8);
  }, [analytics.consolidatedAllYears.rows, selectedEps]);

  const shortEps = (name: string) => (name.length > 14 ? `${name.slice(0, 12)}…` : name);
  const shortSpec = (name: string) => (name.length > 16 ? `${name.slice(0, 14)}…` : name);

  // 1. Grouped Bar Data by EPS across detected years
  const groupedBarData = useMemo(() => {
    return filteredConsolidatedRows.map((r) => {
      const entry: Record<string, string | number> = {
        name: shortEps(r.eps),
        fullName: r.eps,
        Total: r.total,
      };
      for (const yr of years) {
        const yrRow = analytics.byYearData[yr]?.rows.find((x) => x.eps === r.eps);
        entry[`y_${yr}`] = yrRow?.total ?? 0;
      }
      return entry;
    });
  }, [filteredConsolidatedRows, years, analytics.byYearData]);

  // 2. Stacked Horizontal Bar by Clinical Group
  const stackedHorizontalData = useMemo(() => {
    const pedSet = new Set(['Pediatría', 'Medicina familiar', 'Psicología', 'Nutrición y dietética']);
    const surgSet = new Set([
      'Cirugía pediátrica',
      'Cirugía plástica',
      'Neurocirugía',
      'Ortopedia y traumatología',
      'Oftalmología',
      'Otorrinolaringología',
    ]);
    return filteredConsolidatedRows.slice(0, 7).map((r) => {
      let atencionBase = 0;
      let quirurgicas = 0;
      let subespecialidades = 0;
      for (const s of SPECIALTIES) {
        const val = r.specialties[s] ?? 0;
        if (pedSet.has(s)) atencionBase += val;
        else if (surgSet.has(s)) quirurgicas += val;
        else subespecialidades += val;
      }
      return {
        name: shortEps(r.eps),
        'Atención Base': atencionBase,
        Quirúrgicas: quirurgicas,
        Subespecialidades: subespecialidades,
      };
    });
  }, [filteredConsolidatedRows]);

  // 3 & 4. Dynamic Monthly Series (one series per actual year present in uploaded batches)
  const dynamicTrendYears = useMemo(() => {
    const s = new Set<number>();
    for (const pt of analytics.monthlySeriesDynamic) {
      for (const yrStr of Object.keys(pt.byYear)) {
        s.add(Number(yrStr));
      }
    }
    return Array.from(s).sort((a, b) => a - b);
  }, [analytics.monthlySeriesDynamic]);

  const monthlyLineData = useMemo(() => {
    return analytics.monthlySeriesDynamic.map((pt) => {
      const row: Record<string, string | number> = {
        monthShort: pt.monthShort,
        Total: pt.total,
        Acumulado: pt.acumulado,
      };
      for (const yr of dynamicTrendYears) {
        row[`y_${yr}`] = pt.byYear[yr] ?? 0;
        row[`cum_${yr}`] = pt.cumByYear[yr] ?? 0;
      }
      return row;
    });
  }, [analytics.monthlySeriesDynamic, dynamicTrendYears]);

  // 5. Pie EPS Share
  const pieEpsData = useMemo(
    () =>
      analytics.consolidatedAllYears.rows
        .filter((r) => r.total > 0)
        .slice(0, 7)
        .map((r) => ({
          name: shortEps(r.eps),
          value: r.total,
        })),
    [analytics.consolidatedAllYears.rows],
  );

  // 6. Donut Clinical Groups Share
  const donutGroupData = useMemo(() => {
    const pedSet = new Set(['Pediatría', 'Medicina familiar', 'Psicología', 'Nutrición y dietética']);
    const surgSet = new Set([
      'Cirugía pediátrica',
      'Cirugía plástica',
      'Neurocirugía',
      'Ortopedia y traumatología',
      'Oftalmología',
      'Otorrinolaringología',
    ]);
    let base = 0;
    let quir = 0;
    let sub = 0;
    for (const s of SPECIALTIES) {
      const val = analytics.consolidatedAllYears.totals.specialties[s] ?? 0;
      if (pedSet.has(s)) base += val;
      else if (surgSet.has(s)) quir += val;
      else sub += val;
    }
    return [
      { name: 'Atención Base', value: base },
      { name: 'Quirúrgicas', value: quir },
      { name: 'Subespecialidades', value: sub },
    ].filter((x) => x.value > 0);
  }, [analytics.consolidatedAllYears.totals]);

  // 7. Combo Pareto (EPS Volume + Cumulative %)
  const comboParetoData = useMemo(() => {
    const total = Math.max(1, analytics.totalAppointmentsAllYears);
    let running = 0;
    return filteredConsolidatedRows.map((r) => {
      running += r.total;
      return {
        name: shortEps(r.eps),
        citas: r.total,
        acumPct: Number(((running / total) * 100).toFixed(1)),
      };
    });
  }, [filteredConsolidatedRows, analytics.totalAppointmentsAllYears]);

  // Specialty breakdown derived strictly from uploaded files
  const specialtyStats = useMemo(() => {
    const tot = analytics.consolidatedAllYears.totals;
    return SPECIALTIES.map((spec) => {
      const count = tot.specialties[spec] ?? 0;
      const min = DEFAULT_SPECIALTY_MINUTES[spec] ?? 20;
      const horas = (count * min) / 60;
      const tc = horas / 1920;
      return {
        especialidad: spec,
        count,
        horas,
        tc,
      };
    }).sort((a, b) => b.count - a.count);
  }, [analytics.consolidatedAllYears.totals]);

  // 8. Radar (Top 8 Specialties)
  const radarData = useMemo(
    () =>
      specialtyStats.slice(0, 8).map((r) => ({
        subject: shortSpec(r.especialidad),
        Citas: r.count,
        Horas: Math.round(r.horas),
      })),
    [specialtyStats],
  );

  // 9. Treemap (Active Specialties)
  const treemapData = useMemo(
    () =>
      specialtyStats
        .filter((r) => r.count > 0)
        .map((r, i) => ({
          name: r.especialidad,
          size: r.count,
          fill: BLUE_PALETTE[i % BLUE_PALETTE.length],
        })),
    [specialtyStats],
  );

  // 10. Scatter / Bubble (Horas vs Citas)
  const scatterData = useMemo(
    () =>
      specialtyStats
        .filter((r) => r.count > 0)
        .map((r) => ({
          name: r.especialidad,
          x: Math.round(r.horas),
          y: r.count,
          z: Math.max(60, r.count),
        })),
    [specialtyStats],
  );

  // 11. Heatmap Matrix (EPS × Specialty strictly from uploaded batches)
  const heatmapInfo = useMemo(() => {
    const topSpecs = specialtyStats
      .filter((s) => s.count > 0)
      .slice(0, 7)
      .map((s) => s.especialidad);
    const rows = analytics.consolidatedAllYears.rows.slice(0, 6);
    let maxCell = 1;
    for (const r of rows) {
      for (const s of topSpecs) {
        if ((r.specialties[s] ?? 0) > maxCell) maxCell = r.specialties[s];
      }
    }
    return { topSpecs, rows, maxCell };
  }, [analytics.consolidatedAllYears.rows, specialtyStats]);

  // 12. Monthly Total Bar Chart
  const monthlyTotalsData = useMemo(
    () =>
      analytics.monthlySeriesDynamic.map((m) => ({
        name: m.monthShort,
        citas: m.total,
      })),
    [analytics.monthlySeriesDynamic],
  );

  // 13. Funnel Chart (Top 6 Specialties)
  const funnelData = useMemo(
    () =>
      specialtyStats
        .filter((r) => r.count > 0)
        .slice(0, 6)
        .map((r, i) => ({
          name: shortSpec(r.especialidad),
          value: r.count,
          fill: BLUE_PALETTE[i % BLUE_PALETTE.length],
        })),
    [specialtyStats],
  );

  // 14. Radial Bar Chart (Hours / TC capacity across top 6 specialties)
  const radialData = useMemo(
    () =>
      specialtyStats
        .filter((r) => r.count > 0)
        .slice(0, 6)
        .map((r, i) => ({
          name: shortSpec(r.especialidad),
          horas: Math.round(r.horas),
          fill: BLUE_PALETTE[i % BLUE_PALETTE.length],
        })),
    [specialtyStats],
  );

  // 15. Lollipop Share % per EPS
  const lollipopData = useMemo(() => {
    const total = Math.max(1, analytics.totalAppointmentsAllYears);
    return analytics.consolidatedAllYears.rows.slice(0, 8).map((r) => ({
      eps: shortEps(r.eps),
      sharePct: Number(((r.total / total) * 100).toFixed(1)),
    }));
  }, [analytics.consolidatedAllYears.rows, analytics.totalAppointmentsAllYears]);

  const hasData = analytics.totalAppointmentsAllYears > 0;

  if (!hasData) {
    return (
      <div className="bg-white border border-blue-200 rounded-2xl p-12 text-center space-y-4 shadow-xs">
        <h2 className="text-xl font-semibold text-slate-900">
          Dashboard de 15 Gráficos esperando tus archivos
        </h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Sube y habilita al menos un archivo Excel en Gestión Documental para visualizar las 15
          tarjetas analíticas organizadas automáticamente por las fechas de atención de la Columna L.
        </p>
        {onGoToDocuments && (
          <button
            type="button"
            onClick={onGoToDocuments}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
          >
            Ir a Gestión Documental
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Dashboard Gerencial · 15 Modelos de Visualización
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Datos reales de tus archivos habilitados ({analytics.enabledBatchesCount} lotes ·{' '}
            {analytics.totalAppointmentsAllYears.toLocaleString('es-CO')} citas · Años:{' '}
            {years.join(', ')})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs text-slate-700 flex items-center gap-2 font-medium">
            <span>Mes:</span>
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

          <label className="text-xs text-slate-700 flex items-center gap-2 font-medium">
            <span>EPS:</span>
            <select
              value={selectedEps}
              onChange={(e) => setSelectedEps(e.target.value)}
              className="bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Todas las EPS</option>
              {analytics.epsList.map((eps) => (
                <option key={eps} value={eps}>
                  {eps}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 15 Chart Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* 01. Barras Verticales Agrupadas por Año Cargado */}
        <ChartCard index="01" title="Volumen de Citas por EPS (según años cargados)" kind="Barras Agrupadas">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={groupedBarData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {years.map((yr, idx) => (
                <Bar
                  key={yr}
                  dataKey={`y_${yr}`}
                  name={String(yr)}
                  fill={YEAR_COLORS[idx % YEAR_COLORS.length]}
                  radius={[3, 3, 0, 0]}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 02. Barras Horizontales Apiladas */}
        <ChartCard index="02" title="Citas por EPS y Grupo Clínico" kind="Barras Apiladas Horizontales">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart
              data={stackedHorizontalData}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis type="number" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis type="category" dataKey="name" width={82} tick={{ fill: '#334155', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Atención Base" stackId="a" fill="#38BDF8" />
              <Bar dataKey="Quirúrgicas" stackId="a" fill="#2563EB" />
              <Bar dataKey="Subespecialidades" stackId="a" fill="#1E3A8A" radius={[0, 3, 3, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 03. Líneas Múltiples Mensuales (Solo años presentes) */}
        <ChartCard index="03" title="Evolución Mensual de Citas (Ene–Dic)" kind="Líneas Comparativas">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={monthlyLineData} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis dataKey="monthShort" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {dynamicTrendYears.map((yr, idx) => (
                <Line
                  key={yr}
                  type="monotone"
                  dataKey={`y_${yr}`}
                  name={`Año ${yr}`}
                  stroke={YEAR_COLORS[idx % YEAR_COLORS.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 04. Área Acumulada Suave */}
        <ChartCard index="04" title="Curva Acumulada Mensual por Año" kind="Área Suavizada">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={monthlyLineData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis dataKey="monthShort" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {dynamicTrendYears.map((yr, idx) => (
                <Area
                  key={yr}
                  type="monotone"
                  dataKey={`cum_${yr}`}
                  name={`Acum. ${yr}`}
                  stroke={YEAR_COLORS[idx % YEAR_COLORS.length]}
                  fill={YEAR_COLORS[idx % YEAR_COLORS.length]}
                  fillOpacity={0.22}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 05. Pie Chart */}
        <ChartCard index="05" title="Participación de Citas por EPS" kind="Gráfico Circular">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie
                data={pieEpsData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {pieEpsData.map((_, i) => (
                  <Cell key={i} fill={BLUE_PALETTE[i % BLUE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 06. Donut Chart */}
        <ChartCard index="06" title="Distribución por Grupo de Especialidades" kind="Gráfico de Anillo">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie
                data={donutGroupData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={80}
                paddingAngle={2}
              >
                {donutGroupData.map((_, i) => (
                  <Cell key={i} fill={BLUE_PALETTE[(i + 1) % BLUE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 07. Combo Dual Axis Pareto */}
        <ChartCard index="07" title="Volumen por EPS vs % Acumulado (Pareto)" kind="Combinado Barras + Línea">
          <ResponsiveContainer width="100%" height={240}>
            <ComposedChart data={comboParetoData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis yAxisId="left" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                tick={{ fill: '#0284C7', fontSize: 10 }}
                unit="%"
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                yAxisId="left"
                dataKey="citas"
                name="Total citas"
                fill="#1D4ED8"
                radius={[3, 3, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="acumPct"
                name="% Acum."
                stroke="#0284C7"
                strokeWidth={2.5}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 08. Radar Chart */}
        <ChartCard index="08" title="Perfil Top 8 Especialidades (Citas vs Horas)" kind="Gráfico Radar">
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart data={radarData} outerRadius={78}>
              <PolarGrid stroke="rgba(148,163,184,0.35)" />
              <PolarAngleAxis dataKey="subject" tick={{ fill: '#334155', fontSize: 9 }} />
              <PolarRadiusAxis tick={{ fill: '#64748B', fontSize: 9 }} />
              <Radar name="Citas" dataKey="Citas" stroke="#1D4ED8" fill="#2563EB" fillOpacity={0.35} />
              <Radar name="Horas" dataKey="Horas" stroke="#0284C7" fill="#38BDF8" fillOpacity={0.25} />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </RadarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 09. Treemap */}
        <ChartCard index="09" title="Peso Relativo de Especialidades Activas" kind="Treemap Jerárquico">
          <ResponsiveContainer width="100%" height={240}>
            <Treemap
              data={treemapData}
              dataKey="size"
              aspectRatio={4 / 3}
              stroke="#FFFFFF"
              fill="#1E40AF"
            >
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
            </Treemap>
          </ResponsiveContainer>
        </ChartCard>

        {/* 10. Scatter / Bubble */}
        <ChartCard index="10" title="Horas de Consulta vs Volumen de Citas" kind="Dispersión / Burbujas">
          <ResponsiveContainer width="100%" height={240}>
            <ScatterChart margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis
                type="number"
                dataKey="x"
                name="Horas"
                tick={{ fill: '#475569', fontSize: 10 }}
              />
              <YAxis
                type="number"
                dataKey="y"
                name="Citas"
                tick={{ fill: '#475569', fontSize: 10 }}
              />
              <ZAxis type="number" dataKey="z" range={[60, 420]} name="Volumen" />
              <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} />
              <Scatter name="Especialidades" data={scatterData} fill="#2563EB" fillOpacity={0.78} />
            </ScatterChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 11. Heatmap Matrix */}
        <ChartCard index="11" title="Intensidad de Demanda EPS × Especialidad" kind="Mapa de Calor (Heatmap)">
          <div className="h-[240px] overflow-auto">
            <table className="w-full text-[10px] border-collapse">
              <thead>
                <tr>
                  <th className="text-left text-slate-600 font-semibold pb-1.5 pr-2">EPS</th>
                  {heatmapInfo.topSpecs.map((s) => (
                    <th key={s} className="text-center text-slate-600 font-semibold pb-1.5 px-1">
                      {s.slice(0, 7)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatmapInfo.rows.map((r) => (
                  <tr key={r.eps}>
                    <td className="text-slate-900 font-medium py-1 pr-2 whitespace-nowrap">
                      {shortEps(r.eps)}
                    </td>
                    {heatmapInfo.topSpecs.map((s) => {
                      const val = r.specialties[s] ?? 0;
                      const ratio = val / heatmapInfo.maxCell;
                      const alpha = val > 0 ? Math.max(0.12, Math.min(0.95, ratio)) : 0.04;
                      const darkText = alpha < 0.55;
                      return (
                        <td key={s} className="p-0.5">
                          <div
                            title={`${r.eps} · ${s}: ${fmtInt(val)}`}
                            style={{ backgroundColor: `rgba(29, 78, 216, ${alpha.toFixed(2)})` }}
                            className={`h-7 rounded flex items-center justify-center font-mono tabular-nums text-[10px] font-medium ${
                              darkText ? 'text-blue-950' : 'text-white'
                            }`}
                          >
                            {val > 0 ? val : '–'}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>

        {/* 12. Monthly Volume Bar Chart */}
        <ChartCard index="12" title="Total de Citas por Mes (Consolidado)" kind="Barras Mensuales">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={monthlyTotalsData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" />
              <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 10 }} />
              <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Bar dataKey="citas" name="Citas del mes" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 13. Funnel Chart */}
        <ChartCard index="13" title="Concentración Top 6 Especialidades" kind="Gráfico de Embudo">
          <ResponsiveContainer width="100%" height={240}>
            <FunnelChart>
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
              <Funnel dataKey="value" data={funnelData} isAnimationActive={false}>
                <LabelList
                  position="right"
                  fill="#0F172A"
                  stroke="none"
                  dataKey="name"
                  fontSize={10}
                />
              </Funnel>
            </FunnelChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 14. Radial Bar Chart */}
        <ChartCard index="14" title="Horas Asistenciales Estimadas (Top 6)" kind="Gráfico Radial Polar">
          <ResponsiveContainer width="100%" height={240}>
            <RadialBarChart
              cx="45%"
              cy="50%"
              innerRadius="22%"
              outerRadius="92%"
              barSize={12}
              data={radialData}
            >
              <RadialBar background={{ fill: '#EFF6FF' }} dataKey="horas" />
              <Legend
                iconSize={9}
                layout="vertical"
                verticalAlign="middle"
                align="right"
                wrapperStyle={{ fontSize: 10 }}
              />
              <Tooltip contentStyle={tooltipStyle} formatter={fmtInt} />
            </RadialBarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 15. Lollipop Share % Chart */}
        <ChartCard index="15" title="Participación % por Asegurador / EPS" kind="Indicador Lollipop">
          <div className="h-[240px] flex flex-col justify-center space-y-2.5 px-1 overflow-y-auto">
            {lollipopData.map((item) => {
              const maxShare = Math.max(25, ...lollipopData.map((d) => d.sharePct));
              const widthPct = Math.min(100, (item.sharePct / maxShare) * 100);
              return (
                <div key={item.eps} className="grid grid-cols-[100px_1fr_54px] items-center gap-2 text-xs">
                  <span className="text-slate-700 font-medium truncate">{item.eps}</span>
                  <div className="h-2 bg-blue-50 rounded-full relative flex items-center">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-1.5 rounded-full bg-blue-600"
                    />
                    <span
                      style={{ left: `calc(${widthPct}% - 5px)` }}
                      className="absolute w-2.5 h-2.5 rounded-full border-2 border-white bg-blue-700"
                    />
                  </div>
                  <span className="text-right font-mono tabular-nums font-semibold text-blue-800">
                    {item.sharePct}%
                  </span>
                </div>
              );
            })}
          </div>
        </ChartCard>
      </div>
    </div>
  );
};

interface ChartCardProps {
  index: string;
  title: string;
  kind: string;
  children: React.ReactNode;
}

const ChartCard: React.FC<ChartCardProps> = ({ index, title, kind, children }) => (
  <article className="bg-white border border-blue-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-xs">
    <header className="mb-3 space-y-0.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-blue-700 font-medium">
        <span>{index}. {kind}</span>
      </div>
      <h3 className="text-sm font-semibold text-slate-900 leading-snug">{title}</h3>
    </header>
    <div>{children}</div>
  </article>
);
