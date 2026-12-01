import {
  Cupos2027AnualRow,
  Cupos2027MensualRow,
  DEFAULT_SPECIALTY_MINUTES,
  DatosAnualesRow,
  DocumentBatch,
  Especialistas2027Row,
  MONTHS_ES,
  MONTHS_SHORT_ES,
  MonthlySeriesPoint,
  ResumenEpsRow,
  SPECIALTIES,
  SpecialtyName,
  WorkspaceSettings,
} from '../types/analytics';

export interface DynamicMonthlyPoint {
  monthIndex: number;
  monthName: string;
  monthShort: string;
  total: number;
  acumulado: number;
  byYear: Record<number, number>;
  cumByYear: Record<number, number>;
}

export interface ConsolidatedAnalytics {
  enabledBatchesCount: number;
  totalBatchesCount: number;
  availableYears: number[];
  totalAppointmentsAllYears: number;
  totalRawRowsAllYears: number;
  epsList: string[];
  byYearData: Record<number, { rows: DatosAnualesRow[]; totals: DatosAnualesRow }>;
  consolidatedAllYears: {
    rows: DatosAnualesRow[];
    totals: DatosAnualesRow;
  };
  datos2025: {
    rows: DatosAnualesRow[];
    totals: DatosAnualesRow;
  };
  datos2026: {
    rows: DatosAnualesRow[];
    totals: DatosAnualesRow;
  };
  resumenEps: {
    rows: ResumenEpsRow[];
    totals: ResumenEpsRow;
  };
  cupos2027Anual: {
    rows: Cupos2027AnualRow[];
    totals: Cupos2027AnualRow;
  };
  cupos2027Mensual: {
    rows: Cupos2027MensualRow[];
    totals: Cupos2027MensualRow;
  };
  especialistas2027: {
    rows: Especialistas2027Row[];
    totals: Omit<Especialistas2027Row, 'especialidad'> & { especialidad: string };
  };
  monthlySeries: MonthlySeriesPoint[];
  monthlySeriesDynamic: DynamicMonthlyPoint[];
}

function emptySpecialtiesMap(): Record<SpecialtyName, number> {
  const rec = {} as Record<SpecialtyName, number>;
  for (const s of SPECIALTIES) {
    rec[s] = 0;
  }
  return rec;
}

export function computeConsolidatedAnalytics(
  batches: DocumentBatch[],
  settings: WorkspaceSettings,
  monthFilter: number | 'all' = 'all',
): ConsolidatedAnalytics {
  const enabledBatches = batches.filter((b) => b.enabled);
  const filteredBatches =
    monthFilter === 'all'
      ? enabledBatches
      : enabledBatches.filter((b) => b.month === monthFilter);

  // Accumulate raw counts per year -> eps -> specialty across ALL years present in uploaded files
  const yearEpsMap = new Map<number, Map<string, Record<SpecialtyName, number>>>();
  const allYearsEpsMap = new Map<string, Record<SpecialtyName, number>>();
  const yearsSet = new Set<number>();
  const epsSet = new Set<string>();
  let totalRawRowsAllYears = 0;

  for (const batch of filteredBatches) {
    yearsSet.add(batch.year);
    totalRawRowsAllYears += batch.rawRowCount || 0;
    if (!yearEpsMap.has(batch.year)) {
      yearEpsMap.set(batch.year, new Map());
    }
    const targetMap = yearEpsMap.get(batch.year)!;

    for (const row of batch.epsRows) {
      const epsName = row.eps.trim() || 'SIN EPS';
      epsSet.add(epsName);
      if (!targetMap.has(epsName)) {
        targetMap.set(epsName, emptySpecialtiesMap());
      }
      if (!allYearsEpsMap.has(epsName)) {
        allYearsEpsMap.set(epsName, emptySpecialtiesMap());
      }
      const acc = targetMap.get(epsName)!;
      const allAcc = allYearsEpsMap.get(epsName)!;
      for (const spec of SPECIALTIES) {
        const val = Number(row.specialties[spec] ?? 0);
        if (Number.isFinite(val) && val > 0) {
          acc[spec] += val;
          allAcc[spec] += val;
        }
      }
    }
  }

  const availableYears = Array.from(yearsSet).sort((a, b) => a - b);

  // Also keep all years appearing across unfiltered enabled batches for dynamic monthly trends
  const allUnfilteredYearsSet = new Set<number>();
  for (const b of enabledBatches) {
    allUnfilteredYearsSet.add(b.year);
  }
  const trendYears = Array.from(allUnfilteredYearsSet).sort((a, b) => a - b);

  const map2025 = yearEpsMap.get(2025) ?? new Map<string, Record<SpecialtyName, number>>();
  const map2026 = yearEpsMap.get(2026) ?? new Map<string, Record<SpecialtyName, number>>();

  // Projection multiplier for 2026 (25-nov cutoff -> full year 365 days)
  const cutoffDays = Math.max(1, Math.min(365, settings.cutoffDayOfYear2026 || 329));
  const projectionMultiplier2026 = monthFilter === 'all' ? 365 / cutoffDays : 1;

  // Build sorted EPS list by combined volume across ALL uploaded years
  const rawEpsTotals = Array.from(epsSet).map((eps) => {
    const sAll = allYearsEpsMap.get(eps) ?? emptySpecialtiesMap();
    const s25 = map2025.get(eps) ?? emptySpecialtiesMap();
    const s26 = map2026.get(eps) ?? emptySpecialtiesMap();
    const tAll = SPECIALTIES.reduce((sum, k) => sum + sAll[k], 0);
    const t25 = SPECIALTIES.reduce((sum, k) => sum + s25[k], 0);
    const t26 = SPECIALTIES.reduce((sum, k) => sum + s26[k], 0);
    return { eps, sAll, s25, s26, tAll, t25, t26, combined: tAll };
  });

  rawEpsTotals.sort((a, b) => b.combined - a.combined || a.eps.localeCompare(b.eps));
  const epsList = rawEpsTotals.map((item) => item.eps);

  const buildYearSheet = (
    sourceMap: Map<string, Record<SpecialtyName, number>>,
  ): { rows: DatosAnualesRow[]; totals: DatosAnualesRow } => {
    const rows: DatosAnualesRow[] = rawEpsTotals.map((item) => {
      const specs = sourceMap.get(item.eps) ?? emptySpecialtiesMap();
      const total = SPECIALTIES.reduce((sum, k) => sum + specs[k], 0);
      return {
        eps: item.eps,
        specialties: { ...specs },
        total,
      };
    });
    const totals: DatosAnualesRow = {
      eps: 'TOTAL GENERAL',
      specialties: emptySpecialtiesMap(),
      total: 0,
    };
    for (const r of rows) {
      for (const s of SPECIALTIES) {
        totals.specialties[s] += r.specialties[s];
      }
      totals.total += r.total;
    }
    return { rows, totals };
  };

  const byYearData: Record<number, { rows: DatosAnualesRow[]; totals: DatosAnualesRow }> = {};
  for (const yr of availableYears) {
    byYearData[yr] = buildYearSheet(yearEpsMap.get(yr)!);
  }

  const consolidatedAllYears = buildYearSheet(allYearsEpsMap);
  const totalAppointmentsAllYears = consolidatedAllYears.totals.total;

  // Datos_2025 & Datos_2026
  const datos2025 = byYearData[2025] ?? buildYearSheet(new Map());
  const datos2026 = byYearData[2026] ?? buildYearSheet(new Map());
  const datos2025Rows = datos2025.rows;
  const datos2025Totals = datos2025.totals;
  const datos2026Rows = datos2026.rows;
  const datos2026Totals = datos2026.totals;

  // Build Cupos_2027_Anual & Cupos_2027_Mensual
  const defaultGrowth = Number.isFinite(settings.defaultGrowth2027Pct)
    ? settings.defaultGrowth2027Pct
    : 8;

  const cupos2027AnualDraft = rawEpsTotals.map((item) => {
    const growthPct = settings.epsGrowthOverrides[item.eps] ?? defaultGrowth;
    const growthFactor = 1 + growthPct / 100;
    const specs = emptySpecialtiesMap();
    let total = 0;

    for (const s of SPECIALTIES) {
      const base26 = item.s26[s];
      const base25 = item.s25[s];
      const baseAll = item.sAll[s];
      const projBase =
        base26 > 0 ? base26 * projectionMultiplier2026 : base25 > 0 ? base25 : baseAll;
      const cupo = Math.round(projBase * growthFactor);
      specs[s] = cupo;
      total += cupo;
    }

    return {
      eps: item.eps,
      specialties: specs,
      total,
    };
  });

  const grandTotalCupo2027 = cupos2027AnualDraft.reduce((acc, r) => acc + r.total, 0);

  const cupos2027AnualRows: Cupos2027AnualRow[] = cupos2027AnualDraft.map((r) => ({
    ...r,
    porcentajeTotal: grandTotalCupo2027 > 0 ? (r.total / grandTotalCupo2027) * 100 : 0,
  }));

  const cupos2027AnualTotals: Cupos2027AnualRow = {
    eps: 'TOTAL GENERAL',
    specialties: emptySpecialtiesMap(),
    total: grandTotalCupo2027,
    porcentajeTotal: grandTotalCupo2027 > 0 ? 100 : 0,
  };
  for (const r of cupos2027AnualRows) {
    for (const s of SPECIALTIES) {
      cupos2027AnualTotals.specialties[s] += r.specialties[s];
    }
  }

  const divisorMensual = monthFilter === 'all' ? 12 : 1;
  const cupos2027MensualRows: Cupos2027MensualRow[] = cupos2027AnualRows.map((r) => {
    const specs = emptySpecialtiesMap();
    let total = 0;
    for (const s of SPECIALTIES) {
      const mVal = Math.round(r.specialties[s] / divisorMensual);
      specs[s] = mVal;
      total += mVal;
    }
    return {
      eps: r.eps,
      specialties: specs,
      total,
    };
  });

  const cupos2027MensualTotals: Cupos2027MensualRow = {
    eps: 'TOTAL GENERAL',
    specialties: emptySpecialtiesMap(),
    total: 0,
  };
  for (const r of cupos2027MensualRows) {
    for (const s of SPECIALTIES) {
      cupos2027MensualTotals.specialties[s] += r.specialties[s];
    }
    cupos2027MensualTotals.total += r.total;
  }

  // Resumen_EPS
  const grandTotal2025 = datos2025Totals.total;
  const rawProy2026PerEps = rawEpsTotals.map((item) =>
    item.t26 > 0 ? Math.round(item.t26 * projectionMultiplier2026) : 0,
  );
  const grandTotalProy2026 = rawProy2026PerEps.reduce((sum, v) => sum + v, 0);

  const resumenRows: ResumenEpsRow[] = rawEpsTotals.map((item, idx) => {
    const citas2025 = item.t25;
    const citas2026Nov = item.t26;
    const proyectado2026 = rawProy2026PerEps[idx];
    const variacionPct =
      grandTotalProy2026 === 0
        ? 0
        : citas2025 > 0
          ? ((proyectado2026 - citas2025) / citas2025) * 100
          : proyectado2026 > 0
            ? 100
            : 0;
    const participacion2025 = grandTotal2025 > 0 ? (citas2025 / grandTotal2025) * 100 : 0;
    const participacion2026 = grandTotalProy2026 > 0 ? (proyectado2026 / grandTotalProy2026) * 100 : 0;
    const cupo2027Anual = cupos2027AnualRows[idx]?.total ?? 0;
    const cupo2027Mensual = cupos2027MensualRows[idx]?.total ?? Math.round(cupo2027Anual / divisorMensual);
    const participacion2027 = grandTotalCupo2027 > 0 ? (cupo2027Anual / grandTotalCupo2027) * 100 : 0;

    return {
      eps: item.eps,
      citas2025,
      citas2026Nov,
      proyectado2026,
      variacionPct,
      participacion2025,
      participacion2026,
      cupo2027Anual,
      cupo2027Mensual,
      participacion2027,
    };
  });

  const resumenTotals: ResumenEpsRow = {
    eps: 'TOTAL GENERAL',
    citas2025: grandTotal2025,
    citas2026Nov: datos2026Totals.total,
    proyectado2026: grandTotalProy2026,
    variacionPct:
      grandTotalProy2026 === 0
        ? 0
        : grandTotal2025 > 0
          ? ((grandTotalProy2026 - grandTotal2025) / grandTotal2025) * 100
          : 0,
    participacion2025: grandTotal2025 > 0 ? 100 : 0,
    participacion2026: grandTotalProy2026 > 0 ? 100 : 0,
    cupo2027Anual: grandTotalCupo2027,
    cupo2027Mensual: cupos2027MensualTotals.total,
    participacion2027: grandTotalCupo2027 > 0 ? 100 : 0,
  };

  // Especialistas_2027
  const workingDays = Math.max(1, settings.workingDaysPerYear || 240);
  const hoursPerTc = Math.max(1, settings.hoursPerSpecialistYear || 1920);
  const workingDaysPerMonth = workingDays / 12;

  const especialistasRows: Especialistas2027Row[] = SPECIALTIES.map((spec) => {
    const citas2025 = datos2025Totals.specialties[spec];
    const citas2026Nov = datos2026Totals.specialties[spec];
    const proyectado2026 = Math.round(citas2026Nov * projectionMultiplier2026);
    const variacionPct =
      grandTotalProy2026 === 0
        ? 0
        : citas2025 > 0
          ? ((proyectado2026 - citas2025) / citas2025) * 100
          : proyectado2026 > 0
            ? 100
            : 0;
    const cupos2027 = cupos2027AnualTotals.specialties[spec];
    const cupos2027Mes = cupos2027MensualTotals.specialties[spec];
    const citasPorDiaHabil =
      monthFilter === 'all' ? cupos2027 / workingDays : cupos2027 / workingDaysPerMonth;
    const minPorConsulta =
      settings.specialtyMinutes[spec] ?? DEFAULT_SPECIALTY_MINUTES[spec] ?? 20;
    const horasAnio = (cupos2027 * minPorConsulta) / 60;
    const tcDivisor = monthFilter === 'all' ? hoursPerTc : hoursPerTc / 12;
    const especialistasTC = horasAnio / tcDivisor;

    return {
      especialidad: spec,
      citas2025,
      citas2026Nov,
      proyectado2026,
      variacionPct,
      cupos2027,
      cupos2027Mes,
      citasPorDiaHabil,
      minPorConsulta,
      horasAnio,
      especialistasTC,
    };
  });

  const totalHorasAnio = especialistasRows.reduce((s, r) => s + r.horasAnio, 0);
  const totalTc = especialistasRows.reduce((s, r) => s + r.especialistasTC, 0);
  const avgMin =
    especialistasRows.reduce((s, r) => s + r.minPorConsulta, 0) / SPECIALTIES.length;

  const especialistasTotals = {
    especialidad: 'TOTAL / PROMEDIO GENERAL',
    citas2025: grandTotal2025,
    citas2026Nov: datos2026Totals.total,
    proyectado2026: grandTotalProy2026,
    variacionPct:
      grandTotalProy2026 === 0
        ? 0
        : grandTotal2025 > 0
          ? ((grandTotalProy2026 - grandTotal2025) / grandTotal2025) * 100
          : 0,
    cupos2027: grandTotalCupo2027,
    cupos2027Mes: cupos2027MensualTotals.total,
    citasPorDiaHabil: especialistasRows.reduce((s, r) => s + r.citasPorDiaHabil, 0),
    minPorConsulta: avgMin,
    horasAnio: totalHorasAnio,
    especialistasTC: totalTc,
  };

  // Dynamic monthly series across ALL uploaded years (e.g. 2024, 2025, 2026...)
  let acc25 = 0;
  let acc26 = 0;
  let accAll = 0;
  const accByYear: Record<number, number> = {};
  for (const yr of trendYears) accByYear[yr] = 0;

  const cupoMensualPromedio2027 = Math.round(grandTotalCupo2027 / 12);

  const monthlySeriesDynamic: DynamicMonthlyPoint[] = [];
  const monthlySeries: MonthlySeriesPoint[] = MONTHS_ES.map((mName, idx) => {
    const mNum = idx + 1;
    const byYear: Record<number, number> = {};
    const cumByYear: Record<number, number> = {};
    let monthTotal = 0;

    for (const yr of trendYears) {
      const cnt = enabledBatches
        .filter((b) => b.year === yr && b.month === mNum)
        .reduce((s, b) => s + b.totalAppointments, 0);
      byYear[yr] = cnt;
      accByYear[yr] = (accByYear[yr] ?? 0) + cnt;
      cumByYear[yr] = accByYear[yr];
      monthTotal += cnt;
    }

    accAll += monthTotal;
    monthlySeriesDynamic.push({
      monthIndex: mNum,
      monthName: mName,
      monthShort: MONTHS_SHORT_ES[idx],
      total: monthTotal,
      acumulado: accAll,
      byYear,
      cumByYear,
    });

    const c25 = byYear[2025] ?? 0;
    const c26 = byYear[2026] ?? 0;
    acc25 += c25;
    acc26 += c26;

    return {
      monthIndex: mNum,
      monthName: mName,
      monthShort: MONTHS_SHORT_ES[idx],
      citas2025: c25,
      citas2026: c26,
      acumulado2025: acc25,
      acumulado2026: acc26,
      cupoMensual2027: cupoMensualPromedio2027,
    };
  });

  return {
    enabledBatchesCount: enabledBatches.length,
    totalBatchesCount: batches.length,
    availableYears,
    totalAppointmentsAllYears,
    totalRawRowsAllYears,
    epsList,
    byYearData,
    consolidatedAllYears,
    datos2025: { rows: datos2025Rows, totals: datos2025Totals },
    datos2026: { rows: datos2026Rows, totals: datos2026Totals },
    resumenEps: { rows: resumenRows, totals: resumenTotals },
    cupos2027Anual: { rows: cupos2027AnualRows, totals: cupos2027AnualTotals },
    cupos2027Mensual: { rows: cupos2027MensualRows, totals: cupos2027MensualTotals },
    especialistas2027: { rows: especialistasRows, totals: especialistasTotals },
    monthlySeries,
    monthlySeriesDynamic,
  };
}
