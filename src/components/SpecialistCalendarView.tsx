import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, Download, FilterX, Search, Users } from 'lucide-react';
import { exportTableToExcel } from '../lib/excelIngestion';
import {
  DEFAULT_SPECIALTY_MINUTES,
  DocumentBatch,
  MONTHS_ES,
  MONTHS_SHORT_ES,
  WorkspaceSettings,
} from '../types/analytics';

interface SpecialistCalendarViewProps {
  batches: DocumentBatch[];
  settings: WorkspaceSettings;
  onGoToDocuments?: () => void;
}

interface MonthBreakdown {
  appointments: number;
  hours: number;
  activeDays: number;
  days: Record<number, number>;
}

interface AggregatedSpecialistRow {
  specialist: string;
  specialty: string;
  appointments: number;
  minutesPerConsult: number;
  hours: number;
  activeDays: number;
  activeMonths: number;
  avgHoursPerActiveDay: number;
  avgHoursPerActiveMonth: number;
  days: Record<number, number>; // dayOfMonth -> appointments (used in single-month mode)
  months: Record<number, MonthBreakdown>; // month (1..12) -> breakdown
}

interface DayCellSummary {
  day: number;
  appointments: number;
  hours: number;
  specialistsCount: number;
  details: Array<{
    specialist: string;
    specialty: string;
    appointments: number;
    minutesPerConsult: number;
    hours: number;
  }>;
}

interface MonthCellSummary {
  month: number;
  monthName: string;
  monthShort: string;
  appointments: number;
  hours: number;
  activeDays: number;
  specialistsCount: number;
}

interface YearSummaryRow {
  year: number;
  monthsWithData: number;
  activeDays: number;
  uniqueSpecialists: number;
  uniqueSpecialties: number;
  appointments: number;
  hours: number;
  avgHoursPerMonth: number;
  avgHoursPerDay: number;
}

const WEEKDAYS_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const fmtInt = (v: number) => Math.round(v).toLocaleString('es-CO');
const fmtHours = (v: number) =>
  v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const SpecialistCalendarView: React.FC<SpecialistCalendarViewProps> = ({
  batches,
  settings,
  onGoToDocuments,
}) => {
  const enabledBatches = useMemo(() => batches.filter((b) => b.enabled), [batches]);

  const availableYears = useMemo(() => {
    const yrs = Array.from(new Set(enabledBatches.map((b) => b.year))).sort((a, b) => a - b);
    return yrs;
  }, [enabledBatches]);

  const [selectedYear, setSelectedYear] = useState<number>(
    () => availableYears[availableYears.length - 1] ?? 2025,
  );
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(1);
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('all');
  const [selectedSpecialist, setSelectedSpecialist] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  // Sync selectedYear & selectedMonth cleanly when uploaded batches change
  useEffect(() => {
    if (availableYears.length === 0) return;
    const validYear = availableYears.includes(selectedYear)
      ? selectedYear
      : availableYears[availableYears.length - 1];
    if (validYear !== selectedYear) {
      setSelectedYear(validYear);
    }

    if (selectedMonth === 'all') {
      return;
    }

    const monthsInYear = Array.from(
      new Set(enabledBatches.filter((b) => b.year === validYear).map((b) => b.month)),
    ).sort((a, b) => a - b);

    if (monthsInYear.length > 0 && !monthsInYear.includes(selectedMonth)) {
      setSelectedMonth(monthsInYear[0]);
      setSelectedDay(null);
    }
  }, [availableYears, enabledBatches, selectedYear, selectedMonth]);

  const isAnnualMode = selectedMonth === 'all';

  const firstActiveMonthInYear = useMemo(() => {
    const monthsInYear = Array.from(
      new Set(enabledBatches.filter((b) => b.year === selectedYear).map((b) => b.month)),
    ).sort((a, b) => a - b);
    return monthsInYear[0] ?? 1;
  }, [enabledBatches, selectedYear]);

  // All specialist rows for selected Year + (Month or All Year) across enabled batches
  const periodBatches = useMemo(
    () =>
      enabledBatches.filter(
        (b) => b.year === selectedYear && (isAnnualMode || b.month === selectedMonth),
      ),
    [enabledBatches, selectedYear, isAnnualMode, selectedMonth],
  );

  const hasSpecialistDataInPeriod = useMemo(
    () => periodBatches.some((b) => Array.isArray(b.specialistRows) && b.specialistRows.length > 0),
    [periodBatches],
  );

  const baseSpecialistRows = useMemo<AggregatedSpecialistRow[]>(() => {
    const map = new Map<
      string,
      {
        specialist: string;
        specialty: string;
        appointments: number;
        days: Record<number, number>;
        monthDays: Record<number, Record<number, number>>;
        monthAppointments: Record<number, number>;
      }
    >();

    for (const batch of periodBatches) {
      for (const sr of batch.specialistRows ?? []) {
        const key = `${sr.specialist}|||${sr.specialty}`;
        let acc = map.get(key);
        if (!acc) {
          acc = {
            specialist: sr.specialist,
            specialty: sr.specialty,
            appointments: 0,
            days: {},
            monthDays: {},
            monthAppointments: {},
          };
          map.set(key, acc);
        }
        acc.appointments += sr.appointments;
        acc.monthAppointments[batch.month] =
          (acc.monthAppointments[batch.month] ?? 0) + sr.appointments;

        if (!acc.monthDays[batch.month]) {
          acc.monthDays[batch.month] = {};
        }

        for (const [dk, dv] of Object.entries(sr.days ?? {})) {
          const dNum = Number(dk);
          if (dNum >= 1 && dNum <= 31 && dv > 0) {
            acc.days[dNum] = (acc.days[dNum] ?? 0) + dv;
            acc.monthDays[batch.month][dNum] = (acc.monthDays[batch.month][dNum] ?? 0) + dv;
          }
        }
      }
    }

    return Array.from(map.values())
      .map((item) => {
        const minutesPerConsult =
          settings.specialtyMinutes[item.specialty] ??
          DEFAULT_SPECIALTY_MINUTES[item.specialty as keyof typeof DEFAULT_SPECIALTY_MINUTES] ??
          20;
        const hours = (item.appointments * minutesPerConsult) / 60;

        const months: Record<number, MonthBreakdown> = {};
        let totalActiveDays = 0;
        let activeMonths = 0;

        for (let m = 1; m <= 12; m++) {
          const mApps = item.monthAppointments[m] ?? 0;
          const mDays = item.monthDays[m] ?? {};
          const mActiveDays = Object.keys(mDays).length;
          if (mApps > 0 || mActiveDays > 0) {
            activeMonths += 1;
            totalActiveDays += mActiveDays;
            months[m] = {
              appointments: mApps,
              hours: (mApps * minutesPerConsult) / 60,
              activeDays: mActiveDays,
              days: mDays,
            };
          }
        }

        return {
          specialist: item.specialist,
          specialty: item.specialty,
          appointments: item.appointments,
          days: item.days,
          minutesPerConsult,
          hours,
          activeDays: totalActiveDays,
          activeMonths,
          avgHoursPerActiveDay: totalActiveDays > 0 ? hours / totalActiveDays : 0,
          avgHoursPerActiveMonth: activeMonths > 0 ? hours / activeMonths : 0,
          months,
        };
      })
      .sort(
        (a, b) =>
          a.specialist.localeCompare(b.specialist) || a.specialty.localeCompare(b.specialty),
      );
  }, [periodBatches, settings.specialtyMinutes]);

  const availableSpecialties = useMemo(
    () =>
      Array.from(new Set(baseSpecialistRows.map((r) => r.specialty))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [baseSpecialistRows],
  );

  const availableSpecialists = useMemo(() => {
    const source =
      selectedSpecialty === 'all'
        ? baseSpecialistRows
        : baseSpecialistRows.filter((r) => r.specialty === selectedSpecialty);
    return Array.from(new Set(source.map((r) => r.specialist))).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [baseSpecialistRows, selectedSpecialty]);

  // Reset specialist dropdown if selected specialist isn't present after changing period/specialty
  useEffect(() => {
    if (selectedSpecialist !== 'all' && !availableSpecialists.includes(selectedSpecialist)) {
      setSelectedSpecialist('all');
    }
  }, [availableSpecialists, selectedSpecialist]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return baseSpecialistRows.filter((r) => {
      if (selectedSpecialty !== 'all' && r.specialty !== selectedSpecialty) return false;
      if (selectedSpecialist !== 'all' && r.specialist !== selectedSpecialist) return false;
      if (
        q &&
        !r.specialist.toLowerCase().includes(q) &&
        !r.specialty.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [baseSpecialistRows, selectedSpecialty, selectedSpecialist, searchTerm]);

  // Build calendar day map (1..daysInMonth) for single-month mode
  const numericMonth = typeof selectedMonth === 'number' ? selectedMonth : 1;
  const daysInMonth = new Date(selectedYear, numericMonth, 0).getDate();
  // Monday=0 .. Sunday=6
  const firstDayOffset = (new Date(selectedYear, numericMonth - 1, 1).getDay() + 6) % 7;

  const dayMap = useMemo(() => {
    const map = new Map<number, DayCellSummary>();
    for (let d = 1; d <= daysInMonth; d++) {
      map.set(d, { day: d, appointments: 0, hours: 0, specialistsCount: 0, details: [] });
    }
    if (isAnnualMode) return map;

    for (const r of filteredRows) {
      for (const [dStr, count] of Object.entries(r.days)) {
        const d = Number(dStr);
        const cell = map.get(d);
        if (!cell || count <= 0) continue;
        const hrs = (count * r.minutesPerConsult) / 60;
        cell.appointments += count;
        cell.hours += hrs;
        cell.details.push({
          specialist: r.specialist,
          specialty: r.specialty,
          appointments: count,
          minutesPerConsult: r.minutesPerConsult,
          hours: hrs,
        });
      }
    }

    for (const cell of map.values()) {
      cell.specialistsCount = new Set(cell.details.map((x) => x.specialist)).size;
      cell.details.sort((a, b) => b.hours - a.hours || a.specialist.localeCompare(b.specialist));
    }
    return map;
  }, [filteredRows, daysInMonth, isAnnualMode]);

  const maxDayHours = useMemo(() => {
    let max = 0;
    for (const cell of dayMap.values()) {
      if (cell.hours > max) max = cell.hours;
    }
    return Math.max(1, max);
  }, [dayMap]);

  // Build 12-month summary cards for selectedYear (used in Annual mode)
  const monthlySummaries = useMemo<MonthCellSummary[]>(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      let appointments = 0;
      let hours = 0;
      const dayKeysWithActivity = new Set<number>();
      const specialistsSet = new Set<string>();

      for (const r of filteredRows) {
        const mb = r.months[m];
        if (!mb || mb.appointments <= 0) continue;
        appointments += mb.appointments;
        hours += mb.hours;
        specialistsSet.add(r.specialist);
        for (const [dk, dv] of Object.entries(mb.days)) {
          if (dv > 0) dayKeysWithActivity.add(Number(dk));
        }
      }

      return {
        month: m,
        monthName: MONTHS_ES[idx],
        monthShort: MONTHS_SHORT_ES[idx],
        appointments,
        hours,
        activeDays: dayKeysWithActivity.size,
        specialistsCount: specialistsSet.size,
      };
    });
  }, [filteredRows]);

  const maxMonthHours = useMemo(() => {
    let max = 0;
    for (const m of monthlySummaries) {
      if (m.hours > max) max = m.hours;
    }
    return Math.max(1, max);
  }, [monthlySummaries]);

  // Multi-year "Resumen por Año" across all availableYears (respecting current specialty/specialist/search filters)
  const yearlySummaries = useMemo<YearSummaryRow[]>(() => {
    const q = searchTerm.trim().toLowerCase();

    return availableYears
      .map((yr) => {
        const yrBatches = enabledBatches.filter((b) => b.year === yr);
        const monthsWithDataSet = new Set<number>();
        const activeMonthDaySet = new Set<string>();
        const specialistsSet = new Set<string>();
        const specialtiesSet = new Set<string>();
        let appointments = 0;
        let hours = 0;

        for (const batch of yrBatches) {
          for (const sr of batch.specialistRows ?? []) {
            if (selectedSpecialty !== 'all' && sr.specialty !== selectedSpecialty) continue;
            if (selectedSpecialist !== 'all' && sr.specialist !== selectedSpecialist) continue;
            if (
              q &&
              !sr.specialist.toLowerCase().includes(q) &&
              !sr.specialty.toLowerCase().includes(q)
            ) {
              continue;
            }
            if (sr.appointments <= 0) continue;

            const minutesPerConsult =
              settings.specialtyMinutes[sr.specialty] ??
              DEFAULT_SPECIALTY_MINUTES[
                sr.specialty as keyof typeof DEFAULT_SPECIALTY_MINUTES
              ] ??
              20;

            appointments += sr.appointments;
            hours += (sr.appointments * minutesPerConsult) / 60;
            monthsWithDataSet.add(batch.month);
            specialistsSet.add(sr.specialist);
            specialtiesSet.add(sr.specialty);

            for (const [dk, dv] of Object.entries(sr.days ?? {})) {
              const dNum = Number(dk);
              if (dNum >= 1 && dNum <= 31 && dv > 0) {
                activeMonthDaySet.add(`${batch.month}-${dNum}`);
              }
            }
          }
        }

        const monthsWithData = monthsWithDataSet.size;
        const activeDays = activeMonthDaySet.size;

        return {
          year: yr,
          monthsWithData,
          activeDays,
          uniqueSpecialists: specialistsSet.size,
          uniqueSpecialties: specialtiesSet.size,
          appointments,
          hours,
          avgHoursPerMonth: monthsWithData > 0 ? hours / monthsWithData : 0,
          avgHoursPerDay: activeDays > 0 ? hours / activeDays : 0,
        };
      })
      .filter((row) => row.appointments > 0);
  }, [
    availableYears,
    enabledBatches,
    selectedSpecialty,
    selectedSpecialist,
    searchTerm,
    settings.specialtyMinutes,
  ]);

  // Totals for KPI strip & table (respecting selectedDay if user clicked a day in monthly mode)
  const displayedTableRows = useMemo(() => {
    if (isAnnualMode || selectedDay === null) return filteredRows;
    return filteredRows
      .map((r) => {
        const dayApps = r.days[selectedDay] ?? 0;
        if (dayApps === 0) return null;
        const dayHours = (dayApps * r.minutesPerConsult) / 60;
        return {
          ...r,
          appointments: dayApps,
          hours: dayHours,
          activeDays: 1,
          activeMonths: 1,
          avgHoursPerActiveDay: dayHours,
          avgHoursPerActiveMonth: dayHours,
        };
      })
      .filter((r): r is AggregatedSpecialistRow => r !== null);
  }, [filteredRows, selectedDay, isAnnualMode]);

  const summaryStats = useMemo(() => {
    const totalHours = displayedTableRows.reduce((s, r) => s + r.hours, 0);
    const totalAppointments = displayedTableRows.reduce((s, r) => s + r.appointments, 0);
    const uniqueSpecialists = new Set(displayedTableRows.map((r) => r.specialist)).size;
    const uniqueSpecialties = new Set(displayedTableRows.map((r) => r.specialty)).size;

    if (isAnnualMode) {
      let activeMonthsCount = 0;
      const uniqueYearDays = new Set<string>();
      for (const m of monthlySummaries) {
        if (m.appointments > 0) activeMonthsCount += 1;
      }
      for (const r of displayedTableRows) {
        for (const [mStr, mb] of Object.entries(r.months)) {
          for (const [dStr, dv] of Object.entries(mb.days)) {
            if (dv > 0) uniqueYearDays.add(`${mStr}-${dStr}`);
          }
        }
      }
      const activeDaysCount = uniqueYearDays.size;

      return {
        totalHours,
        totalAppointments,
        uniqueSpecialists,
        uniqueSpecialties,
        activeDaysCount,
        activeMonthsCount,
        avgHoursPerDay: activeDaysCount > 0 ? totalHours / activeDaysCount : 0,
        avgHoursPerMonth: activeMonthsCount > 0 ? totalHours / activeMonthsCount : 0,
      };
    }

    let activeDaysCount = 0;
    if (selectedDay !== null) {
      activeDaysCount = (dayMap.get(selectedDay)?.appointments ?? 0) > 0 ? 1 : 0;
    } else {
      for (const cell of dayMap.values()) {
        if (cell.appointments > 0) activeDaysCount++;
      }
    }

    return {
      totalHours,
      totalAppointments,
      uniqueSpecialists,
      uniqueSpecialties,
      activeDaysCount,
      activeMonthsCount: activeDaysCount > 0 ? 1 : 0,
      avgHoursPerDay: activeDaysCount > 0 ? totalHours / activeDaysCount : 0,
      avgHoursPerMonth: totalHours,
    };
  }, [displayedTableRows, dayMap, selectedDay, isAnnualMode, monthlySummaries]);

  const selectedDayDetail =
    !isAnnualMode && selectedDay !== null ? dayMap.get(selectedDay) ?? null : null;

  const topDaysOfMonth = useMemo(
    () =>
      Array.from(dayMap.values())
        .filter((d) => d.appointments > 0)
        .sort((a, b) => b.hours - a.hours)
        .slice(0, 7),
    [dayMap],
  );

  const topSpecialistsOfYear = useMemo(() => {
    const byName = new Map<
      string,
      { specialist: string; specialties: Set<string>; hours: number; appointments: number }
    >();
    for (const r of filteredRows) {
      let acc = byName.get(r.specialist);
      if (!acc) {
        acc = {
          specialist: r.specialist,
          specialties: new Set<string>(),
          hours: 0,
          appointments: 0,
        };
        byName.set(r.specialist, acc);
      }
      acc.specialties.add(r.specialty);
      acc.hours += r.hours;
      acc.appointments += r.appointments;
    }
    return Array.from(byName.values())
      .map((x) => ({
        specialist: x.specialist,
        specialtiesLabel: Array.from(x.specialties).join(', '),
        hours: x.hours,
        appointments: x.appointments,
      }))
      .sort((a, b) => b.hours - a.hours || a.specialist.localeCompare(b.specialist))
      .slice(0, 8);
  }, [filteredRows]);

  const handleExportExcel = () => {
    if (isAnnualMode) {
      const monthColumns = MONTHS_SHORT_ES.map((m) => `${m}(h)`);
      const headers = [
        'Especialista (Nombre)',
        'Especialidad',
        'Meses Activos',
        'Días Activos',
        'Citas Año',
        'Min/Consulta',
        'Total Horas Año',
        'Prom. Horas/Mes',
        ...monthColumns,
      ];

      const rows = displayedTableRows.map((r) => [
        r.specialist,
        r.specialty,
        r.activeMonths,
        r.activeDays,
        r.appointments,
        r.minutesPerConsult,
        Number(r.hours.toFixed(2)),
        Number(r.avgHoursPerActiveMonth.toFixed(2)),
        ...Array.from({ length: 12 }, (_, i) => Number((r.months[i + 1]?.hours ?? 0).toFixed(2))),
      ]);

      const totalsRow = [
        'TOTAL GENERAL',
        `${summaryStats.uniqueSpecialties} especialidades`,
        summaryStats.activeMonthsCount,
        summaryStats.activeDaysCount,
        summaryStats.totalAppointments,
        '-',
        Number(summaryStats.totalHours.toFixed(2)),
        Number(summaryStats.avgHoursPerMonth.toFixed(2)),
        ...monthlySummaries.map((m) => Number(m.hours.toFixed(2))),
      ];

      exportTableToExcel(
        `Horas_Anual_${selectedYear}`,
        headers,
        rows,
        totalsRow,
        `Calendario_Horas_Anual_${selectedYear}`,
      );
      return;
    }

    const dayColumns = Array.from({ length: daysInMonth }, (_, i) => `D${i + 1}(h)`);
    const headers = [
      'Especialista (Nombre)',
      'Especialidad',
      'Días Activos',
      'Citas',
      'Min/Consulta',
      'Horas Realizadas',
      'Prom. Horas/Día',
      ...dayColumns,
    ];

    const rows = displayedTableRows.map((r) => [
      r.specialist,
      r.specialty,
      r.activeDays,
      r.appointments,
      r.minutesPerConsult,
      Number(r.hours.toFixed(2)),
      Number(r.avgHoursPerActiveDay.toFixed(2)),
      ...Array.from({ length: daysInMonth }, (_, i) => {
        const d = i + 1;
        const c = selectedDay !== null && d !== selectedDay ? 0 : r.days[d] ?? 0;
        return Number(((c * r.minutesPerConsult) / 60).toFixed(2));
      }),
    ]);

    const totalsRow = [
      'TOTAL GENERAL',
      `${summaryStats.uniqueSpecialties} especialidades`,
      summaryStats.activeDaysCount,
      summaryStats.totalAppointments,
      '-',
      Number(summaryStats.totalHours.toFixed(2)),
      Number(summaryStats.avgHoursPerDay.toFixed(2)),
      ...Array.from({ length: daysInMonth }, (_, i) => {
        const d = i + 1;
        if (selectedDay !== null && d !== selectedDay) return 0;
        return Number((dayMap.get(d)?.hours ?? 0).toFixed(2));
      }),
    ];

    const fileSuffix = selectedDay ? `_Dia${selectedDay}` : '';
    exportTableToExcel(
      `Horas_${MONTHS_ES[numericMonth - 1]}_${selectedYear}`,
      headers,
      rows,
      totalsRow,
      `Calendario_Horas_Especialistas_${MONTHS_ES[numericMonth - 1]}_${selectedYear}${fileSuffix}`,
    );
  };

  if (enabledBatches.length === 0) {
    return (
      <div className="bg-white border border-blue-200 rounded-2xl p-12 text-center space-y-4 shadow-xs">
        <h2 className="text-xl font-semibold text-slate-900">
          Calendario de Especialistas sin archivos cargados
        </h2>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Sube y habilita tus archivos Excel en Gestión Documental para visualizar las horas anuales,
          mensuales y diarias realizadas por cada especialista.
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
      {/* Header & Controls Toolbar */}
      <div className="bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Calendario y Horas por Especialista
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Consulta anual, mensual y diaria de horas trabajadas según citas atendidas (Columna
              L), organizado por nombre de especialista y especialidad
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick mode switch: Todo el año vs Por mes */}
            <div className="inline-flex rounded-lg border border-blue-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth('all');
                  setSelectedDay(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  isAnnualMode
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-blue-800'
                }`}
              >
                Todo el año
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isAnnualMode) {
                    setSelectedMonth(firstActiveMonthInYear);
                    setSelectedDay(null);
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  !isAnnualMode
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-blue-800'
                }`}
              >
                Por mes
              </button>
            </div>

            {!isAnnualMode && selectedDay !== null && (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-800 text-xs font-semibold cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                Quitar filtro Día {selectedDay}
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={displayedTableRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Excel
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-blue-100">
          <label className="space-y-1 text-xs">
            <span className="text-slate-600 font-medium">Año</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setSelectedDay(null);
              }}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-slate-600 font-medium">Mes / Periodo</span>
            <select
              value={selectedMonth}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedMonth(val === 'all' ? 'all' : Number(val));
                setSelectedDay(null);
              }}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Todo el año ({selectedYear})</option>
              {MONTHS_ES.map((mName, idx) => {
                const mNum = idx + 1;
                const hasLot = enabledBatches.some(
                  (b) => b.year === selectedYear && b.month === mNum,
                );
                return (
                  <option key={mName} value={mNum}>
                    {mName} {hasLot ? '•' : '(sin lotes)'}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-slate-600 font-medium">Especialidad</span>
            <select
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Todas las especialidades ({availableSpecialties.length})</option>
              {availableSpecialties.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-slate-600 font-medium">Especialista</span>
            <select
              value={selectedSpecialist}
              onChange={(e) => setSelectedSpecialist(e.target.value)}
              className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">Todos los especialistas ({availableSpecialists.length})</option>
              {availableSpecialists.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="text-slate-600 font-medium">Buscar nombre</span>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar especialista..."
                className="w-full pl-8 pr-3 py-2 bg-white border border-blue-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </label>
        </div>
      </div>

      {!hasSpecialistDataInPeriod ? (
        <div className="bg-white border border-blue-200 rounded-2xl p-10 text-center space-y-3 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">
            No hay detalle por especialista en{' '}
            {isAnnualMode ? `todo el año ${selectedYear}` : `${MONTHS_ES[numericMonth - 1]} ${selectedYear}`}
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            {periodBatches.length === 0
              ? 'No existen archivos habilitados para este periodo. Elige otro mes/año en los filtros superiores o sube el Excel en Gestión Documental.'
              : 'Los lotes de este periodo no incluían columna de Especialista (Columna18/R). Vuelve a cargar el archivo verificando la columna Especialista para habilitar el calendario por médico.'}
          </p>
        </div>
      ) : (
        <>
          {/* 4-column KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {isAnnualMode
                    ? `Total Horas · Año ${selectedYear}`
                    : selectedDay
                      ? `Horas del ${selectedDay} de ${MONTHS_ES[numericMonth - 1]}`
                      : `Total Horas · ${MONTHS_ES[numericMonth - 1]} ${selectedYear}`}
                </span>
                <Clock className="w-4 h-4 text-blue-700" />
              </div>
              <p className="text-2xl font-bold text-blue-800 font-mono tabular-nums mt-1.5">
                {fmtHours(summaryStats.totalHours)} h
              </p>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                {fmtInt(summaryStats.totalHours * 60)} minutos asistenciales
              </span>
            </div>

            <div className="bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Citas atendidas</span>
                <CalendarDays className="w-4 h-4 text-sky-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
                {fmtInt(summaryStats.totalAppointments)}
              </p>
              <span className="text-[11px] text-slate-500">
                {selectedSpecialist === 'all' ? 'Consolidado seleccionado' : selectedSpecialist}
              </span>
            </div>

            <div className="bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{isAnnualMode ? 'Meses y días activos' : 'Días con consulta'}</span>
                <CalendarDays className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
                {isAnnualMode
                  ? `${summaryStats.activeMonthsCount} meses · ${summaryStats.activeDaysCount} días`
                  : `${summaryStats.activeDaysCount} días`}
              </p>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                {isAnnualMode
                  ? `Promedio ${fmtHours(summaryStats.avgHoursPerMonth)} h / mes activo`
                  : `Promedio ${fmtHours(summaryStats.avgHoursPerDay)} h / día activo`}
              </span>
            </div>

            <div className="bg-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Especialistas activos</span>
                <Users className="w-4 h-4 text-blue-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
                {summaryStats.uniqueSpecialists}
              </p>
              <span className="text-[11px] text-slate-500">
                En {summaryStats.uniqueSpecialties} especialidades
              </span>
            </div>
          </div>

          {isAnnualMode ? (
            <>
              {/* Annual 12-Month Calendar Grid + Top Specialists Panel */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <section className="xl:col-span-8 bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Calendario Anual · {selectedYear} (12 Meses)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Haz clic en cualquier mes con actividad para abrir su calendario diario
                      </p>
                    </div>
                    {selectedSpecialist !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSpecialist('all')}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Ver todos los especialistas
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {monthlySummaries.map((m) => {
                      const hasActivity = m.appointments > 0;
                      const intensity = hasActivity ? m.hours / maxMonthHours : 0;

                      let surfaceClass =
                        'bg-slate-50/70 border-slate-200 text-slate-400 hover:border-blue-300';
                      if (hasActivity) {
                        surfaceClass =
                          intensity > 0.65
                            ? 'bg-blue-100/90 border-blue-400 text-slate-900 hover:border-blue-600'
                            : intensity > 0.28
                              ? 'bg-sky-50 border-blue-300 text-slate-900 hover:border-blue-500'
                              : 'bg-blue-50/50 border-blue-200 text-slate-900 hover:border-blue-400';
                      }

                      return (
                        <button
                          key={m.month}
                          type="button"
                          onClick={() => {
                            setSelectedMonth(m.month);
                            setSelectedDay(null);
                          }}
                          className={`min-h-[112px] rounded-xl border p-3 flex flex-col justify-between text-left transition-all cursor-pointer ${surfaceClass}`}
                        >
                          <div className="flex items-center justify-between w-full gap-1">
                            <span
                              className={`text-xs font-bold ${
                                hasActivity ? 'text-blue-950' : 'text-slate-400'
                              }`}
                            >
                              {m.monthName}
                            </span>
                            {hasActivity && (
                              <span className="text-[10px] font-mono tabular-nums text-slate-600">
                                {m.specialistsCount} esp.
                              </span>
                            )}
                          </div>

                          {hasActivity ? (
                            <div className="space-y-1">
                              <div className="text-base font-bold font-mono tabular-nums text-blue-800">
                                {fmtHours(m.hours)} h
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-600">
                                {fmtInt(m.appointments)} citas · {m.activeDays} días
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-300 font-mono">
                              Sin registros
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Right Annual Ranking Panel */}
                <aside className="xl:col-span-4 bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="border-b border-blue-100 pb-3">
                    <p className="text-xs font-semibold text-blue-700">Ranking anual</p>
                    <h3 className="text-base font-bold text-slate-900">
                      Especialistas con mayor carga · {selectedYear}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Haz clic en un especialista para filtrar su producción mes a mes
                    </p>
                  </div>

                  {topSpecialistsOfYear.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      No hay actividad registrada para los filtros seleccionados.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {topSpecialistsOfYear.map((sp) => {
                        const isActive = selectedSpecialist === sp.specialist;
                        return (
                          <button
                            key={sp.specialist}
                            type="button"
                            onClick={() =>
                              setSelectedSpecialist((prev) =>
                                prev === sp.specialist ? 'all' : sp.specialist,
                              )
                            }
                            className={`w-full flex items-center justify-between gap-2 p-3 rounded-xl border transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-blue-700 border-blue-800 text-white'
                                : 'border-blue-100 hover:border-blue-400 hover:bg-blue-50/50'
                            }`}
                          >
                            <div className="text-left min-w-0">
                              <span
                                className={`text-xs font-bold block truncate ${
                                  isActive ? 'text-white' : 'text-slate-900'
                                }`}
                              >
                                {sp.specialist}
                              </span>
                              <span
                                className={`text-[11px] block truncate ${
                                  isActive ? 'text-blue-100' : 'text-slate-500'
                                }`}
                              >
                                {sp.specialtiesLabel} · {fmtInt(sp.appointments)} citas
                              </span>
                            </div>
                            <span
                              className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                                isActive ? 'text-white' : 'text-blue-700'
                              }`}
                            >
                              {fmtHours(sp.hours)} h
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </aside>
              </div>

              {/* Organized Annual Specialist × Month Table */}
              <section className="bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Tabla Anual Organizada por Especialista y Especialidad · {selectedYear}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Horas realizadas por mes (Ene–Dic). Haz clic en cualquier especialista para
                      filtrar su calendario anual
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {displayedTableRows.length} registros
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                        <th className="text-left font-semibold px-4 py-3 whitespace-nowrap sticky left-0 bg-[#0F2A56] z-10">
                          Especialista (Nombre)
                        </th>
                        <th className="text-left font-semibold px-3 py-3 whitespace-nowrap">
                          Especialidad
                        </th>
                        {MONTHS_SHORT_ES.map((mShort) => (
                          <th
                            key={mShort}
                            className="text-right font-semibold px-2.5 py-3 whitespace-nowrap"
                          >
                            {mShort}
                          </th>
                        ))}
                        <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                          Meses
                        </th>
                        <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                          Días
                        </th>
                        <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                          Citas año
                        </th>
                        <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">
                          Total horas
                        </th>
                        <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                          Prom. / mes
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-100">
                      {displayedTableRows.length === 0 ? (
                        <tr>
                          <td colSpan={19} className="px-4 py-8 text-center text-slate-500">
                            No hay registros que coincidan con el filtro aplicado.
                          </td>
                        </tr>
                      ) : (
                        displayedTableRows.map((r, idx) => {
                          const isRowFiltered = selectedSpecialist === r.specialist;
                          return (
                            <tr
                              key={`${r.specialist}-${r.specialty}`}
                              onClick={() =>
                                setSelectedSpecialist((prev) =>
                                  prev === r.specialist ? 'all' : r.specialist,
                                )
                              }
                              className={`transition-colors cursor-pointer ${
                                isRowFiltered
                                  ? 'bg-blue-100/80'
                                  : idx % 2 === 0
                                    ? 'bg-white hover:bg-blue-50/70'
                                    : 'bg-slate-50/70 hover:bg-blue-50/70'
                              }`}
                            >
                              <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap sticky left-0 bg-inherit">
                                {r.specialist}
                              </td>
                              <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                                {r.specialty}
                              </td>
                              {Array.from({ length: 12 }, (_, mIdx) => {
                                const h = r.months[mIdx + 1]?.hours ?? 0;
                                return (
                                  <td
                                    key={mIdx}
                                    className={`px-2.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                      h > 0 ? 'text-slate-800' : 'text-slate-300'
                                    }`}
                                  >
                                    {h > 0 ? fmtHours(h) : '0.0'}
                                  </td>
                                );
                              })}
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                {r.activeMonths}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                {r.activeDays}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                                {fmtInt(r.appointments)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-blue-800 bg-blue-50/50 whitespace-nowrap">
                                {fmtHours(r.hours)} h
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {fmtHours(r.avgHoursPerActiveMonth)} h
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {displayedTableRows.length > 0 && (
                      <tfoot>
                        <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                          <td className="px-4 py-3 whitespace-nowrap sticky left-0 bg-blue-100">
                            TOTAL GENERAL
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {summaryStats.uniqueSpecialists} esp. / {summaryStats.uniqueSpecialties}{' '}
                            espec.
                          </td>
                          {monthlySummaries.map((m) => (
                            <td
                              key={m.month}
                              className="px-2.5 py-3 text-right font-mono tabular-nums whitespace-nowrap"
                            >
                              {fmtHours(m.hours)}
                            </td>
                          ))}
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {summaryStats.activeMonthsCount}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {summaryStats.activeDaysCount}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {fmtInt(summaryStats.totalAppointments)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums bg-blue-200/80 whitespace-nowrap">
                            {fmtHours(summaryStats.totalHours)} h
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {fmtHours(summaryStats.avgHoursPerMonth)} h
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Monthly Calendar + Day Breakdown Panel */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Monthly Calendar Grid */}
                <section className="xl:col-span-8 bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Calendario Mensual · {MONTHS_ES[numericMonth - 1]} {selectedYear}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Haz clic en cualquier día para ver el detalle de horas por especialista en
                        esa fecha
                      </p>
                    </div>
                    {selectedSpecialist !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSpecialist('all')}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Ver todos los especialistas
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEKDAYS_ES.map((wd) => (
                      <div
                        key={wd}
                        className="text-center text-[11px] font-semibold text-slate-500 py-1.5 bg-slate-50 rounded-lg border border-blue-100"
                      >
                        {wd}
                      </div>
                    ))}

                    {Array.from({ length: firstDayOffset }, (_, i) => (
                      <div
                        key={`empty-${i}`}
                        className="min-h-[82px] rounded-xl bg-slate-50/50 border border-slate-100"
                      />
                    ))}

                    {Array.from({ length: daysInMonth }, (_, idx) => {
                      const d = idx + 1;
                      const cell = dayMap.get(d)!;
                      const isSelected = selectedDay === d;
                      const hasActivity = cell.appointments > 0;
                      const intensity = hasActivity ? cell.hours / maxDayHours : 0;

                      let surfaceClass =
                        'bg-white border-slate-200 text-slate-400 hover:border-blue-300';
                      if (isSelected) {
                        surfaceClass = 'bg-blue-700 border-blue-800 text-white shadow-sm';
                      } else if (hasActivity) {
                        surfaceClass =
                          intensity > 0.65
                            ? 'bg-blue-100/90 border-blue-400 text-slate-900 hover:border-blue-600'
                            : intensity > 0.28
                              ? 'bg-sky-50 border-blue-300 text-slate-900 hover:border-blue-500'
                              : 'bg-blue-50/50 border-blue-200 text-slate-900 hover:border-blue-400';
                      }

                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setSelectedDay(isSelected ? null : d)}
                          className={`min-h-[82px] rounded-xl border p-2 flex flex-col justify-between text-left transition-all cursor-pointer ${surfaceClass}`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span
                              className={`text-xs font-bold font-mono tabular-nums ${
                                isSelected
                                  ? 'text-white'
                                  : hasActivity
                                    ? 'text-blue-950'
                                    : 'text-slate-400'
                              }`}
                            >
                              {d}
                            </span>
                            {hasActivity && (
                              <span
                                className={`text-[10px] font-mono tabular-nums ${
                                  isSelected ? 'text-blue-100' : 'text-slate-500'
                                }`}
                              >
                                {cell.specialistsCount} esp.
                              </span>
                            )}
                          </div>

                          {hasActivity ? (
                            <div className="space-y-0.5">
                              <div
                                className={`text-sm font-bold font-mono tabular-nums ${
                                  isSelected ? 'text-white' : 'text-blue-800'
                                }`}
                              >
                                {fmtHours(cell.hours)} h
                              </div>
                              <div
                                className={`text-[10px] font-mono tabular-nums ${
                                  isSelected ? 'text-blue-100' : 'text-slate-600'
                                }`}
                              >
                                {fmtInt(cell.appointments)} citas
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-300 font-mono">0 h</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Right Day Detail Panel */}
                <aside className="xl:col-span-4 bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
                  {selectedDayDetail ? (
                    <>
                      <div className="flex items-start justify-between gap-3 border-b border-blue-100 pb-3">
                        <div>
                          <p className="text-xs font-semibold text-blue-700">Detalle del día</p>
                          <h3 className="text-base font-bold text-slate-900">
                            {selectedDayDetail.day} de {MONTHS_ES[numericMonth - 1]} {selectedYear}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedDay(null)}
                          className="text-xs text-slate-500 hover:text-blue-700 font-medium cursor-pointer"
                        >
                          Ver mes
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                          <span className="text-[11px] text-blue-800 block">Horas del día</span>
                          <span className="text-lg font-bold text-blue-950 font-mono tabular-nums">
                            {fmtHours(selectedDayDetail.hours)} h
                          </span>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                          <span className="text-[11px] text-slate-600 block">Citas del día</span>
                          <span className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                            {fmtInt(selectedDayDetail.appointments)}
                          </span>
                        </div>
                      </div>

                      {selectedDayDetail.details.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          Sin citas registradas para este día con los filtros actuales.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                          {selectedDayDetail.details.map((item) => (
                            <button
                              key={`${item.specialist}-${item.specialty}`}
                              type="button"
                              onClick={() =>
                                setSelectedSpecialist((prev) =>
                                  prev === item.specialist ? 'all' : item.specialist,
                                )
                              }
                              className="w-full text-left p-3 rounded-xl border border-blue-100 hover:border-blue-400 hover:bg-blue-50/40 transition-colors cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 leading-snug">
                                  {item.specialist}
                                </span>
                                <span className="text-xs font-bold text-blue-700 font-mono tabular-nums shrink-0">
                                  {fmtHours(item.hours)} h
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                                <span>{item.specialty}</span>
                                <span className="font-mono tabular-nums">
                                  {fmtInt(item.appointments)} citas · {item.minutesPerConsult}m
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="border-b border-blue-100 pb-3">
                        <p className="text-xs font-semibold text-blue-700">Resumen diario</p>
                        <h3 className="text-base font-bold text-slate-900">
                          Días de mayor actividad en {MONTHS_ES[numericMonth - 1]}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Selecciona un día en el calendario o en esta lista para inspeccionarlo
                        </p>
                      </div>

                      {topDaysOfMonth.length === 0 ? (
                        <p className="text-xs text-slate-500 py-6 text-center">
                          No hay actividad diaria para los filtros seleccionados.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {topDaysOfMonth.map((d) => (
                            <button
                              key={d.day}
                              type="button"
                              onClick={() => setSelectedDay(d.day)}
                              className="w-full flex items-center justify-between p-3 rounded-xl border border-blue-100 hover:border-blue-400 hover:bg-blue-50/50 transition-colors cursor-pointer"
                            >
                              <div className="text-left">
                                <span className="text-xs font-bold text-slate-900 block">
                                  Día {d.day} de {MONTHS_ES[numericMonth - 1]}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {d.specialistsCount} especialistas · {fmtInt(d.appointments)} citas
                                </span>
                              </div>
                              <span className="text-sm font-bold text-blue-700 font-mono tabular-nums">
                                {fmtHours(d.hours)} h
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </aside>
              </div>

              {/* Organized Monthly Specialist & Specialty Table */}
              <section className="bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Tabla Organizada por Especialista y Especialidad ·{' '}
                      {MONTHS_ES[numericMonth - 1]} {selectedYear}
                      {selectedDay !== null ? ` (Día ${selectedDay})` : ' (Mes completo)'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Haz clic sobre cualquier especialista para filtrar su calendario mensual y
                      diario
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {displayedTableRows.length} registros
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                        <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                          Especialista (Nombre)
                        </th>
                        <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                          Especialidad
                        </th>
                        <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                          Días activos
                        </th>
                        <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                          Citas atendidas
                        </th>
                        <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                          Min / consulta
                        </th>
                        <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">
                          Horas realizadas
                        </th>
                        <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                          Prom. horas / día
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-100">
                      {displayedTableRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                            No hay registros que coincidan con el filtro aplicado.
                          </td>
                        </tr>
                      ) : (
                        displayedTableRows.map((r, idx) => {
                          const isRowFiltered = selectedSpecialist === r.specialist;
                          return (
                            <tr
                              key={`${r.specialist}-${r.specialty}`}
                              onClick={() =>
                                setSelectedSpecialist((prev) =>
                                  prev === r.specialist ? 'all' : r.specialist,
                                )
                              }
                              className={`transition-colors cursor-pointer ${
                                isRowFiltered
                                  ? 'bg-blue-100/80'
                                  : idx % 2 === 0
                                    ? 'bg-white hover:bg-blue-50/70'
                                    : 'bg-slate-50/70 hover:bg-blue-50/70'
                              }`}
                            >
                              <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                                {r.specialist}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                                {r.specialty}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                {r.activeDays}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                                {fmtInt(r.appointments)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                                {r.minutesPerConsult} min
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-blue-800 bg-blue-50/50">
                                {fmtHours(r.hours)} h
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                {fmtHours(r.avgHoursPerActiveDay)} h
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {displayedTableRows.length > 0 && (
                      <tfoot>
                        <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                          <td className="px-4 py-3 whitespace-nowrap">TOTAL GENERAL</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {summaryStats.uniqueSpecialists} esp. / {summaryStats.uniqueSpecialties}{' '}
                            especialidades
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {summaryStats.activeDaysCount}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {fmtInt(summaryStats.totalAppointments)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">-</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums bg-blue-200/80">
                            {fmtHours(summaryStats.totalHours)} h
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {fmtHours(summaryStats.avgHoursPerDay)} h
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* Multi-Year Summary ("Resumen por Año") */}
      {yearlySummaries.length > 0 && (
        <section className="bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Resumen por Año · Horas y Citas de Especialistas
              </h2>
              <p className="text-xs text-slate-500">
                Comparativo consolidado de todos los años cargados según los filtros activos. Haz
                clic en cualquier año para consultar su vista anual completa
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {yearlySummaries.length} {yearlySummaries.length === 1 ? 'año' : 'años'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">Año</th>
                  <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                    Meses con datos
                  </th>
                  <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                    Días activos
                  </th>
                  <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                    Especialistas
                  </th>
                  <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                    Especialidades
                  </th>
                  <th className="text-right font-semibold px-3 py-3 whitespace-nowrap">
                    Citas atendidas
                  </th>
                  <th className="text-right font-bold px-4 py-3 whitespace-nowrap bg-blue-900">
                    Total horas año
                  </th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                    Prom. horas / mes
                  </th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                    Prom. horas / día
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100">
                {yearlySummaries.map((yr, idx) => {
                  const isCurrentYear = yr.year === selectedYear;
                  return (
                    <tr
                      key={yr.year}
                      onClick={() => {
                        setSelectedYear(yr.year);
                        setSelectedMonth('all');
                        setSelectedDay(null);
                      }}
                      className={`transition-colors cursor-pointer ${
                        isCurrentYear
                          ? 'bg-blue-50/90'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-blue-50/60'
                            : 'bg-slate-50/70 hover:bg-blue-50/60'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-bold text-blue-950 font-mono tabular-nums whitespace-nowrap">
                        {yr.year}
                        {isCurrentYear && isAnnualMode ? ' (activo)' : ''}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {yr.monthsWithData}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {yr.activeDays}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {yr.uniqueSpecialists}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {yr.uniqueSpecialties}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {fmtInt(yr.appointments)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-blue-800 bg-blue-50/50">
                        {fmtHours(yr.hours)} h
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {fmtHours(yr.avgHoursPerMonth)} h
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {fmtHours(yr.avgHoursPerDay)} h
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {yearlySummaries.length > 1 && (
                <tfoot>
                  {(() => {
                    const totMonths = yearlySummaries.reduce((s, r) => s + r.monthsWithData, 0);
                    const totDays = yearlySummaries.reduce((s, r) => s + r.activeDays, 0);
                    const totApps = yearlySummaries.reduce((s, r) => s + r.appointments, 0);
                    const totHours = yearlySummaries.reduce((s, r) => s + r.hours, 0);
                    return (
                      <tr className="bg-blue-100 border-t-2 border-blue-600 font-bold text-blue-950">
                        <td className="px-4 py-3 whitespace-nowrap">TOTAL ACUMULADO</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{totMonths}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">{totDays}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">-</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">-</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {fmtInt(totApps)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums bg-blue-200/80">
                          {fmtHours(totHours)} h
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {fmtHours(totMonths > 0 ? totHours / totMonths : 0)} h
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {fmtHours(totDays > 0 ? totHours / totDays : 0)} h
                        </td>
                      </tr>
                    );
                  })()}
                </tfoot>
              )}
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
