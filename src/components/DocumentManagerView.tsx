import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Power,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ParsedExcelSheet,
  aggregateParsedRowsByPeriod,
  analyzeDateColumnBreakdown,
  detectAllDateColumns,
  downloadExcelTemplate26Cols,
  parseExcelDate,
  parseExcelFile,
} from '../lib/excelIngestion';
import {
  DocumentBatch,
  MONTHS_ES,
  SPECIALTIES,
  SpecialtyName,
  VALIDATION_LIMITS,
} from '../types/analytics';

interface DocumentManagerViewProps {
  batches: DocumentBatch[];
  onSaveBatches: (
    batches: Omit<DocumentBatch, 'createdAt' | 'updatedAt'>[],
    options?: { replaceExisting?: boolean },
  ) => Promise<void>;
  onToggleBatch: (batch: DocumentBatch) => Promise<void>;
  onUpdateBatchPeriod: (batch: DocumentBatch, year: number, month: number) => Promise<void>;
  onDeleteBatch: (batchId: string) => Promise<void>;
  onDeleteAllBatches: () => Promise<void>;
  ownerId: string;
}

export const DocumentManagerView: React.FC<DocumentManagerViewProps> = ({
  batches,
  onSaveBatches,
  onToggleBatch,
  onUpdateBatchPeriod,
  onDeleteBatch,
  onDeleteAllBatches,
  ownerId,
}) => {
  const [parsed, setParsed] = useState<ParsedExcelSheet | null>(null);
  const [mode, setMode] = useState<'transaccional' | 'matriz'>('transaccional');
  const [epsCol, setEpsCol] = useState('Columna17');
  const [specCol, setSpecCol] = useState('Columna19');
  const [specialistCol, setSpecialistCol] = useState('Columna18');
  const [qtyCol, setQtyCol] = useState('');
  const [dateCol, setDateCol] = useState('Columna12');
  const [useDateColumnSplit, setUseDateColumnSplit] = useState(true);
  const [replaceExistingOnSave, setReplaceExistingOnSave] = useState(false);
  const [matrixCols, setMatrixCols] = useState<Record<string, SpecialtyName>>({});
  const [fallbackYear, setFallbackYear] = useState<number>(2025);
  const [fallbackMonth, setFallbackMonth] = useState<number>(1);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const dateBreakdown = useMemo(() => {
    if (!parsed) return null;
    return analyzeDateColumnBreakdown(parsed.rawRows, dateCol);
  }, [parsed, dateCol]);

  const dateCandidates = useMemo(() => {
    if (!parsed) return [];
    return detectAllDateColumns(parsed.headers, parsed.rawRows);
  }, [parsed]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const result = await parseExcelFile(file);
      setParsed(result);
      setEpsCol(result.suggestedMapping.epsColumn);
      setSpecCol(result.suggestedMapping.specialtyColumn);
      setSpecialistCol(result.suggestedMapping.specialistColumn);
      setQtyCol(result.suggestedMapping.quantityColumn);
      const detectedDateCol = result.suggestedMapping.dateColumn || result.headers[11] || '';
      setDateCol(detectedDateCol);
      setMatrixCols(result.suggestedMapping.matrixColumns);
      setMode(
        Object.keys(result.suggestedMapping.matrixColumns).length >= 3
          ? 'matriz'
          : 'transaccional',
      );

      const breakdown = analyzeDateColumnBreakdown(result.rawRows, detectedDateCol);
      if (breakdown.primaryYear) {
        setFallbackYear(breakdown.primaryYear);
        setFallbackMonth(breakdown.primaryMonth ?? 1);
        setUseDateColumnSplit(true);
      }
      setReplaceExistingOnSave(batches.length > 0 && breakdown.entries.length > 1);

      setStatusMsg(
        `Archivo leído: ${result.rawRows.length.toLocaleString('es-CO')} filas · EPS: ${result.suggestedMapping.epsColumn} · Especialidad: ${result.suggestedMapping.specialtyColumn} · Especialista: ${result.suggestedMapping.specialistColumn || 'Sin detectar'} · Fecha cita: ${detectedDateCol || 'Manual'}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el archivo Excel.');
    }
    e.target.value = '';
  };

  const handleDateColChange = (nextCol: string) => {
    setDateCol(nextCol);
    if (!parsed) return;
    const breakdown = analyzeDateColumnBreakdown(parsed.rawRows, nextCol);
    if (breakdown.primaryYear) {
      setFallbackYear(breakdown.primaryYear);
      setFallbackMonth(breakdown.primaryMonth ?? 1);
    }
  };

  const handleMatrixColChange = (colName: string, specValue: string) => {
    setMatrixCols((prev) => {
      const next = { ...prev };
      if (!specValue) {
        delete next[colName];
      } else {
        next[colName] = specValue as SpecialtyName;
      }
      return next;
    });
  };

  const handleConfirmUpload = async () => {
    if (!parsed) return;

    setErrorMsg('');
    setIsSaving(true);
    try {
      const { periodBatches, skippedRows, unmatchedSpecialtySamples } = aggregateParsedRowsByPeriod(
        parsed,
        mode,
        {
          epsColumn: epsCol,
          specialtyColumn: specCol,
          specialistColumn: specialistCol,
          quantityColumn: qtyCol,
          dateColumn: dateCol,
          useDateColumnSplit: useDateColumnSplit && Boolean(dateCol),
          fallbackYear,
          fallbackMonth,
          matrixColumns: matrixCols,
        },
      );

      const nowStamp = Date.now();
      const batchesToSave: Omit<DocumentBatch, 'createdAt' | 'updatedAt'>[] = periodBatches.map(
        (pb, idx) => {
          const cleanId = `v3_${pb.year}_${String(pb.month).padStart(2, '0')}_${nowStamp}_${idx}`;
          const periodLabel = `${MONTHS_ES[pb.month - 1]} ${pb.year}`.slice(
            0,
            VALIDATION_LIMITS.MAX_PERIOD_LABEL_LEN,
          );

          const columnMapping: Record<string, string> =
            mode === 'matriz'
              ? { epsColumn: epsCol, dateColumn: dateCol || 'manual', modo: 'matriz', ...matrixCols }
              : {
                  epsColumn: epsCol,
                  specialtyColumn: specCol,
                  specialistColumn: specialistCol || 'no_aplica',
                  quantityColumn: qtyCol || '1_por_fila',
                  dateColumn: dateCol || 'manual',
                };

          return {
            id: cleanId,
            ownerId,
            fileName:
              periodBatches.length > 1
                ? `${parsed.fileName} (${MONTHS_ES[pb.month - 1].slice(0, 3)} ${pb.year})`.slice(
                    0,
                    VALIDATION_LIMITS.MAX_FILE_NAME_LEN,
                  )
                : parsed.fileName,
            year: pb.year,
            month: pb.month,
            periodLabel,
            enabled: true,
            sourceFormat: parsed.detectedFormat,
            rawRowCount: pb.rawRowCount,
            totalAppointments: pb.totalAppointments,
            columnMapping,
            epsRows: pb.epsRows,
            specialistRows: pb.specialistRows,
            notes: (
              notes.trim() ||
              `Carga ${periodLabel} · Fecha: ${dateCol || 'Manual'} (${skippedRows} filas omitidas).`
            ).slice(0, VALIDATION_LIMITS.MAX_NOTES_LEN),
          };
        },
      );

      await onSaveBatches(batchesToSave, { replaceExisting: replaceExistingOnSave });

      const totalSaved = batchesToSave.reduce((s, b) => s + b.totalAppointments, 0);
      setParsed(null);
      setNotes('');
      setStatusMsg(
        `Consolidado exitoso: ${batchesToSave.length} lote(s) guardados (+${totalSaved.toLocaleString('es-CO')} citas).${
          unmatchedSpecialtySamples.length > 0
            ? ` Especialidades omitidas por no coincidir: ${unmatchedSpecialtySamples.join(', ')}.`
            : ''
        }`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al consolidar el documento.');
    } finally {
      setIsSaving(false);
    }
  };

  const enabledCount = batches.filter((b) => b.enabled).length;
  const totalEnabledAppointments = batches
    .filter((b) => b.enabled)
    .reduce((s, b) => s + b.totalAppointments, 0);

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-blue-200/80 rounded-xl p-5 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Gestión Documental e Ingesta Inteligente Excel (Columna1–Columna26)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Lee automáticamente las fechas de las citas atendidas en la Columna L (Columna12), EPS
            (Columna17/Q) y Especialidad (Columna19/S) para organizar tus archivos por año y mes real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={downloadExcelTemplate26Cols}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar plantilla 26 columnas
          </button>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="bg-white border-2 border-dashed border-blue-300 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Subir archivo Excel mensual (.xlsx, .xls, .csv)
              </h2>
              <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
                Detecta automáticamente <span className="text-blue-700 font-semibold font-mono">Columna1</span>–
                <span className="text-blue-700 font-semibold font-mono">Columna26</span> y organiza las
                citas atendidas según la fecha de la{' '}
                <span className="text-blue-700 font-semibold">Columna L (Columna12)</span> por año y mes.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-4 h-4" />
            Seleccionar archivo Excel
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {errorMsg && (
          <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {errorMsg}
          </p>
        )}
        {statusMsg && !errorMsg && (
          <p className="mt-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            {statusMsg}
          </p>
        )}
      </div>

      {/* Interactive Smart Column Mapper */}
      {parsed && (
        <section className="bg-white border border-blue-300 rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-blue-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Mapeo Inteligente de Columnas · {parsed.fileName}
              </h3>
              <p className="text-xs text-slate-500">
                Verifica qué columna corresponde a EPS, Especialidad y Fecha de cita atendida (Columna L / Columna12).
              </p>
            </div>

            <div className="inline-flex p-1 bg-blue-50 border border-blue-200 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('transaccional')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === 'transaccional' ? 'bg-blue-700 text-white' : 'text-slate-700'
                }`}
              >
                Modo Transaccional (EPS + Especialidad)
              </button>
              <button
                type="button"
                onClick={() => setMode('matriz')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === 'matriz' ? 'bg-blue-700 text-white' : 'text-slate-700'
                }`}
              >
                Modo Matriz (EPS × Columnas Especialidad)
              </button>
            </div>
          </div>

          {/* Date Column Breakdown Diagnostic */}
          <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-950">
                <Calendar className="w-4 h-4 text-blue-700" />
                <span>
                  Fechas detectadas en {dateCol || 'Sin columna de fecha'}:{' '}
                  {dateBreakdown?.matchedRows.toLocaleString('es-CO') ?? 0} de{' '}
                  {parsed.rawRows.length.toLocaleString('es-CO')} filas
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-blue-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useDateColumnSplit}
                  onChange={(e) => setUseDateColumnSplit(e.target.checked)}
                  className="rounded border-blue-400 text-blue-700"
                />
                <span>Separar automáticamente por año y mes según {dateCol || 'la columna de fecha'}</span>
              </label>
            </div>

            {dateCandidates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-blue-900">
                  Columnas con fechas detectadas (haz clic para elegir cuál usar como Fecha de la Cita):
                </p>
                <div className="flex flex-wrap gap-2">
                  {dateCandidates.map((cand) => {
                    const isSelected = cand.header === dateCol;
                    return (
                      <button
                        key={cand.header}
                        type="button"
                        onClick={() => handleDateColChange(cand.header)}
                        className={`text-left px-3 py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-700 text-white border-blue-800 font-semibold'
                            : 'bg-white text-slate-700 border-blue-200 hover:bg-blue-100/60'
                        }`}
                      >
                        <span className="font-mono">
                          {cand.header} ({cand.colLetter})
                        </span>{' '}
                        · {cand.roleHint} ·{' '}
                        <span className={isSelected ? 'text-blue-100' : 'text-blue-700'}>
                          {cand.yearsSummary}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {dateBreakdown && dateBreakdown.entries.length > 0 ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 pt-1 border-t border-blue-200/70">
                {dateBreakdown.entries.map((entry) => (
                  <span key={`${entry.year}-${entry.month}`} className="font-mono tabular-nums">
                    <strong className="text-blue-900">
                      {MONTHS_ES[entry.month - 1]} {entry.year}:
                    </strong>{' '}
                    {entry.count.toLocaleString('es-CO')} filas
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-800">
                No se detectaron fechas válidas (2020–2035) en {dateCol || 'esta columna'}. Se
                usará el Año y Mes manual seleccionado abajo.
              </p>
            )}
          </div>

          {/* Columns Mapping Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1 text-xs">
              <span className="text-slate-700 font-medium">Columna de Fecha Cita (Columna12 / L)</span>
              <select
                value={dateCol}
                onChange={(e) => handleDateColChange(e.target.value)}
                className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
              >
                <option value="">Sin columna de fecha (usar manual)</option>
                {parsed.headers.map((h, i) => (
                  <option key={h} value={h}>
                    {h} (Col {String.fromCharCode(65 + (i % 26))})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-700 font-medium">Columna EPS / Pagador</span>
              <select
                value={epsCol}
                onChange={(e) => setEpsCol(e.target.value)}
                className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
              >
                {parsed.headers.map((h, i) => (
                  <option key={h} value={h}>
                    {h} (Col {String.fromCharCode(65 + (i % 26))})
                  </option>
                ))}
              </select>
            </label>

            {mode === 'transaccional' ? (
              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">Columna Especialidad</span>
                <select
                  value={specCol}
                  onChange={(e) => setSpecCol(e.target.value)}
                  className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                >
                  {parsed.headers.map((h, i) => (
                    <option key={h} value={h}>
                      {h} (Col {String.fromCharCode(65 + (i % 26))})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">Notas del lote</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observación opcional..."
                  className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">Año respaldo</span>
                <select
                  value={fallbackYear}
                  onChange={(e) => setFallbackYear(Number(e.target.value))}
                  className="w-full bg-white border border-blue-200 rounded-lg px-2 py-2 text-slate-900"
                >
                  <option value={2024}>2024</option>
                  <option value={2025}>2025</option>
                  <option value={2026}>2026</option>
                  <option value={2027}>2027</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">Mes respaldo</span>
                <select
                  value={fallbackMonth}
                  onChange={(e) => setFallbackMonth(Number(e.target.value))}
                  className="w-full bg-white border border-blue-200 rounded-lg px-2 py-2 text-slate-900"
                >
                  {MONTHS_ES.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {mode === 'transaccional' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">
                  Columna Especialista / Médico (Ej: Columna18 / R)
                </span>
                <select
                  value={specialistCol}
                  onChange={(e) => setSpecialistCol(e.target.value)}
                  className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                >
                  <option value="">Sin columna de especialista</option>
                  {parsed.headers.map((h, i) => (
                    <option key={h} value={h}>
                      {h} (Col {String.fromCharCode(65 + (i % 26))})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">
                  Columna Cantidad / Citas (opcional)
                </span>
                <select
                  value={qtyCol}
                  onChange={(e) => setQtyCol(e.target.value)}
                  className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                >
                  <option value="">Contar 1 cita por cada fila</option>
                  {parsed.headers.map((h, i) => (
                    <option key={h} value={h}>
                      {h} (Col {String.fromCharCode(65 + (i % 26))})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-slate-700 font-medium">Notas del documento</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Corte mensual ambulatorio..."
                  className="w-full bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>
            </div>
          )}

          {mode === 'matriz' && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">
                Asigna qué columnas numéricas corresponden a cada especialidad:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 max-h-56 overflow-y-auto p-2 bg-slate-50 border border-blue-200 rounded-xl">
                {parsed.headers
                  .filter((h) => h !== epsCol && h !== dateCol)
                  .map((h) => (
                    <label key={h} className="space-y-1 text-[11px]">
                      <span className="text-blue-700 font-semibold font-mono block truncate">{h}</span>
                      <select
                        value={matrixCols[h] ?? ''}
                        onChange={(e) => handleMatrixColChange(h, e.target.value)}
                        className="w-full bg-white border border-blue-200 rounded px-2 py-1 text-[11px] text-slate-900"
                      >
                        <option value="">Ignorar</option>
                        {SPECIALTIES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
              </div>
            </div>
          )}

          {/* Sample Preview Table showing key mapped columns first + all 26 columns */}
          <div className="space-y-1.5">
            <p className="text-[11px] text-slate-500">
              Vista previa de las primeras 5 filas (desliza horizontalmente para ver las 26 columnas):
            </p>
            <div className="overflow-x-auto bg-white border border-blue-200 rounded-xl">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                    {parsed.headers.map((h) => {
                      const tag =
                        h === dateCol
                          ? ' (Fecha Cita)'
                          : h === epsCol
                            ? ' (EPS)'
                            : h === specCol
                              ? ' (Especialidad)'
                              : h === specialistCol
                                ? ' (Especialista)'
                                : h === qtyCol
                                  ? ' (Cantidad)'
                                  : '';
                      return (
                        <th
                          key={h}
                          className={`text-left px-3 py-2 whitespace-nowrap font-mono ${
                            tag ? 'bg-blue-700 text-white' : ''
                          }`}
                        >
                          {h}
                          {tag}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100">
                  {parsed.rawRows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {parsed.headers.map((h) => {
                        const rawVal = r[h];
                        const maybeDate = h === dateCol ? parseExcelDate(rawVal) : null;
                        const displayVal = maybeDate
                          ? `${String(maybeDate.day).padStart(2, '0')}/${String(maybeDate.month).padStart(2, '0')}/${maybeDate.year}`
                          : String(rawVal ?? '');
                        const isMapped =
                          h === dateCol ||
                          h === epsCol ||
                          h === specCol ||
                          h === specialistCol ||
                          h === qtyCol;
                        return (
                          <td
                            key={h}
                            className={`px-3 py-1.5 whitespace-nowrap max-w-[240px] truncate ${
                              isMapped ? 'bg-blue-50/70 font-medium text-blue-950' : 'text-slate-700'
                            }`}
                            title={displayVal}
                          >
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            {batches.length > 0 ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExistingOnSave}
                  onChange={(e) => setReplaceExistingOnSave(e.target.checked)}
                  className="rounded border-blue-400 text-blue-700"
                />
                <span>
                  Reemplazar los {batches.length} lote(s) anteriores del repositorio (recomendado si estás recargando el consolidado completo)
                </span>
              </label>
            ) : (
              <span />
            )}

            <div className="flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmUpload}
                className="px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSaving
                  ? 'Consolidando en base de datos...'
                  : replaceExistingOnSave
                    ? 'Reemplazar y consolidar en base de datos'
                    : 'Guardar y sumar a estadísticas'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Document Registry List */}
      <section className="bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b border-blue-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Repositorio de Documentos Cargados
            </h2>
            <p className="text-xs text-slate-500">
              {enabledCount} de {batches.length} documentos habilitados ·{' '}
              {totalEnabledAppointments.toLocaleString('es-CO')} citas activas acumuladas
            </p>
          </div>

          {batches.length > 0 && (
            <div className="flex items-center gap-2">
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 text-slate-600 hover:text-red-700 text-xs font-medium cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpiar repositorio
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteAllBatches();
                      setConfirmClearAll(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirmar borrar todo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {batches.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            El repositorio está limpio. Sube tu primer archivo Excel arriba para organizar tus datos por fecha, EPS y especialidad.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0F2A56] text-white border-b border-blue-800">
                  <th className="text-left font-semibold px-4 py-3">Estado</th>
                  <th className="text-left font-semibold px-4 py-3">Archivo</th>
                  <th className="text-left font-semibold px-4 py-3">Año / Mes</th>
                  <th className="text-right font-semibold px-4 py-3">EPS detectadas</th>
                  <th className="text-right font-semibold px-4 py-3">Filas</th>
                  <th className="text-right font-semibold px-4 py-3">Citas sumadas</th>
                  <th className="text-left font-semibold px-4 py-3">Notas</th>
                  <th className="text-right font-semibold px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100">
                {batches.map((b) => (
                  <tr
                    key={b.id}
                    className={`transition-colors ${
                      b.enabled ? 'hover:bg-blue-50/60 bg-white' : 'opacity-65 bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleBatch(b)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          b.enabled
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {b.enabled ? 'Habilitado' : 'Deshabilitado'}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {b.fileName}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={b.year}
                          onChange={(e) => void onUpdateBatchPeriod(b, Number(e.target.value), b.month)}
                          className="bg-white border border-blue-200 rounded px-2 py-1 text-[11px] font-semibold text-blue-800"
                        >
                          <option value={2024}>2024</option>
                          <option value={2025}>2025</option>
                          <option value={2026}>2026</option>
                          <option value={2027}>2027</option>
                        </select>
                        <select
                          value={b.month}
                          onChange={(e) => void onUpdateBatchPeriod(b, b.year, Number(e.target.value))}
                          className="bg-white border border-blue-200 rounded px-2 py-1 text-[11px] text-slate-800"
                        >
                          {MONTHS_ES.map((mName, mIdx) => (
                            <option key={mName} value={mIdx + 1}>
                              {mName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {b.epsRows.length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {b.rawRowCount.toLocaleString('es-CO')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {b.totalAppointments.toLocaleString('es-CO')}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{b.notes}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onDeleteBatch(b.id)}
                        title="Eliminar documento"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
