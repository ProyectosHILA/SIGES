import React from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CalendarRange,
  FileSpreadsheet,
  FolderUp,
  Presentation,
  TableProperties,
  Users,
} from 'lucide-react';
import { AppView, SPECIALTIES } from '../types/analytics';
import { ConsolidatedAnalytics } from '../lib/analyticsEngine';

interface ModuleHubViewProps {
  analytics: ConsolidatedAnalytics;
  institutionName: string;
  onNavigate: (view: AppView) => void;
}

interface ModuleCardConfig {
  id: AppView;
  title: string;
  kicker: string;
  description: string;
  metricLabel: string;
  metricValue: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ModuleHubView: React.FC<ModuleHubViewProps> = ({
  analytics,
  institutionName,
  onNavigate,
}) => {
  const fmt = (v: number) => Math.round(v).toLocaleString('es-CO');
  const yearsLabel =
    analytics.availableYears.length > 0 ? analytics.availableYears.join(' · ') : 'Sin archivos aún';
  const activeSpecialtiesCount = SPECIALTIES.filter(
    (s) => (analytics.consolidatedAllYears.totals.specialties[s] ?? 0) > 0,
  ).length;

  const modules: ModuleCardConfig[] = [
    {
      id: 'dashboard',
      title: 'Dashboard Analítico (15 Gráficos)',
      kicker: 'Visualización Avanzada',
      description:
        'Explora 15 tarjetas con diferentes tipos de gráficos calculados únicamente sobre tus archivos cargados por EPS, especialidad y mes.',
      metricLabel: 'Gráficos activos',
      metricValue: '15 modelos',
      icon: BarChart3,
    },
    {
      id: 'resumen_eps',
      title: 'Resumen_EPS',
      kicker: 'Consolidado Ejecutivo',
      description:
        'Tabla tipo Excel consolidada por asegurador / EPS con totales, variaciones, participación y proyección de capacidad.',
      metricLabel: 'EPS consolidadas',
      metricValue: `${analytics.resumenEps.rows.length} EPS`,
      icon: TableProperties,
    },
    {
      id: 'datos_anuales',
      title: 'Matrices por Año y Especialidad',
      kicker: 'Tablas Digitalizadas',
      description:
        'Matrices completas de las 18 especialidades por EPS organizadas dinámicamente según los años detectados en tus documentos.',
      metricLabel: 'Citas acumuladas',
      metricValue: fmt(analytics.totalAppointmentsAllYears),
      icon: FileSpreadsheet,
    },
    {
      id: 'cupos_2027',
      title: 'Proyección de Cupos',
      kicker: 'Planeación de Demanda',
      description:
        'Matrices de cupos anuales y mensuales calculadas desde tus documentos activos con porcentaje de crecimiento configurable por EPS.',
      metricLabel: 'Cupo proyectado',
      metricValue: fmt(analytics.cupos2027Anual.totals.total),
      icon: CalendarRange,
    },
    {
      id: 'especialistas_2027',
      title: 'Capacidad de Especialistas',
      kicker: 'Talento Humano',
      description:
        'Cálculo de citas por día hábil, minutos por consulta editables, horas anuales requeridas y especialistas Tiempo Completo.',
      metricLabel: 'Especialidades activas',
      metricValue: `${activeSpecialtiesCount} / ${SPECIALTIES.length}`,
      icon: Users,
    },
    {
      id: 'calendario_especialistas',
      title: 'Calendario y Horas por Especialista',
      kicker: 'Control Mensual y Diario',
      description:
        'Visualiza en calendario y tabla organizada cuántas horas realizó cada especialista por mes, día y especialidad, con filtro individual.',
      metricLabel: 'Vista calendario',
      metricValue: 'Mes y Día',
      icon: CalendarDays,
    },
    {
      id: 'informes',
      title: 'Informes y Presentación',
      kicker: 'Estilo PowerPoint · PDF / Word',
      description:
        'Genera una presentación ejecutiva interactiva filtrable por mes sobre tus archivos activos y exporta a PDF o Word (.docx).',
      metricLabel: 'Diapositivas ejecutivas',
      metricValue: '6 láminas',
      icon: Presentation,
    },
    {
      id: 'gestion_documental',
      title: 'Gestión Documental Excel',
      kicker: 'Carga Columna1–26',
      description:
        'Sube tus archivos Excel (citas atendidas en Columna L), habilita o deshabilita lotes y suma estadísticas acumulativas en tiempo real.',
      metricLabel: 'Documentos habilitados',
      metricValue: `${analytics.enabledBatchesCount} / ${analytics.totalBatchesCount}`,
      icon: FolderUp,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Executive Header Hero */}
      <section className="bg-gradient-to-br from-white via-blue-50/50 to-sky-50/70 border border-blue-200 rounded-2xl p-7 lg:p-9 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-blue-700">
              {institutionName} · Sincronización en la nube
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Centro de Inteligencia Asistencial y Tablas Digitalizadas
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Sube tus archivos Excel de 26 columnas en Gestión Documental para organizarlos
              automáticamente por las fechas de atención de la Columna L, consultar tablas, gráficos e informes
              construidos exclusivamente con tus documentos activos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('gestion_documental')}
              className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderUp className="w-4 h-4" />
              Cargar Excel en Gestor Documental
            </button>
          </div>
        </div>

        {/* 4-column executive KPI strip based strictly on uploaded files */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-6 border-t border-blue-200/80">
          <div className="space-y-1">
            <span className="text-xs text-slate-500">Total citas cargadas</span>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {fmt(analytics.totalAppointmentsAllYears)}
            </p>
            <span className="text-xs text-slate-500">
              Años detectados: {yearsLabel}
            </span>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-slate-500">EPS / pagadores activos</span>
            <p className="text-2xl font-bold text-blue-700 font-mono tabular-nums">
              {analytics.epsList.length}
            </p>
            <span className="text-xs text-slate-500 truncate block">
              {analytics.consolidatedAllYears.rows[0]?.eps ?? 'Sin registros'}
            </span>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-slate-500">Especialidades activas</span>
            <p className="text-2xl font-bold text-blue-900 font-mono tabular-nums">
              {activeSpecialtiesCount} / {SPECIALTIES.length}
            </p>
            <span className="text-xs text-slate-500">
              {fmt(analytics.totalRawRowsAllYears)} filas procesadas
            </span>
          </div>
          <div className="space-y-1">
            <span className="text-xs text-slate-500">Documentos habilitados</span>
            <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
              {analytics.enabledBatchesCount} / {analytics.totalBatchesCount}
            </p>
            <span className="text-xs text-slate-500">
              Lotes en Gestor Documental
            </span>
          </div>
        </div>
      </section>

      {/* Large Module Cards Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Módulos del Sistema
            </h2>
            <p className="text-xs text-slate-500">
              Selecciona un módulo para consultar tablas tipo Excel, gráficos o informes gerenciales
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className="group text-left bg-white hover:bg-blue-50/40 border border-blue-200/80 hover:border-blue-500 rounded-2xl p-6 min-h-[210px] flex flex-col justify-between transition-all duration-150 hover:-translate-y-0.5 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 group-hover:bg-blue-700 group-hover:text-white transition-colors shrink-0">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-medium text-blue-700/80">
                      {mod.kicker}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-800 transition-colors">
                      {mod.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-5 mt-5 border-t border-blue-100">
                  <div>
                    <span className="block text-[11px] text-slate-500">{mod.metricLabel}</span>
                    <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
                      {mod.metricValue}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 group-hover:translate-x-1 transition-transform">
                    Abrir módulo
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
