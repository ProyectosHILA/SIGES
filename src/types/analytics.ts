export const SPECIALTIES = [
  'Alergología',
  'Cirugía pediátrica',
  'Cirugía plástica',
  'Dermatología',
  'Endocrinología ped.',
  'Gastroenterología ped.',
  'Infectología',
  'Medicina familiar',
  'Nefrología ped.',
  'Neumología ped.',
  'Neurocirugía',
  'Neurología ped.',
  'Nutrición y dietética',
  'Oftalmología',
  'Ortopedia y traumatología',
  'Otorrinolaringología',
  'Pediatría',
  'Psicología',
] as const;

export type SpecialtyName = (typeof SPECIALTIES)[number];

export const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const MONTHS_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

export const COLUMNS_26 = Array.from({ length: 26 }, (_, i) => `Columna${i + 1}`);

export const VALIDATION_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  MAX_ID_LEN: 128,
  MAX_FILE_NAME_LEN: 180,
  MAX_PERIOD_LABEL_LEN: 40,
  MAX_EPS_NAME_LEN: 120,
  MAX_NOTES_LEN: 400,
  MAX_INSTITUTION_LEN: 140,
  MAX_EPS_ROWS: 150,
} as const;

export type SourceFormat = 'columnas_26' | 'tabular_eps' | 'transaccional';

export interface EpsBatchRow {
  eps: string;
  total: number;
  specialties: Record<string, number>;
}

export interface SpecialistDailyDetail {
  specialist: string;
  specialty: SpecialtyName;
  appointments: number;
  days: Record<string, number>;
}

export interface DocumentBatch {
  id: string;
  ownerId: string;
  fileName: string;
  year: number;
  month: number;
  periodLabel: string;
  enabled: boolean;
  sourceFormat: SourceFormat;
  rawRowCount: number;
  totalAppointments: number;
  columnMapping: Record<string, string>;
  epsRows: EpsBatchRow[];
  specialistRows?: SpecialistDailyDetail[];
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceSettings {
  ownerId: string;
  institutionName: string;
  cutoffDayOfYear2026: number; // e.g., 329 for Nov 25
  workingDaysPerYear: number; // e.g., 240
  hoursPerSpecialistYear: number; // e.g., 1920
  defaultGrowth2027Pct: number; // e.g., 8
  specialtyMinutes: Record<string, number>;
  epsGrowthOverrides: Record<string, number>;
  savedColumnMapping: Record<string, string>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumenEpsRow {
  eps: string;
  citas2025: number;
  citas2026Nov: number;
  proyectado2026: number;
  variacionPct: number;
  participacion2025: number;
  participacion2026: number;
  cupo2027Anual: number;
  cupo2027Mensual: number;
  participacion2027: number;
}

export interface DatosAnualesRow {
  eps: string;
  specialties: Record<SpecialtyName, number>;
  total: number;
}

export interface Cupos2027AnualRow {
  eps: string;
  specialties: Record<SpecialtyName, number>;
  total: number;
  porcentajeTotal: number;
}

export interface Cupos2027MensualRow {
  eps: string;
  specialties: Record<SpecialtyName, number>;
  total: number;
}

export interface Especialistas2027Row {
  especialidad: SpecialtyName;
  citas2025: number;
  citas2026Nov: number;
  proyectado2026: number;
  variacionPct: number;
  cupos2027: number;
  cupos2027Mes: number;
  citasPorDiaHabil: number;
  minPorConsulta: number;
  horasAnio: number;
  especialistasTC: number;
}

export interface MonthlySeriesPoint {
  monthIndex: number;
  monthName: string;
  monthShort: string;
  citas2025: number;
  citas2026: number;
  acumulado2025: number;
  acumulado2026: number;
  cupoMensual2027: number;
}

export type AppView =
  | 'inicio'
  | 'dashboard'
  | 'resumen_eps'
  | 'datos_anuales'
  | 'cupos_2027'
  | 'especialistas_2027'
  | 'calendario_especialistas'
  | 'informes'
  | 'gestion_documental';

export const DEFAULT_SPECIALTY_MINUTES: Record<SpecialtyName, number> = {
  'Alergología': 25,
  'Cirugía pediátrica': 20,
  'Cirugía plástica': 25,
  'Dermatología': 20,
  'Endocrinología ped.': 30,
  'Gastroenterología ped.': 30,
  'Infectología': 30,
  'Medicina familiar': 20,
  'Nefrología ped.': 30,
  'Neumología ped.': 25,
  'Neurocirugía': 25,
  'Neurología ped.': 30,
  'Nutrición y dietética': 30,
  'Oftalmología': 20,
  'Ortopedia y traumatología': 20,
  'Otorrinolaringología': 20,
  'Pediatría': 20,
  'Psicología': 40,
};

export function createDefaultWorkspaceSettings(ownerId: string): WorkspaceSettings {
  return {
    ownerId,
    institutionName: 'Hospital Infantil · Planeación Asistencial',
    cutoffDayOfYear2026: 329,
    workingDaysPerYear: 240,
    hoursPerSpecialistYear: 1920,
    defaultGrowth2027Pct: 8,
    specialtyMinutes: { ...DEFAULT_SPECIALTY_MINUTES },
    epsGrowthOverrides: {},
    savedColumnMapping: {},
  };
}
