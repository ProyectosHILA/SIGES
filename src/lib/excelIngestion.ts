import * as XLSX from 'xlsx';
import {
  COLUMNS_26,
  DocumentBatch,
  EpsBatchRow,
  MONTHS_ES,
  SPECIALTIES,
  SourceFormat,
  SpecialtyName,
  VALIDATION_LIMITS,
} from '../types/analytics';

export interface ParsedDateValue {
  year: number;
  month: number; // 1..12
  day: number;
}

export interface DateSummaryEntry {
  year: number;
  month: number;
  count: number;
}

export interface ParsedExcelSheet {
  fileName: string;
  headers: string[];
  rawRows: Record<string, unknown>[];
  detectedFormat: SourceFormat;
  suggestedMapping: {
    epsColumn: string;
    specialtyColumn: string;
    specialistColumn: string;
    quantityColumn: string;
    dateColumn: string;
    matrixColumns: Record<string, SpecialtyName>;
  };
}

function normalizeText(input: unknown): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const SPECIALTY_ALIASES: Array<{ match: string[]; target: SpecialtyName; exclude?: string[] }> = [
  { match: ['alergolog', 'alergia'], target: 'Alergología' },
  { match: ['cirugia ped', 'cir ped', 'cir. ped'], target: 'Cirugía pediátrica' },
  { match: ['cirugia plast', 'cir plast', 'cir. plast'], target: 'Cirugía plástica' },
  { match: ['dermatolog'], target: 'Dermatología' },
  { match: ['endocrin'], target: 'Endocrinología ped.' },
  { match: ['gastroenterolog', 'gastro ped', 'gastroped', 'gastro'], target: 'Gastroenterología ped.' },
  { match: ['infectolog'], target: 'Infectología' },
  { match: ['medicina fam', 'med fam', 'med. fam'], target: 'Medicina familiar' },
  { match: ['nefrolog', 'nefroped'], target: 'Nefrología ped.' },
  { match: ['neumolog', 'neumoped'], target: 'Neumología ped.' },
  { match: ['neurocirug'], target: 'Neurocirugía' },
  { match: ['neurolog', 'neuroped'], target: 'Neurología ped.' },
  { match: ['nutricion', 'dietetica'], target: 'Nutrición y dietética' },
  { match: ['oftalmolog'], target: 'Oftalmología' },
  { match: ['ortoped', 'traumatolog'], target: 'Ortopedia y traumatología' },
  { match: ['otorrino'], target: 'Otorrinolaringología' },
  { match: ['psicolog'], target: 'Psicología' },
  {
    match: ['pediatria'],
    target: 'Pediatría',
    exclude: [
      'nefrolog',
      'neurolog',
      'neumolog',
      'endocrin',
      'gastro',
      'cirugia',
      'cardiolog',
      'hematolog',
      'oncolog',
      'reumatolog',
      'psiquiatr',
      'infectolog',
      'dermatolog',
      'urolog',
      'ortoped',
      'oftalmolog',
      'alergolog',
    ],
  },
];

const SPANISH_MONTH_MAP: Record<string, number> = {
  ene: 1, enero: 1, jan: 1,
  feb: 2, febrero: 2,
  mar: 3, marzo: 3,
  abr: 4, abril: 4, apr: 4,
  may: 5, mayo: 5,
  jun: 6, junio: 6,
  jul: 7, julio: 7,
  ago: 8, agosto: 8, aug: 8,
  sep: 9, sept: 9, septiembre: 9, set: 9,
  oct: 10, octubre: 10,
  nov: 11, noviembre: 11,
  dic: 12, diciembre: 12, dec: 12,
};

function parseExcelDateAnyYear(val: unknown): ParsedDateValue | null {
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const year = val.getUTCFullYear();
    const month = val.getUTCMonth() + 1;
    const day = val.getUTCDate();
    if (year >= 1950 && year <= 2035) {
      return { year, month, day };
    }
    return null;
  }

  if (typeof val === 'number' && Number.isFinite(val)) {
    // 18264 is 1950-01-01, 49309 is 2035-01-01
    if (val >= 18264 && val <= 49309) {
      const parsed = XLSX.SSF.parse_date_code(val);
      if (parsed && parsed.y >= 1950 && parsed.y <= 2035 && parsed.m >= 1 && parsed.m <= 12) {
        return { year: parsed.y, month: parsed.m, day: parsed.d };
      }
    }
    return null;
  }

  const str = String(val).trim();
  if (!str) return null;

  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (num >= 18264 && num <= 49309) {
      const parsed = XLSX.SSF.parse_date_code(num);
      if (parsed && parsed.y >= 1950 && parsed.y <= 2035) {
        return { year: parsed.y, month: parsed.m, day: parsed.d };
      }
    }
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time, e.g. "2025-01-02 08:00:00" or "2025-01-02 00:00:00.0")
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year >= 1950 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    const part1 = Number(dmyMatch[1]);
    const part2 = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += year >= 50 ? 1900 : 2000;

    if (year >= 1950 && year <= 2035) {
      let day = part1;
      let month = part2;
      if (part2 > 12 && part1 <= 12) {
        month = part1;
        day = part2;
      }
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { year, month, day };
      }
    }
  }

  // DD-mmm-YYYY
  const textMonthMatch = normalizeText(str).match(/^(\d{1,2})[-/\s]+([a-z]+)[-/\s]+(\d{2,4})(?:\s.*)?$/);
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const mStr = textMonthMatch[2];
    let year = Number(textMonthMatch[3]);
    if (year < 100) year += year >= 50 ? 1900 : 2000;
    const month = SPANISH_MONTH_MAP[mStr];
    if (month && year >= 1950 && year <= 2035 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  return null;
}

export function parseExcelDate(val: unknown): ParsedDateValue | null {
  const parsed = parseExcelDateAnyYear(val);
  if (!parsed) return null;
  if (parsed.year >= 2020 && parsed.year <= 2035) {
    return parsed;
  }
  return null;
}

export function matchSpecialty(raw: unknown): SpecialtyName | null {
  const norm = normalizeText(raw);
  if (!norm) return null;
  for (const spec of SPECIALTIES) {
    if (normalizeText(spec) === norm) return spec;
  }
  for (const alias of SPECIALTY_ALIASES) {
    if (alias.exclude?.some((ex) => norm.includes(ex))) continue;
    if (alias.match.some((kw) => norm.includes(kw))) {
      return alias.target;
    }
  }
  return null;
}

export function normalizeEpsName(raw: unknown): string {
  const str = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!str) return 'SIN EPS';
  return str.slice(0, VALIDATION_LIMITS.MAX_EPS_NAME_LEN).toUpperCase();
}

export function normalizeSpecialistName(raw: unknown): string {
  const str = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!str) return '';
  return str.slice(0, 120).toUpperCase();
}

function isLikelyPersonName(val: string): boolean {
  const str = val.trim().replace(/\s+/g, ' ');
  if (str.length < 7 || str.length > 65) return false;
  if (/\d/.test(str)) return false;
  const words = str.split(' ').filter(Boolean);
  if (words.length < 2 || words.length > 6) return false;
  if (isLikelyEpsValue(str)) return false;
  if (matchSpecialty(str) !== null) return false;
  const norm = normalizeText(str);
  if (
    norm.startsWith('consulta ') ||
    norm.includes('control ') ||
    norm.includes('procedimiento') ||
    norm.includes('valoracion') ||
    norm.includes('vereda') ||
    norm.includes('corregimiento') ||
    norm.includes('barrio') ||
    norm.includes('calle ') ||
    norm.includes('carrera ') ||
    norm.includes('manzana ') ||
    norm.includes('san juan de pasto')
  ) {
    return false;
  }
  return words.every((w) => /^[a-zA-Z\u00C0-\u024F.]{2,}$/.test(w));
}

export function parseNumericCell(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  const cleaned = String(val ?? '')
    .replace(/[^\d.,-]/g, '')
    .replace(/,/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

function isLikelyEpsValue(val: string): boolean {
  const nv = normalizeText(val);
  if (!nv || nv.length < 3) return false;
  if (
    nv === 'contributivo' ||
    nv === 'subsidiado' ||
    nv === 'vinculado' ||
    nv.startsWith('consulta de ')
  ) {
    return false;
  }
  const keywords = [
    'eps',
    'epsi',
    'sanitas',
    'colsanitas',
    'medisanitas',
    'sura',
    'nueva eps',
    'salud total',
    'salud mia',
    'compensar',
    'famisanar',
    'coosalud',
    'mutual',
    'cajacopi',
    'capital salud',
    'aliansalud',
    'savia',
    'asmet',
    'emssanar',
    'fomag',
    'particular',
    'policia',
    'sanidad',
    'soat',
    'arl',
    'comfenalco',
    'comfamiliar',
    'mallamas',
    'dusakawi',
    'anas',
    'pijaos',
    'ecoopsos',
    'sos',
    'proinsalud',
    'cosmitet',
    'prepagada',
    'positiva',
    'colpatria',
    'allianz',
    'mapfre',
    'bolivar',
    'fiduprevisora',
  ];
  return keywords.some((kw) => nv.includes(kw));
}

export interface DateColumnCandidate {
  header: string;
  colLetter: string;
  roleHint: string;
  yearsSummary: string;
  recentCount: number;
}

export function detectAllDateColumns(
  headers: string[],
  rawRows: Record<string, unknown>[],
): DateColumnCandidate[] {
  const sample = rawRows.slice(0, 250);
  const candidates: DateColumnCandidate[] = [];

  headers.forEach((h, idx) => {
    const nonEmpty = sample
      .map((r) => r[h])
      .filter((v) => v !== '' && v !== null && v !== undefined);
    if (nonEmpty.length === 0) return;

    const allDates = nonEmpty
      .map((v) => parseExcelDateAnyYear(v))
      .filter((d): d is ParsedDateValue => d !== null);

    if (allDates.length < Math.max(1, Math.floor(nonEmpty.length * 0.4))) return;

    const yearCounts = new Map<number, number>();
    let pre2023Count = 0;
    let recentCount = 0;

    for (const d of allDates) {
      yearCounts.set(d.year, (yearCounts.get(d.year) ?? 0) + 1);
      if (d.year < 2023) pre2023Count++;
      if (d.year >= 2024 && d.year <= 2027) recentCount++;
    }

    const yearsSummary = Array.from(yearCounts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([yr, cnt]) => `${yr} (${cnt})`)
      .join(', ');

    const colLetter = String.fromCharCode(65 + (idx % 26));
    let roleHint = 'Columna de fecha';
    if (pre2023Count > allDates.length * 0.2) {
      roleHint = 'Fecha de nacimiento (histórica)';
    } else if (idx === 11 || normalizeText(h) === 'columna12') {
      roleHint = 'Citas atendidas · Columna L (Principal)';
    } else if (idx === 10 || normalizeText(h) === 'columna11') {
      roleHint = 'Fecha de agendamiento (Col K)';
    } else if (idx === 23 || normalizeText(h) === 'columna24') {
      roleHint = 'Fecha cita (Col X)';
    }

    candidates.push({
      header: h,
      colLetter,
      roleHint,
      yearsSummary,
      recentCount,
    });
  });

  return candidates;
}

export async function parseExcelFile(file: File): Promise<ParsedExcelSheet> {
  const buffer = await file.arrayBuffer();
  // cellDates: false ensures exact Excel serial numbers with zero timezone shift
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('El archivo Excel no contiene hojas de cálculo válidas.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: true,
  });

  if (matrix.length === 0) {
    throw new Error('La hoja seleccionada está vacía.');
  }

  const firstRow = (matrix[0] ?? []).map((cell) => String(cell ?? '').trim());
  const hasRealHeaders = firstRow.some((h) => h.length > 0);
  const colCount = Math.max(26, firstRow.length);

  const headers: string[] = Array.from({ length: colCount }, (_, idx) => {
    const val = firstRow[idx];
    if (hasRealHeaders && val) return val;
    return `Columna${idx + 1}`;
  });

  const dataRows = matrix.slice(hasRealHeaders ? 1 : 0);
  const rawRows: Record<string, unknown>[] = [];

  for (const row of dataRows) {
    const arr = row as unknown[];
    const hasAnyValue = arr.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const obj: Record<string, unknown> = {};
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i]] = arr[i] ?? '';
    }
    rawRows.push(obj);
  }

  if (rawRows.length === 0) {
    throw new Error('No se encontraron filas con datos en el archivo.');
  }

  const matrixColumns: Record<string, SpecialtyName> = {};
  for (const h of headers) {
    const spec = matchSpecialty(h);
    if (spec) matrixColumns[h] = spec;
  }

  const isColumnas26 = headers.some((h) => /^Columna\d+$/i.test(h));
  let epsColumn = headers[0] ?? 'Columna1';
  let specialtyColumn = headers[1] ?? 'Columna2';
  let specialistColumn = '';
  let quantityColumn = '';
  let dateColumn = '';
  let explicitEpsFound = false;
  let explicitSpecFound = false;
  let explicitSpecialistFound = false;
  let explicitDateFound = false;

  // 1. Check explicit header names
  for (const h of headers) {
    const nh = normalizeText(h);
    if (nh.includes('eps') || nh.includes('pagador') || nh.includes('aseguradora') || nh.includes('entidad')) {
      epsColumn = h;
      explicitEpsFound = true;
    } else if (nh.includes('especialidad') || nh.includes('servicio') || nh.includes('subespecialidad')) {
      specialtyColumn = h;
      explicitSpecFound = true;
    } else if (
      nh.includes('especialista') ||
      nh.includes('medico') ||
      nh.includes('profesional') ||
      nh.includes('doctor')
    ) {
      if (!specialistColumn) {
        specialistColumn = h;
        explicitSpecialistFound = true;
      }
    } else if (nh === 'cantidad' || nh === 'citas' || nh.includes('cant_') || nh.includes('nro_citas')) {
      if (!quantityColumn) quantityColumn = h;
    } else if (
      (nh.includes('fecha_cita') ||
        nh.includes('f_cita') ||
        nh.includes('f_atencion') ||
        nh.includes('fecha cita') ||
        nh.includes('fecha atencion') ||
        nh.includes('fecha')) &&
      !nh.includes('nacimiento') &&
      !nh.includes('agendamiento') &&
      !nh.includes('solicitud')
    ) {
      if (!dateColumn) {
        dateColumn = h;
        explicitDateFound = true;
      }
    }
  }

  // 2. Scan sample values across first 150 rows for accurate detection
  const sample = rawRows.slice(0, 150);
  let bestSpecScore = 0;
  let bestEpsScore = 0;
  let bestSpecialistScore = 0;

  interface DateCandidateScore {
    header: string;
    idx: number;
    score: number;
  }
  const dateScores: DateCandidateScore[] = [];

  headers.forEach((h, idx) => {
    const rawVals = sample.map((r) => r[h]).filter((v) => v !== '' && v !== null && v !== undefined);
    if (rawVals.length === 0) return;

    if (!explicitSpecFound) {
      const specHits = rawVals.filter((v) => matchSpecialty(v) !== null).length;
      if (specHits > 0) {
        const avgLen =
          rawVals.reduce<number>((sum, v) => sum + String(v).trim().length, 0) / rawVals.length;
        const cleanBonus = avgLen <= 42 ? 25 : 0;
        const weightedSpecScore = specHits + cleanBonus;
        if (weightedSpecScore > bestSpecScore) {
          bestSpecScore = weightedSpecScore;
          specialtyColumn = h;
        }
      }
    }

    if (!explicitEpsFound) {
      const epsHits = rawVals.filter((v) => isLikelyEpsValue(String(v))).length;
      if (epsHits > bestEpsScore) {
        bestEpsScore = epsHits;
        epsColumn = h;
      }
    }

    if (!explicitDateFound) {
      const allDates = rawVals
        .map((v) => parseExcelDateAnyYear(v))
        .filter((d): d is ParsedDateValue => d !== null);

      if (allDates.length >= Math.max(1, Math.floor(rawVals.length * 0.4))) {
        const pre2023Count = allDates.filter((d) => d.year < 2023).length;
        const validWindowCount = allDates.filter((d) => d.year >= 2020 && d.year <= 2035).length;

        // Exclude birthdate columns (many years < 2023) and prioritize Column L (Columna12, index 11) for attended appointments
        if (pre2023Count <= allDates.length * 0.2 && validWindowCount > 0) {
          const isColL = idx === 11 || normalizeText(h) === 'columna12';
          const isColX = idx === 23 || normalizeText(h) === 'columna24';
          const isColK = idx === 10 || normalizeText(h) === 'columna11';
          const bonus = isColL ? 300 : isColX ? 100 : isColK ? -50 : 0;
          const score = validWindowCount + bonus;
          dateScores.push({ header: h, idx, score });
        }
      }
    }

    if (!explicitSpecialistFound && h !== epsColumn && h !== specialtyColumn && h !== dateColumn) {
      const personHits = rawVals.filter((v) => isLikelyPersonName(String(v))).length;
      if (personHits >= Math.max(1, Math.floor(rawVals.length * 0.5))) {
        const uniqueCount = new Set(rawVals.map((v) => normalizeSpecialistName(v))).size;
        // Doctors repeat across rows (lower unique ratio than patient names in Columna4)
        const repetitionBonus = uniqueCount <= rawVals.length * 0.65 ? 80 : 0;
        const isColR = idx === 17 || normalizeText(h) === 'columna18';
        const isPatientColD = idx === 3 || normalizeText(h) === 'columna4';
        const score = personHits + repetitionBonus + (isColR ? 150 : 0) - (isPatientColD ? 150 : 0);
        if (score > bestSpecialistScore) {
          bestSpecialistScore = score;
          specialistColumn = h;
        }
      }
    }
  });

  if (!explicitDateFound && dateScores.length > 0) {
    dateScores.sort((a, b) => b.score - a.score);
    dateColumn = dateScores[0].header;
  }

  const detectedFormat: SourceFormat =
    Object.keys(matrixColumns).length >= 3
      ? 'tabular_eps'
      : isColumnas26
        ? 'columnas_26'
        : 'transaccional';

  return {
    fileName: file.name.slice(0, VALIDATION_LIMITS.MAX_FILE_NAME_LEN),
    headers,
    rawRows,
    detectedFormat,
    suggestedMapping: {
      epsColumn,
      specialtyColumn,
      specialistColumn,
      quantityColumn,
      dateColumn,
      matrixColumns,
    },
  };
}

export function analyzeDateColumnBreakdown(
  rawRows: Record<string, unknown>[],
  dateColumn: string,
): {
  entries: DateSummaryEntry[];
  matchedRows: number;
  unmatchedRows: number;
  primaryYear: number | null;
  primaryMonth: number | null;
} {
  if (!dateColumn) {
    return {
      entries: [],
      matchedRows: 0,
      unmatchedRows: rawRows.length,
      primaryYear: null,
      primaryMonth: null,
    };
  }

  const counts = new Map<string, DateSummaryEntry>();
  let matchedRows = 0;
  let unmatchedRows = 0;

  for (const row of rawRows) {
    const parsed = parseExcelDate(row[dateColumn]);
    if (!parsed) {
      unmatchedRows++;
      continue;
    }
    matchedRows++;
    const key = `${parsed.year}-${String(parsed.month).padStart(2, '0')}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      counts.set(key, { year: parsed.year, month: parsed.month, count: 1 });
    }
  }

  const entries = Array.from(counts.values()).sort(
    (a, b) => a.year - b.year || a.month - b.month,
  );
  const top = [...entries].sort((a, b) => b.count - a.count)[0];

  return {
    entries,
    matchedRows,
    unmatchedRows,
    primaryYear: top?.year ?? null,
    primaryMonth: top?.month ?? null,
  };
}

export interface PeriodBatchResult {
  year: number;
  month: number;
  epsRows: EpsBatchRow[];
  specialistRows: Array<{
    specialist: string;
    specialty: SpecialtyName;
    appointments: number;
    days: Record<string, number>;
  }>;
  totalAppointments: number;
  rawRowCount: number;
}

export function aggregateParsedRowsByPeriod(
  parsed: ParsedExcelSheet,
  mode: 'transaccional' | 'matriz',
  mapping: {
    epsColumn: string;
    specialtyColumn: string;
    specialistColumn?: string;
    quantityColumn: string;
    dateColumn: string;
    useDateColumnSplit: boolean;
    fallbackYear: number;
    fallbackMonth: number;
    matrixColumns: Record<string, SpecialtyName>;
  },
): {
  periodBatches: PeriodBatchResult[];
  skippedRows: number;
  unmatchedSpecialtySamples: string[];
} {
  type SpecialistAcc = {
    specialist: string;
    specialty: SpecialtyName;
    appointments: number;
    days: Record<string, number>;
  };

  type PeriodAcc = {
    year: number;
    month: number;
    rawRowCount: number;
    epsMap: Map<string, Record<SpecialtyName, number>>;
    specialistMap: Map<string, SpecialistAcc>;
  };

  const periods = new Map<string, PeriodAcc>();
  let skippedRows = 0;
  const unmatchedSet = new Set<string>();

  const ensurePeriod = (year: number, month: number): PeriodAcc => {
    const pKey = `${year}-${String(month).padStart(2, '0')}`;
    if (!periods.has(pKey)) {
      periods.set(pKey, {
        year,
        month,
        rawRowCount: 0,
        epsMap: new Map(),
        specialistMap: new Map(),
      });
    }
    return periods.get(pKey)!;
  };

  const ensureEps = (acc: PeriodAcc, epsName: string) => {
    if (!acc.epsMap.has(epsName)) {
      const empty = {} as Record<SpecialtyName, number>;
      for (const s of SPECIALTIES) empty[s] = 0;
      acc.epsMap.set(epsName, empty);
    }
    return acc.epsMap.get(epsName)!;
  };

  for (const row of parsed.rawRows) {
    const rawEps = String(row[mapping.epsColumn] ?? '').trim();
    if (!rawEps) {
      skippedRows++;
      continue;
    }
    const normEps = normalizeEpsName(rawEps);
    if (normEps === 'TOTAL' || normEps === 'TOTAL GENERAL' || normEps === 'SUBTOTAL') {
      continue;
    }

    let rowYear = mapping.fallbackYear;
    let rowMonth = mapping.fallbackMonth;
    let rowDay = 1;

    if (mapping.useDateColumnSplit && mapping.dateColumn) {
      const parsedDate = parseExcelDate(row[mapping.dateColumn]);
      if (parsedDate) {
        rowYear = parsedDate.year;
        rowMonth = parsedDate.month;
        rowDay = parsedDate.day;
      }
    }

    const periodAcc = ensurePeriod(rowYear, rowMonth);
    periodAcc.rawRowCount++;
    const bucket = ensureEps(periodAcc, normEps);

    if (mode === 'matriz') {
      for (const [colName, spec] of Object.entries(mapping.matrixColumns)) {
        const count = parseNumericCell(row[colName]);
        if (count > 0) {
          bucket[spec] += count;
        }
      }
    } else {
      const rawSpec = row[mapping.specialtyColumn];
      const matchedSpec = matchSpecialty(rawSpec);
      if (!matchedSpec) {
        const strSpec = String(rawSpec ?? '').trim();
        if (strSpec) unmatchedSet.add(strSpec);
        skippedRows++;
        continue;
      }
      const qty = mapping.quantityColumn ? parseNumericCell(row[mapping.quantityColumn]) : 1;
      if (qty > 0) {
        bucket[matchedSpec] += qty;

        if (mapping.specialistColumn) {
          const specName = normalizeSpecialistName(row[mapping.specialistColumn]);
          if (specName) {
            const sKey = `${specName}|||${matchedSpec}`;
            let sAcc = periodAcc.specialistMap.get(sKey);
            if (!sAcc) {
              sAcc = {
                specialist: specName,
                specialty: matchedSpec,
                appointments: 0,
                days: {},
              };
              periodAcc.specialistMap.set(sKey, sAcc);
            }
            sAcc.appointments += qty;
            const dKey = String(rowDay);
            sAcc.days[dKey] = (sAcc.days[dKey] ?? 0) + qty;
          }
        }
      }
    }
  }

  const periodBatches: PeriodBatchResult[] = Array.from(periods.values())
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .map((p) => {
      const epsRows: EpsBatchRow[] = Array.from(p.epsMap.entries())
        .map(([eps, specialties]) => {
          const total = SPECIALTIES.reduce((sum, s) => sum + (specialties[s] ?? 0), 0);
          return { eps, total, specialties: { ...specialties } };
        })
        .filter((r) => r.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, VALIDATION_LIMITS.MAX_EPS_ROWS);

      const specialistRows = Array.from(p.specialistMap.values())
        .filter((s) => s.appointments > 0)
        .sort(
          (a, b) =>
            a.specialist.localeCompare(b.specialist) || a.specialty.localeCompare(b.specialty),
        )
        .slice(0, 400);

      return {
        year: p.year,
        month: p.month,
        epsRows,
        specialistRows,
        totalAppointments: epsRows.reduce((s, r) => s + r.total, 0),
        rawRowCount: p.rawRowCount,
      };
    })
    .filter((p) => p.epsRows.length > 0 && p.totalAppointments > 0);

  if (periodBatches.length === 0) {
    throw new Error(
      `No se pudieron consolidar citas válidas. ${
        unmatchedSet.size > 0
          ? `Especialidades no reconocidas: ${Array.from(unmatchedSet).slice(0, 5).join(', ')}.`
          : 'Verifica la columna de EPS y Especialidad.'
      }`,
    );
  }

  return {
    periodBatches,
    skippedRows,
    unmatchedSpecialtySamples: Array.from(unmatchedSet).slice(0, 10),
  };
}

export function downloadExcelTemplate26Cols(): void {
  const wb = XLSX.utils.book_new();

  const sampleRows = [
    Object.fromEntries(
      COLUMNS_26.map((c, idx) => {
        if (idx === 0) return [c, 'NUEVA EPS'];
        if (idx === 1) return [c, 'Pediatría'];
        if (idx === 2) return [c, 145];
        if (idx === 10) return [c, '10/11/2025']; // Columna K (agendamiento)
        if (idx === 11) return [c, '15/11/2025']; // Columna L (Columna12) fecha cita atendida
        return [c, ''];
      }),
    ),
    Object.fromEntries(
      COLUMNS_26.map((c, idx) => {
        if (idx === 0) return [c, 'EPS SURA'];
        if (idx === 1) return [c, 'Alergología'];
        if (idx === 2) return [c, 64];
        if (idx === 10) return [c, '18/11/2025'];
        if (idx === 11) return [c, '22/11/2025'];
        return [c, ''];
      }),
    ),
  ];

  const ws1 = XLSX.utils.json_to_sheet(sampleRows, { header: COLUMNS_26 });
  XLSX.utils.book_append_sheet(wb, ws1, 'Datos_Columna1_26');

  const matrixHeaderRow: Record<string, unknown> = {
    Columna1: 'SANITAS EPS',
  };
  SPECIALTIES.forEach((spec, idx) => {
    matrixHeaderRow[`Columna${idx + 2}`] = 25 + idx * 4;
  });
  for (let i = 20; i <= 26; i++) {
    matrixHeaderRow[`Columna${i}`] = i === 20 ? '2025-11-15' : '';
  }
  const ws2 = XLSX.utils.json_to_sheet([matrixHeaderRow], { header: COLUMNS_26 });
  XLSX.utils.book_append_sheet(wb, ws2, 'Formato_Matriz_26Cols');

  XLSX.writeFile(wb, 'Plantilla_Carga_Mensual_Columna1_a_Columna26.xlsx');
}

export function exportTableToExcel(
  sheetName: string,
  headers: string[],
  rows: (string | number)[][],
  totalsRow: (string | number)[],
  fileName: string,
): void {
  const wb = XLSX.utils.book_new();
  const aoa = [headers, ...rows, totalsRow];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

export function buildSampleHospitalBatches(ownerId: string): Omit<DocumentBatch, 'createdAt' | 'updatedAt'>[] {
  const epsList = [
    { name: 'NUEVA EPS', weight: 0.24 },
    { name: 'EPS SURA', weight: 0.19 },
    { name: 'SANITAS EPS', weight: 0.17 },
    { name: 'SALUD TOTAL EPS', weight: 0.13 },
    { name: 'COMPENSAR EPS', weight: 0.10 },
    { name: 'FAMISANAR EPS', weight: 0.08 },
    { name: 'COOSALUD EPS', weight: 0.05 },
    { name: 'PARTICULAR / OTROS', weight: 0.04 },
  ];

  const baseMonthlySpecialty: Record<SpecialtyName, number> = {
    'Alergología': 190,
    'Cirugía pediátrica': 310,
    'Cirugía plástica': 140,
    'Dermatología': 260,
    'Endocrinología ped.': 220,
    'Gastroenterología ped.': 280,
    'Infectología': 155,
    'Medicina familiar': 340,
    'Nefrología ped.': 165,
    'Neumología ped.': 295,
    'Neurocirugía': 125,
    'Neurología ped.': 315,
    'Nutrición y dietética': 275,
    'Oftalmología': 330,
    'Ortopedia y traumatología': 410,
    'Otorrinolaringología': 360,
    'Pediatría': 920,
    'Psicología': 390,
  };

  const batches: Omit<DocumentBatch, 'createdAt' | 'updatedAt'>[] = [];
  const nowStamp = Date.now();

  const createBatchForPeriod = (
    year: number,
    month: number,
    seasonFactor: number,
    growthFactor: number,
    seq: number,
  ) => {
    const epsRows: EpsBatchRow[] = epsList.map((eps, eIdx) => {
      const specialties: Record<string, number> = {};
      let total = 0;
      SPECIALTIES.forEach((spec, sIdx) => {
        const variance = 0.92 + ((eIdx * 7 + sIdx * 3 + month) % 17) * 0.01;
        const val = Math.round(
          baseMonthlySpecialty[spec] * eps.weight * seasonFactor * growthFactor * variance,
        );
        specialties[spec] = val;
        total += val;
      });
      return { eps: eps.name, total, specialties };
    });

    const totalAppointments = epsRows.reduce((s, r) => s + r.total, 0);
    const monthName = MONTHS_ES[month - 1];

    batches.push({
      id: `demo_${year}_${String(month).padStart(2, '0')}_${nowStamp}_${seq}`,
      ownerId,
      fileName: `Citas_Mensuales_${monthName}_${year}_Columna26.xlsx`,
      year,
      month,
      periodLabel: `${monthName} ${year}`,
      enabled: true,
      sourceFormat: 'columnas_26',
      rawRowCount: totalAppointments,
      totalAppointments,
      columnMapping: {
        Columna1: 'EPS / pagador',
        Columna2: 'Especialidad',
        Columna3: 'Cantidad',
        Columna11: 'Fecha',
      },
      epsRows,
      notes: `Lote consolidado de ${monthName} ${year} importado desde plantilla de 26 columnas.`,
    });
  };

  for (let m = 1; m <= 12; m++) {
    const season = 0.94 + Math.sin((m / 12) * Math.PI) * 0.14;
    createBatchForPeriod(2025, m, season, 1.0, m);
  }
  for (let m = 1; m <= 11; m++) {
    const season = 0.96 + Math.sin((m / 12) * Math.PI) * 0.14;
    const cutoffFactor = m === 11 ? 25 / 30 : 1.0;
    createBatchForPeriod(2026, m, season * cutoffFactor, 1.09, 20 + m);
  }

  return batches;
}
